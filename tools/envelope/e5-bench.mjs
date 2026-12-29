// Same start and input history, independent aircraft and trajectories.
import {writeFile} from 'node:fs/promises'
import {angle,HZ,toDeg} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {defaultPack} from '../../src/payload.ts'
import {FlightControls} from '../../src/controls.ts'
import {e4Step as old,e5Step as fly} from './physical.mjs'
import {start,halfTurn,measureProfile,sweep} from './e2-bench.mjs'
import {entry,tracking} from './e3-bench.mjs'
import {release} from './e4-bench.mjs'

const fmt=x=>+x.toFixed(4)
export function pedal({jet,kmh=916,height=1500,ticks=30,sign=1,pack=defaultPack,expert=false,damage=false},simulate=fly){
  const s=start(jet,kmh,height,pack,simulate),a=s.p[0],c=new FlightControls()
  if(damage)Object.assign(a,{wing:.35,tail:.25,hull:.1,engine:.25})
  c.lever=1
  const key=sign>0?'yawRight':'yawLeft'
  c.down(key,expert)
  let peak=0,drop=0,turn=0,held,path,after,slip,travel=0
  for(let i=0;i<ticks+3*HZ;i++){
    if(i===ticks)c.keys.delete(key)
    const before=a.yaw
    simulate(s,[c.steer(a,expert,[0,0]),{}])
    if(a.lowAssist||a.returnDive||a.returnTurn||a.crashed||a.respawned||a.stalled)throw Error('偏航试飞受干预 '+jet)
    turn+=sign*angle(before-a.yaw)*toDeg
    travel=Math.max(travel,Math.abs(a.surfaceYaw))
    if(i+1===ticks){
      held=turn
      path=sign*Math.atan2(a.vx,-a.vz)*toDeg
    }
    if(i+1===ticks+HZ){after=turn;slip=Math.abs(a.beta)*toDeg}
    if(i+1<=ticks)continue
    peak=Math.max(peak,turn-held)
    drop=Math.max(drop,peak-(turn-held))
  }
  return {held:fmt(held),path:fmt(path),after:fmt(after),slip:fmt(slip),
    drift:fmt(peak),drop:fmt(drop),endSlip:fmt(Math.abs(a.beta)*toDeg),travel:fmt(travel)}
}

export function flapPass(jet,kmh,up,flaps,simulate=fly){
  const s=start(jet,kmh,1500,defaultPack,simulate),a=s.p[0]
  let peak=0,sum=0,stalls=0,pos=0
  for(let i=0;i<2*HZ;i++){
    simulate(s,[{manual:true,up,flaps,lever:1},{}])
    peak=Math.max(peak,a.normalG)
    pos=Math.max(pos,a.flapPosition)
    if(a.stalled)stalls++
    sum+=a.normalG
  }
  return {peak:fmt(peak),mean:fmt(sum/(2*HZ)),end:fmt(a.normalG),height:fmt(a.y-1500),
    exit:fmt(a.speed*3.6),position:fmt(pos),stalls}
}
export function profile(jet){
  const r=measureProfile(jet,fly)
  const flaps=[0,.35].map(up=>({up,clean:flapPass(jet,550,up,false),
    before:flapPass(jet,550,up,true,old),now:flapPass(jet,550,up,true)}))
  return {...r,entry:entry({jet},fly),pedal:{old:pedal({jet},old),now:pedal({jet})},flaps,
    gates:[800,916,1050,1200].map(kmh=>({kmh,old:halfTurn(jet,kmh,1500,1,defaultPack,old,true),
      now:halfTurn(jet,kmh,1500,1,defaultPack,fly,true)}))}
}

if(import.meta.main){
  const report={revision:fly.revision,hz:HZ,pack:defaultPack,samples:jetIds.map(profile)}
  console.table(report.samples.map(({jet,pedal:{old,now}})=>({jet,before:old.drop,...now})))
  console.table(report.samples.flatMap(({jet,flaps})=>flaps.map(({up,clean,before,now})=>({jet,up,
    clean:clean.mean,e4:before.mean,...now}))))
  console.table(report.samples.flatMap(({jet,gates})=>gates.map(({kmh,old,now})=>({jet,kmh,
    old90:old.quarter,new90:now.quarter,old180:old.sec,new180:now.sec,oldExit:old.exit,exit:now.exit,
    dh:now.deltaHeight,peak:now.peakG,stalled:now.stalled}))))
  if(process.argv.includes('--write'))await writeFile(new URL('../../docs/reports/energy-e5.json',import.meta.url),
    JSON.stringify(report,null,2)+'\n')
  if(process.argv.includes('--sweep')){
    console.table(sweep(fly))
    const rows=tracking(fly)
    console.log('tracking',rows.length,'lost',rows.filter(r=>!r.held||r.lost).length)
  }
  if(process.argv.includes('--release')){
    for(const run of [old,fly]){
      const yaw=[],pitch=[]
      for(const jet of jetIds)for(const kmh of [350,500,666,800,916,1050,1200,1450])
        for(const sign of [1,-1])for(const ticks of [1,6,15,30,60]){
          for(const height of [500,1500,3000])for(const damage of [false,true])
            yaw.push(pedal({jet,kmh,ticks,height,sign,damage,pack:damage?'RRMSLLNB':defaultPack},run))
          if(kmh>=800)pitch.push(release({jet,kmh,key:sign>0?'pull':'dive',ticks},run))
        }
      const stat=(r,key)=>({n:r.length,mean:fmt(r.reduce((n,t)=>n+t[key],0)/r.length),max:Math.max(...r.map(t=>t[key]))})
      console.log(run.revision,{yaw:stat(yaw,'drop'),drift:stat(yaw,'drift'),pitch:stat(pitch,'dropback')})
    }
  }
}

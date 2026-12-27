// Fresh E3 and E4 flights with identical control inputs. Measurements are
// printed by default. Only --write updates the hangar data file.
import {writeFile} from 'node:fs/promises'
import {HZ,toDeg,step as cup} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {defaultPack} from '../../src/payload.ts'
import {FlightControls} from '../../src/controls.ts'
import {entryStep as old,e4Step as fly} from './physical.mjs'
import {start,halfTurn,measureProfile,sweep} from './e2-bench.mjs'
import {capture,conditions,entry,tracking} from './e3-bench.mjs'

const fmt=x=>+x.toFixed(4)
const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
const fast=['falcon','volt']
const speeds=[800,916,1000,1050,1200]
const course=a=>Math.atan2(a.vy,Math.hypot(a.vx,a.vz))*toDeg
const design=jet=>fast.includes(jet)

// Sum pitch velocity around the body axis when measuring rotation in a
// roll. In wings-level tests use the directly observed pitch angle.
// Drift is continued rotation in the original direction. Dropback starts
// at the actual peak, so an overshoot followed by a return cannot pass.
export function release({jet,kmh=916,key='pull',ticks=30,height=1500,pack=defaultPack,
  expert=false,side='',keepSide=0,observation=3*HZ,damage=false},simulate=fly){
  const s=start(jet,kmh,height,pack,simulate),a=s.p[0],controls=new FlightControls()
  if(damage)Object.assign(a,{wing:.35,tail:.25,hull:.1,engine:.25})
  const sign=key==='pull'?1:-1
  controls.lever=1
  controls.down(key,expert)
  if(side)controls.down(side,expert)
  let peak=0,drop=0,turn=0,first,one,settled=0,prior=0,airborne=true
  let assisted=false,stallTicks=0,atStop=0,maxTravel=0
  for(let i=0;i<ticks+observation;i++){
    if(i===ticks)controls.keys.delete(key)
    if(side&&i===ticks+keepSide)controls.keys.delete(side)
    simulate(s,[controls.steer(a,expert,[0,0]),{}])
    const t=s.tick-ticks
    if(a.returnDive||a.returnTurn||a.crashed||a.respawned)airborne=false
    if(a.lowAssist){
      assisted=true
      if(a.pitchCenter)throw Error('低空辅助介入时仍在松杆')
    }
    maxTravel=Math.max(maxTravel,Math.abs(a.surfacePitch),Math.abs(a.surfaceYaw),Math.abs(a.surfaceRoll))
    if(maxTravel>1||!Number.isFinite(a.pitch+a.speed+a.pitchVelocity+a.normalG+maxTravel))throw Error('试飞读数异常')
    if(t<0)continue
    if(a.stalled)stallTicks++
    if(!t){
      first={pitch:a.pitch*toDeg,slope:course(a),g:a.normalG}
      atStop=a.alpha*toDeg
    }else{
      if(side)turn+=sign*(prior+a.pitchVelocity)*toDeg/(2*HZ)
      else turn=sign*(a.pitch*toDeg-first.pitch)
      if(Math.abs(a.pitchVelocity*toDeg)>1.5)settled=t
      peak=Math.max(peak,turn)
      drop=Math.max(drop,peak-turn)
      if(t===HZ)one={pitch:a.pitch*toDeg,slope:course(a),g:a.normalG}
    }
    prior=a.pitchVelocity
  }
  if(!one)throw Error('松杆观察至少需要一秒')
  return {pitch:fmt(first.pitch),slope:fmt(first.slope),alpha:fmt(atStop),load:fmt(first.g),
    after:fmt(one.pitch),pathAfter:fmt(one.slope),loadAfter:fmt(one.g),
    drift:fmt(peak),dropback:fmt(drop),lastFastTick:settled,stallTicks,assisted,airborne,maxTravel:fmt(maxTravel)}
}

// Longer runs include the low-level coast approach. Count every protective
// intervention and reset. Test intact aircraft separately from heavy,
// damaged ones.
export function stress(simulate){
  const rows=[]
  for(const jet of jetIds)for(const kmh of [300,350,500,666,800,916,1050,1200,1450])
    for(const height of [500,1500,3000])for(const key of ['pull','dive'])
      for(const ticks of [6,30,60,90])for(const damage of [false,true]){
        const pack=damage?'RRMSLLNB':defaultPack
        const cfg={jet,kmh,height,key,ticks,damage,pack,observation:8*HZ}
        rows.push({...cfg,...release(cfg,simulate)})
      }
  return [false,true].map(damage=>{
    const r=rows.filter(t=>t.damage===damage)
    return {model:simulate.revision,damage,cases:r.length,assisted:r.filter(t=>t.assisted).length,
      resetOrBoundary:r.filter(t=>!t.airborne).length,stallOnRelease:r.filter(t=>t.stallTicks).length}
  })
}

export function profile(jet){
  const r=measureProfile(jet,fly)
  const control=key=>({key,old:release({jet,key},old),now:release({jet,key})})
  return {...r,entry:entry({jet},fly),captures:[10,15,20,30].map(bearing=>({bearing,...capture({jet,bearing},fly)})),
    pitch:[control('pull'),control('dive')]}
}

export function turns(jet,kmh){
  const run=model=>halfTurn(jet,kmh,1500,1,defaultPack,model,true)
  return {jet,kmh,old:run(old),now:run(fly)}
}

export function releaseChecks(){
  const all=[]
  for(const jet of jetIds)for(const kmh of [350,500,666,800,916,1050,1200])
    for(const key of ['pull','dive'])for(const ticks of [6,15,30,60]){
      const o={jet,kmh,key,ticks}
      all.push({...o,old:release(o,old),now:release(o)})
    }
  const valid=all.filter(r=>r.old.airborne&&r.now.airborne&&!r.old.assisted&&!r.now.assisted)
  const clean=valid.filter(r=>!r.old.stallTicks&&!r.now.stallTicks)
  const values=clean.filter(r=>r.kmh>=800)
  return ['old','now'].map(k=>({model:k==='old'?'E3':'E4',total:all.length,unassisted:valid.length,
    highSpeed:values.length,meanDrop:fmt(mean(values.map(r=>r[k].dropback))),
    worstDrop:Math.max(...values.map(r=>r[k].dropback)),drift:fmt(mean(values.map(r=>r[k].drift))),
    maxStallTicks:Math.max(...valid.map(r=>r[k].stallTicks))}))
}

if(import.meta.main){
  const report={revision:fly.revision,hz:HZ,pack:defaultPack,samples:jetIds.map(profile)}
  console.table(report.samples.flatMap(s=>s.pitch.map(({key,old,now})=>({jet:s.jet,key,
    oldDrop:old.dropback,drop:now.dropback,drift:now.drift,pitch:now.pitch,after:now.after}))))
  const rows=jetIds.flatMap(jet=>speeds.map(kmh=>turns(jet,kmh)))
  console.table(rows.filter(r=>design(r.jet)).map(({jet,kmh,old,now})=>({jet,kmh,
    old90:old.quarter,sec90:now.quarter,speed90:now.quarterSpeed,dh90:now.quarterHeight,old180:old.sec,sec180:now.sec,
    exit:now.exit,dh:now.deltaHeight,peak:now.peakG})))
  if(process.argv.includes('--release'))console.table(releaseChecks())
  if(process.argv.includes('--stress'))console.table([old,fly].flatMap(stress))
  if(process.argv.includes('--cup')){
    // Keep the same input processing and substitute the original physics.
    // No competition program, saved game or referee runs in this test.
    console.table(fast.flatMap(jet=>speeds.flatMap(kmh=>[cup,old,fly].map(run=>{
      const r=halfTurn(jet,kmh,1500,1,defaultPack,run,true)
      return {jet,kmh,version:run.revision??'C1',sec90:r.quarter,speed90:r.quarterSpeed,
        dh90:r.quarterHeight,sec180:r.sec,exit:r.exit,dh:r.deltaHeight}
    }))))
  }
  if(process.argv.includes('--conditions')){
    const {aim,turns}=conditions(old,fly,fast)
    console.table(aim);console.table(turns)
  }
  if(process.argv.includes('--tracking'))for(const model of [old,fly]){
    const data=tracking(model)
    console.table([3,5,7].map(drift=>{
      const rows=data.filter(row=>row.drift===drift)
      return {model:model.revision,drift,count:rows.length,steady:rows.filter(r=>r.held&&!r.lost).length,
        error:fmt(mean(rows.map(r=>r.lastSecond)))}
    }))
  }
  if(process.argv.includes('--sweep'))console.table(sweep(fly))
  if(process.argv.includes('--write'))await writeFile(new URL('../../docs/reports/energy-e4.json',import.meta.url),
    JSON.stringify(report,null,2)+'\n')
}

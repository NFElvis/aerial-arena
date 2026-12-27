import {writeFile} from 'node:fs/promises'
import {Quaternion,Vector3} from 'three'
import {matchSetup} from '../../src/catalog.ts'
import {angle,create,HZ,toDeg} from '../../src/core.ts'
import {FlightControls} from '../../src/controls.ts'
import {jetIds,fleet} from '../../src/fleet.ts'
import {exportPose} from '../../src/rigidBody.ts'
import {maxRollRate,trimStart} from '../../src/aero.ts'
import {defaultPack,packReserve} from '../../src/payload.ts'
import {g,revision,loadEnvelope,massOf,stallSpeed} from '../../src/e2/model.ts'
import {comparisonStart,setTestPoint} from '../../src/e2/entry.ts'
import {envelopeFor,performanceAt} from '../../src/e2/envelope.ts'
import {practiceStep as fly} from './physical.mjs'

const fmt=x=>+x.toFixed(4)
const course=a=>Math.atan2(a.vx,-a.vz)
export const energyHeight=a=>a.y+a.speed**2/(2*g)
export function start(jet,kmh,height=1500,pack=defaultPack,simulate=fly){
  const setup=matchSetup(new URLSearchParams({jet,pack,gun:'classic'}))
  if(setup.blue.pack!==pack)throw Error('无效的试飞挂载 '+pack)
  const s=(simulate.create??create)(true,92,setup)
  setTestPoint(s,{kmh,height},simulate.trim??trimStart)
  return s
}
function check(a){
  if(!Number.isFinite(a.x+a.y+a.z+a.speed+a.normalG)||a.respawned||a.crashed||a.lowAssist||a.returnTurn||a.returnDive)
    throw Error('受控试飞发生干预 '+a.jet+' '+a.y)
}
// Feed the same sky-cursor travel as the hangar. Stop at the first sample
// past the course change. Loss of altitude is included in energy spent.
export function halfTurn(jet,kmh,height=1500,sign=1,pack=defaultPack,simulate=fly,detail=false){
  const s=start(jet,kmh,height,pack,simulate),a=s.p[0],c=new FlightControls(),initial=energyHeight(a)
  let arc=0,peak=0,quarter=0,stalled=0,split
  c.lever=1
  while(s.tick<20*HZ){
    const before=course(a)
    c.pointer(a,60*sign,0,720,1,0,false,true,1280)
    simulate(s,[c.steer(a,false,[0,0]),{}])
    check(a)
    arc+=sign*angle(course(a)-before)*toDeg
    peak=Math.max(peak,a.normalG)
    if(a.stalled)stalled++
    if(!quarter&&arc>=90){
      quarter=s.tick
      if(detail)split={quarterSpeed:fmt(a.speed*3.6),quarterHeight:fmt(a.y-height)}
    }
    if(arc>=180)return {kmh,sec:fmt(s.tick/HZ),quarter:fmt(quarter/HZ),exit:fmt(a.speed*3.6),
      deltaHeight:fmt(a.y-height),energyChange:fmt(energyHeight(a)-initial),peakG:fmt(peak),stalled,...split}
  }
  throw Error('半圈超时 '+jet)
}
function reverse(jet,simulate){
  const s=start(jet,666,1500,defaultPack,simulate),a=s.p[0],c=new FlightControls()
  c.lever=1
  let from=0
  while(s.tick<5*HZ){
    c.pointer(a,from?-60:60,0,720,1,0,false,true,1280)
    simulate(s,[c.steer(a,false,[0,0]),{}])
    check(a)
    if(!from&&-a.bank>=Math.PI/4)from=s.tick
    if(from&&a.bank>=Math.PI/4)return s.tick-from
  }
  throw Error('反打超时 '+jet)
}
export function line(jet,kmh,seconds,deg=0,boost=false,y=1500,pack=defaultPack,simulate=fly){
  const s=start(jet,kmh,y,pack,simulate),a=s.p[0],pitch=deg/toDeg,initial=energyHeight(a)
  a.pitch+=pitch;a.vy=Math.sin(pitch)*a.speed;a.vz=-Math.cos(pitch)*a.speed
  for(let i=0;i<seconds*HZ;i++){
    simulate(s,[{lever:1,boost},{}])
    check(a)
  }
  return {v:fmt(a.speed*3.6),deltaHeight:fmt(a.y-y),energyChange:fmt(energyHeight(a)-initial)}
}

// Independent dynamic check of the computed sustained turn. Only pose,
// speed, lever and body rates at t=0 come from the calculation. Thereafter
// we fly normal controls. Small bank corrections hold the selected height.
export function orbit(jet,kmh,height=1500,sign=1,pack=defaultPack,simulate=fly){
  const s=start(jet,kmh,height,pack,simulate),a=s.p[0]
  const p=performanceAt(a)
  if(!p?.steady)throw Error('无法保持平飞 '+jet+' '+kmh)
  const {bodyG,normal,alpha,rate,thrust}=p.steady
  const bank=sign*Math.acos(1/normal)
  const q=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-bank)
  q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),alpha))
  exportPose(q,a)
  const w=new Vector3(0,-sign*rate/toDeg,0).applyQuaternion(q.invert())
  const lever=2*(thrust/p.thrust)**(1/2.26)-1
  Object.assign(a,{normalG:bodyG,rollVelocity:-w.z,pitchVelocity:w.x,yawVelocity:-w.y,alpha,manual:true,lever,throttle:lever})
  const target=a.bank
  let arc=0,stall=0,h=0,v=0
  for(let i=0;i<12*HZ;i++){
    const before=course(a),base=Math.cos(a.bank)*Math.hypot(a.vx,a.vz)/a.speed
    const n=bodyG*(a.speed/(kmh/3.6))**2
    const up=Math.min(1,(n-base)/(loadEnvelope(a).limit-base))
    const right=(-w.z+4*(a.bank-target)+sign*.17*(a.vy+.65*(a.y-height))/normal)/maxRollRate(a,true)
    simulate(s,[{manual:true,up,right,lever},{}]);check(a)
    if(i>=4*HZ)arc+=sign*angle(course(a)-before)*toDeg
    if(a.stalled)stall++
    h=Math.max(h,Math.abs(a.y-height))
    v=Math.max(v,Math.abs(a.speed*3.6-kmh))
  }
  return {kmh,expected:fmt(rate),measured:fmt(arc/8),error:fmt(arc/8-rate),
    heightDrift:fmt(h),speedDrift:fmt(v),stall}
}
export const profile=jet=>measureProfile(jet,fly)
export function measureProfile(jet,simulate){
  const a=start(jet,666,1500,defaultPack,simulate).p[0]
  const {peak,best,top}=envelopeFor(a)
  const turns=[450,550,666,800,916,1050].map(v=>halfTurn(jet,v,1500,1,defaultPack,simulate))
  return {jet,heightM:a.y,massKg:massOf(a),stallKmh:fmt(stallSpeed(a)*3.6),levelTopKmh:top,
    burstKmh:peak.speed,burstRate:fmt(peak.rate),sustainKmh:best.speed,sustainRate:fmt(best.rate),
    boostSec:fmt(100/fleet[jet].drain*packReserve(defaultPack)),gain3Kmh:fmt(line(jet,666,3,0,false,1500,defaultPack,simulate).v-666),slow180Sec:turns[0].sec,
    exit180Kmh:turns[4].exit,mouseReverseTicks:reverse(jet,simulate),turns,
    [simulate.comparison.revision?.toLowerCase()??'e1']:
      halfTurn(jet,comparisonStart.kmh,comparisonStart.height,1,defaultPack,simulate.comparison),
    circle:orbit(jet,best.speed,1500,1,defaultPack,simulate),
    climb:line(jet,800,5,60,false,900,defaultPack,simulate),dive:line(jet,800,5,-45,false,2500,defaultPack,simulate)}
}
// Raw assisted steering has a different task from mouse steering. Roll-in
// and reversals are included. Terrain overrides are counted separately.
export function bankTrial(jet,kmh,height=1500,pack=defaultPack,mode='full',simulate=fly){
  const s=start(jet,kmh,height,pack,simulate),a=s.p[0]
  let drift=0,overridden=0,stall=0,peak=0
  for(let i=0;i<12*HZ;i++){
    const right=mode==='full'?1:mode==='half'?.5:(Math.floor(i/(3*HZ))%2?-1:1)
    simulate(s,[{right,lever:1},{}])
    if(a.lowAssist)overridden++
    if(a.returnDive||a.returnTurn||a.crashed||a.respawned||
      !Number.isFinite(a.x+a.y+a.z+a.speed+a.normalG))throw Error('横向试验越界或坠机 '+jet)
    if(a.stalled)stall++
    drift=Math.max(drift,Math.abs(a.y-height))
    peak=Math.max(peak,a.normalG)
  }
  return {drift:fmt(drift),overridden,stall,peak:fmt(peak),v:fmt(a.speed*3.6)}
}
export function sweep(simulate=fly){
  const tests=[]
  const packs=[defaultPack,'PPMMSSSS','--------','RRMSLLNB']
  for(const jet of jetIds)for(const h of [500,1500,3000])for(const pack of packs){
    for(const v of [350,450,550,666,800,916,1050,1250])for(const mode of ['full','half','reverse']){
      tests.push({mode,...bankTrial(jet,v,h,pack,mode,simulate)})
    }
    if(pack==='RRMSLLNB')continue
    const {best,peak}=envelopeFor(start(jet,700,h,pack,simulate).p[0])
    for(const v of [best.speed,peak.speed])for(const sign of [1,-1]){
      const c=orbit(jet,v,h,sign,pack,simulate)
      tests.push({mode:'orbit',drift:c.heightDrift,speed:c.speedDrift,error:Math.abs(c.error),stall:c.stall})
    }
  }
  return ['orbit','full','half','reverse'].map(mode=>{
    const all=tests.filter(t=>t.mode===mode),valid=all.filter(t=>!t.overridden)
    return {mode,count:all.length,terrain:all.length-valid.length,stalled:all.filter(t=>t.stall).length,
      maxHeightM:Math.max(...valid.map(x=>x.drift)),
      ...(mode==='orbit'?{maxRateError:Math.max(...valid.map(x=>x.error)),maxDriftKmh:Math.max(...valid.map(x=>x.speed))}:{})}
  })
}
if(import.meta.main){
  const report={revision,hz:HZ,pack:defaultPack,samples:jetIds.map(profile)}
  console.table(report.samples.map(({jet,levelTopKmh,burstKmh,burstRate,sustainKmh,sustainRate,exit180Kmh,circle})=>
    ({jet,levelTopKmh,burstKmh,burstRate,sustainKmh,sustainRate,exit180Kmh,check:circle.measured})))
  if(process.argv.includes('--sweep'))console.table(sweep())
  if(process.argv.includes('--write'))await writeFile(new URL('../../docs/reports/energy-e2.json',import.meta.url),
    JSON.stringify(report,null,2)+'\n')
}

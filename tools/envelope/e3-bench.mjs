import {writeFile} from 'node:fs/promises'
import {angle,HZ,step,toDeg} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {defaultPack} from '../../src/payload.ts'
import {FlightControls} from '../../src/controls.ts'
import {entryStep,practiceStep} from './physical.mjs'
import {halfTurn,measureProfile,start,sweep} from './e2-bench.mjs'

const fmt=n=>+n.toFixed(4)
const course=a=>Math.atan2(a.vx,-a.vz)
const blocked=a=>a.respawned||a.crashed||a.lowAssist||a.returnTurn||a.returnDive||a.stalled||
  !Number.isFinite(a.normalG+a.speed+a.pitch+a.yaw+a.bank+a.vy)
function prepare({jet,kmh=916,height=1500,pack=defaultPack},simulate){
  const s=start(jet,kmh,height,pack,simulate),a=s.p[0],controls=new FlightControls()
  controls.lever=1
  return {s,a,controls}
}

// Same horizontal mouse travel as the hangar. Save the nose and velocity
// separately, plus ticks to 60 degrees of bank, 6 g and 45 degrees of course.
export function entry(options,simulate=entryStep){
  const {s,a,controls}=prepare(options,simulate)
  const {sign=1}=options
  let bank60=null,sixG=null,arc=0,nose=0,peak=0
  const marks={}
  for(let i=0;i<8*HZ;i++){
    const yaw=a.yaw,path=course(a)
    controls.pointer(a,60*sign,0,720,1,0,false,true,1280)
    simulate(s,[controls.steer(a,false,[0,0]),{}])
    if(blocked(a))throw Error('入弯试飞受干预 '+JSON.stringify(options))
    arc+=sign*angle(course(a)-path)*toDeg
    nose+=sign*angle(yaw-a.yaw)*toDeg
    peak=Math.max(peak,a.normalG)
    if(-sign*a.bank*toDeg>=60)bank60??=s.tick
    if(a.normalG>=6)sixG??=s.tick
    if(s.tick===.3*HZ||s.tick===.5*HZ||s.tick===HZ)
      marks[s.tick]={nose:fmt(nose),course:fmt(arc),load:fmt(a.normalG),speed:fmt(3.6*a.speed)}
    if(arc>=45)return {bank60,sixG,course45:s.tick,peak:fmt(peak),marks}
  }
  throw Error('航迹未转过 45° '+JSON.stringify(options))
}

// An open-loop direction on the sky. The aircraft is never steered by a
// bot or moved to the target. Moving bearings are in degrees per second.
// Require 30 consecutive intervals (31 samples) inside the cone. A single
// frame sweeping across the point does not count. No weapon or hit test.
export function capture(options,simulate=entryStep){
  const {s,a,controls}=prepare(options,simulate)
  const {bearing=20,sign=1,elevation=0,drift=0,climb=0,reverse=false,seconds=4,radius=1,cadence=1}=options
  const ring=controls.cursor
  ring.active=true
  if(reverse){
    ring.yaw=-sign*30/toDeg
    ring.pitch=a.pitch
    for(let j=0;j<HZ/2;j++){
      simulate(s,[controls.steer(a,false,[0,0]),{}])
      if(blocked(a))throw Error('反打起点异常 '+JSON.stringify(options))
    }
  }
  const turn=reverse?-sign:sign,from=a.yaw-turn*bearing/toDeg,level=a.pitch+elevation/toDeg
  const target=t=>{ring.yaw=from-turn*drift*t/toDeg;ring.pitch=level+climb*t/toDeg}
  let first=null,held=null,run=0,peak=0,over=0,lost=0,error=0
  for(let i=1;i<=Math.round(seconds*HZ);i++){
    // Hold the last direction between input events. Score against the
    // continuous reference, including movement during the current tick.
    if((i-1)%cadence===0)target((i-1)/HZ)
    simulate(s,[controls.steer(a,false,[0,0]),{}])
    if(a.lowAssist&&options.recordAssist)return {assist:s.tick}
    if(blocked(a))throw Error('指向试飞受干预 '+JSON.stringify(options))
    const diff=angle(from-turn*drift*i/HZ/toDeg-a.yaw)
    const pitch=level+climb*i/HZ/toDeg
    const dot=Math.cos(diff)*Math.cos(pitch)*Math.cos(a.pitch)+Math.sin(pitch)*Math.sin(a.pitch)
    if(i>(seconds-1)*HZ)error+=Math.acos(Math.max(-1,Math.min(1,dot)))*toDeg/HZ
    peak=Math.max(peak,a.normalG)
    over=Math.max(over,turn*diff*toDeg)
    if(dot>=Math.cos(radius/toDeg)){
      first??=i
      if(++run>HZ/2)held??=i-HZ/2
    }else{
      run=0
      if(held!==null)lost++
    }
  }
  return {first,held,lost,peak:fmt(peak),over:fmt(over),lastSecond:fmt(error)}
}

export const profile=jet=>({
  ...measureProfile(jet,entryStep),
  entry:entry({jet}),
  captures:[10,15,20,30].map(bearing=>({bearing,...capture({jet,bearing})}))
})

const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
export function comparison(kmh){
  return [step,practiceStep,entryStep].map(simulate=>{
    const rows=jetIds.map(jet=>entry({jet,kmh},simulate))
    const aim=(bearing,drift=0)=>{
      const ticks=jetIds.map(jet=>capture({jet,kmh,bearing,drift},simulate).held)
      return ticks.includes(null)?null:fmt(mean(ticks)/HZ)
    }
    return {model:simulate.revision??'C1',kmh,
      yaw300:fmt(mean(rows.map(r=>r.marks[.3*HZ].nose))),
      yaw1:fmt(mean(rows.map(r=>r.marks[HZ].nose))),
      course1:fmt(mean(rows.map(r=>r.marks[HZ].course))),
      sec45:fmt(mean(rows.map(r=>r.course45))/HZ),
      aim10:aim(10),aim15:aim(15),aim20:aim(20),aim30:aim(30),moving20:aim(20,5)}
  })
}
// Matched pairs by aircraft, speed, target motion and input cadence.
export function tracking(simulate){
  const rows=[]
  for(const jet of jetIds)for(const kmh of [800,916,1050])
    for(const cadence of [1,2,3,4])for(const drift of [3,5,7])
      rows.push({jet,kmh,cadence,drift,...capture({jet,kmh,cadence,drift},simulate)})
  return rows
}

// Compare the two revisions at each individual test point. Count terrain
// intervention separately so an automatic pull-up cannot win a comparison.
export function conditions(prior=practiceStep,current=entryStep,models=jetIds){
  const tests={flat:{},up:{elevation:8},down:{elevation:-6},reverse:{reverse:true},moving:{drift:5}}
  const rows=[],heights=[]
  for(const jet of models)for(const height of [500,1500,3000])for(const kmh of [750,800,916,1050,1250])
    for(const pack of [defaultPack,'--------','PPMMSSSS','RRMSLLNB']){
      for(const [type,extra] of Object.entries(tests)){
        const options={jet,height,kmh,pack,bearing:20,recordAssist:true,...extra}
        rows.push({type,old:capture(options,prior),now:capture(options,current)})
      }
      const turn=fn=>halfTurn(jet,kmh,height,1,pack,fn)
      heights.push({old:turn(prior),now:turn(current)})
    }
  const aim=Object.keys(tests).map(type=>{
    const cases=rows.filter(r=>r.type===type)
    const valid=cases.filter(r=>!r.now.assist&&!r.old.assist)
    const both=valid.filter(r=>r.old.held&&r.now.held)
    return {type,cases:cases.length,assisted:cases.length-valid.length,both:both.length,
      sooner:both.filter(r=>r.now.held<r.old.held).length,
      oldSteady:valid.filter(r=>r.old.held&&!r.old.lost).length,
      newSteady:valid.filter(r=>r.now.held&&!r.now.lost).length,
      oldSec:fmt(mean(both.map(r=>r.old.held))/HZ),newSec:fmt(mean(both.map(r=>r.now.held))/HZ)}
  })
  const turns=['old','now'].map(k=>({version:(k==='old'?prior:current).revision,cases:heights.length,
    absoluteHeight:fmt(mean(heights.map(r=>Math.abs(r[k].deltaHeight)))),
    energyChange:fmt(mean(heights.map(r=>r[k].energyChange))),
    stall:heights.filter(r=>r[k].stalled).length}))
  return {aim,turns}
}

if(import.meta.main){
  const report={revision:entryStep.revision,hz:HZ,pack:defaultPack,samples:jetIds.map(profile)}
  console.table([800,916,1000,1050,1200].flatMap(comparison))
  if(process.argv.includes('--tracking'))for(const model of [practiceStep,entryStep]){
    const rows=tracking(model)
    console.table([3,5,7].map(drift=>{
      const list=rows.filter(r=>r.drift===drift)
      return {model:model.revision,drift,cases:list.length,held:list.filter(r=>r.held).length,
        stayed:list.filter(r=>r.held&&!r.lost).length,meanFinalError:fmt(mean(list.map(r=>r.lastSecond)))}
    }))
  }
  if(process.argv.includes('--conditions')){
    const {aim,turns}=conditions()
    console.table(aim)
    console.table(turns)
  }
  if(process.argv.includes('--sweep'))console.table(sweep(entryStep))
  if(process.argv.includes('--write'))await writeFile(new URL('../../docs/reports/energy-e3.json',import.meta.url),
    JSON.stringify(report,null,2)+'\n')
}

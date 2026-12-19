// node tools/pointing-review.mjs
import {angle,BRAIN,HZ,step,toDeg} from '../src/core.ts'
import {decodeAction} from '../src/programAction.ts'
import {start} from './envelope/measure.mjs'
import {installPointer} from './envelope/trials.mjs'
import {pursuit} from './full-power.mjs'
import {traceEight} from './tracking.mjs'

// A synthetic path on the sky, no enemy and no weapon. The pilot supplies
// its own lead from successive observations at 10 Hz. Measure pointing
// error after the first lap, in degrees, at every actual simulation step.
export function relativeTrace(speed,predict=true){
  const path=t=>({yaw:-.06*Math.sin(t*2*Math.PI/3),pitch:.0192*Math.sin(t*4*Math.PI/3)})
  const s=start('falcon',1500,speed),a=s.p[0],pitch=a.pitch
  let prev,action,total=0,inCone=0,peak=0
  for(let i=0;i<9*HZ;i++){
    const t=i/HZ
    if(i%BRAIN===0){
      const p=path(t),k=.233*HZ/BRAIN
      const x=angle(a.yaw-p.yaw),y=pitch+p.pitch-a.pitch
      const right=predict?x*1.32+(prev?angle(prev.yaw-p.yaw)*k:0):x
      const up=predict?y*1.32+(prev?(p.pitch-prev.pitch)*k:0):y
      action=decodeAction(JSON.stringify({pointer:{right,up},thrust:1}),{self:a},true)
      prev=p
    }
    step(s,[action,{}])
    if(i<3*HZ)continue
    const p=path((i+1)/HZ)
    const err=toDeg*Math.hypot(angle(a.yaw-p.yaw)*Math.cos(a.pitch),a.pitch-pitch-p.pitch)
    total+=err
    peak=Math.max(peak,err)
    if(err<.6)inCone++
  }
  const frames=6*HZ
  return {speed,mean:total/frames,inCone:inCone/frames,peak}
}

if(import.meta.main){
  const speeds=[450,550,666,850,1000,1152]
  const avg=a=>a.reduce((s,x)=>s+x,0)/a.length
  try{
    for(const control of ['input350','live']){
      installPointer(control)
      const full=speeds.map(kmh=>({kmh,at60:pursuit(kmh).mean,at30:pursuit(kmh,80,30,4,2).mean}))
      console.log(JSON.stringify({control,fine:traceEight(20,8,2),wide:traceEight(160,50,7),
        full,avgFull:avg(full.map(x=>x.at60)),avgFull30:avg(full.map(x=>x.at30)),
        relative:[420,550,666,820].map(v=>({predicted:relativeTrace(v),raw:relativeTrace(v,false)}))}))
    }
  }finally{installPointer()}
}

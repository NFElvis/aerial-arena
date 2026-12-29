import {setPriority,constants} from 'node:os'
import {angle,HZ,toDeg} from '../../src/core.ts'
import {FlightControls} from '../../src/controls.ts'
import {jetIds} from '../../src/fleet.ts'
import {start} from './e2-bench.mjs'
import {e8Step} from './physical.mjs'

// Sweep a bearing at a fixed rate, reverse without pausing and then stop.
// Measure against the continuous reference even between mouse samples.
// All angles and angular rates below are in degrees and degrees/second.
export function sweep({jet='falcon',kmh=916,rate=9,cadence=1},simulate=e8Step){
  const s=start(jet,kmh,1500,undefined,simulate),a=s.p[0],c=new FlightControls()
  const heading=a.yaw,leg=2.5*HZ,sign=Math.sign(rate)
  c.lever=1
  c.cursor.active=true
  c.cursor.pitch=a.pitch
  let error=0,late=0,over=0,bank=0,peak=0,turn=0,unwind=0,travel=0,previous=0,lastYaw=0
  let entry=null,reverse=null
  for(let i=0;i<2*leg+2*HZ;i++){
    const target=rate*Math.max(0,leg-Math.abs(leg-i-1))/HZ
    if(i%cadence===0)c.cursor.yaw=heading-target/toDeg
    simulate(s,[c.steer(a,false,[0,0]),{}])
    if(a.respawned||a.lowAssist||a.stalled||a.returnTurn||a.returnDive||!Number.isFinite(a.bank+a.yaw))
      throw Error('跟瞄试飞失效 '+[jet,kmh,rate,i])
    const yaw=angle(heading-a.yaw)*toDeg,roll=Math.abs(a.rollVelocity)*toDeg
    const miss=Math.abs(yaw-target)
    if(i<2*leg){
      error+=miss
      bank=Math.max(bank,Math.abs(a.bank)*toDeg)
      if(i<leg){
        peak=Math.max(peak,roll)
        if(-sign*a.bank*toDeg>1)entry??=(i+1)/HZ
        if(i>=leg-HZ){
          late+=miss
          travel+=Math.abs(a.bank-previous)*toDeg
        }
      }else{
        if(sign*(yaw-lastYaw)<0)reverse??=(i-leg+1)/HZ
        turn=Math.max(turn,roll)
      }
    }else{
      over=Math.max(over,-sign*yaw)
      unwind=Math.max(unwind,roll)
    }
    previous=a.bank
    lastYaw=yaw
  }
  return {error:error/(2*leg),late:late/HZ,bank,peak,turn,unwind,travel,entry,reverse,over}
}

if(import.meta.main){
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL)
  for(const jet of jetIds)for(const kmh of [666,916,1050])for(const rate of [3,6,9,12]){
    const row=sweep({jet,kmh,rate})
    console.log(JSON.stringify({jet,kmh,rate,...row},(k,v)=>typeof v==='number'?+v.toFixed(4):v))
  }
}

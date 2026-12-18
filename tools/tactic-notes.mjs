// Host only. A sight-line opportunity is a proxy, never a claim of a hit.
// This deliberately observes the same 10 Hz snapshots delivered to the pilot.
import {guns} from '../src/catalog.ts'
import {travel} from '../src/projectiles.ts'
import {HZ,BRAIN,relative} from '../src/core.ts'

export function opportunity(v){
  if(!v.visible)return false
  const a=v.self,b=v.other,speed=travel[a.gun]*HZ
  if(a.reload||a.overheat||a.cd>=BRAIN||!a.ammo||
    a.gun==='heavy'&&a.charge<44&&b.life>6)return false
  let dt=v.target.range/speed,r
  for(let j=0;j<2;j++){
    r=relative(a,{x:b.x+b.vx*dt,y:b.y+b.vy*dt,z:b.z+b.vz*dt})
    dt=r.range/speed
  }
  return r.range<=guns[a.gun].range&&Math.hypot(r.right*Math.cos(a.pitch),r.up)*r.range<6
}

export function tacticalNotes(){
  const counts={clear:0,withheld:0,episodes:0,regained:0,withinFive:0,reaction:0,
    circling:0,tail:0,early:0,late:0}
  let warned=false,since
  function decision(v,input){
    const ready=opportunity(v)
    if(ready){
      counts.clear++
      if(!input.fire)counts.withheld++
    }
    if(v.incomingTime!=null){
      warned=true
      since=undefined
    }else if(warned){
      warned=false
      counts.episodes++
      since=v.time
    }
    if(since!==undefined&&(ready||v.locked)){
      counts.regained++
      const time=Math.round((v.time-since)*HZ)
      counts.reaction+=time
      if(time<=5*HZ)counts.withinFive++
      since=undefined
    }
  }
  return {counts,decision}
}

export function staleTurn([a,b],quiet){
  return a.visible&&b.visible&&a.target.range<1500&&quiet>5*HZ&&
    Math.abs(a.self.recentTurn)>1.4&&Math.abs(b.self.recentTurn)>1.4&&
    Math.abs(a.target.right)>.5&&Math.abs(b.target.right)>.5
}

import {sightForGun} from './talon.ts'
import {Vector3} from 'three'
import {ahead,angle,clamp,position,relative} from '../core.ts'
import {frameOf} from '../projectiles.ts'
import {X01_Muzzle} from './aceModel01Layout.ts'
import {ground,obstacle} from '../terrain.ts'
import type {World} from './physicsPilot.ts'
import type {RaidInput,RaidSense} from './types.ts'

// Rate a short banked escape on both sides of the current velocity.
// Every contact is a present visual sighting. The approximation is used
// for a steering choice ONLY. Actual positions come from fly().
export function exitSide(s:World,fallback:number){
  const a=s.p[0],origin=position(a),velocity=new Vector3(a.vx,a.vy,a.vz)
  const right=new Vector3(-a.vz,0,a.vx).normalize(),nose=velocity.clone().normalize()
  let best=-Infinity,result=fallback
  for(const side of [-1,1]){
    const tilt=-side*1.31
    const rollTime=Math.min(.86,Math.abs(angle(a.bank-tilt))/3.8)
    let score=-rollTime*.43+(side===fallback?.08:0)
    for(const t of [1.15,2.45]){
      const swing=t-rollTime,rate=Math.min(.68,98/Math.max(110,a.speed))
      const yaw=swing*rate,arc=a.speed/rate
      const end=origin.clone().addScaledVector(velocity,rollTime).addScaledVector(nose,arc*Math.sin(yaw))
        .addScaledVector(right,side*arc*(1-Math.cos(yaw)))
      const clearance=end.y-ground(end.x,end.z,a.map)
      if(clearance<315||obstacle(end.x,end.y,end.z,a.map))score-=8
      const axis=nose.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(right,side*Math.sin(yaw))
      let exposure=0,returnShot=0
      for(let i=1;i<s.p.length;i++){
        const p=s.p[i]
        if(!p.life||s.tracks[i].sight?.tick!==s.tick)continue
        const ray=position(p).addScaledVector(new Vector3(p.vx,p.vy,p.vz),t).sub(end)
        const d=ray.length()
        if(d<115)score-=2
        ray.normalize()
        const noseOn=-ahead(p).dot(ray)
        exposure+=clamp((noseOn-.55)*2.25,0,1)*clamp((1600-d)/960,0,1)
        returnShot=Math.max(returnShot,axis.dot(ray)*clamp((1850-d)/1080,0,1))
      }
      score+=returnShot*.94-exposure*1.34
    }
    if(score>best){best=score;result=side}
  }
  return result
}

// When the second shooter enters the nose arc, take a short firing
// opportunity. Do not follow a distant aircraft while another has the tail.
export function firingPass(s:World,o:RaidSense,c:RaidInput){
  const a=s.p[0]
  const hard=s.config.boss==='elite',move=a.tactics?.mode
  if(!a.inertial||!o.visible||move&&(!hard||move===13||Math.abs(a.alpha)>.51)||a.lowAssist||a.returnTurn||a.returnDive||a.stalled||
     o.obstacleAhead||o.edge<1040||o.clearance<325||a.arsenal?.kind==='lance'||(o.incomingTime??9)<.85)return c
  const b=sightForGun(a,s.p[o.targetId],o.targetId,s.tick),d=o.target.range
  const off=Math.hypot(o.target.right*Math.cos(a.pitch),o.target.up)
  const reversal=a.tactics?.last===13&&s.tick<(a.tactics.cobraUntil??0)-310
  const passed=(b.x-a.x)*(b.vx-a.vx)+(b.y-a.y)*(b.vy-a.vy)+(b.z-a.z)*(b.vz-a.vz)>0
  const reacquire=reversal&&passed&&d<825&&off<1.92
  if(d<(reacquire?18:hard?88:130)||d>1410||!reacquire&&off>(hard?.66:.48))return c
  if(move&&(s.tick-a.tactics!.since<24||off>.235))return c
  const closing=((a.vx-b.vx)*(b.x-a.x)+(a.vy-b.vy)*(b.y-a.y)+(a.vz-b.vz)*(b.z-a.z))/Math.max(1,d)
  if(closing>40&&d<closing*.85+45)return c
  if(a.run&&a.run.leg!=='attack'&&off>.16)return c
  const dt=d/(a.stage===1?1410:1830)+(reacquire&&off>.29?.58:.16)
  const memory=a.talon?.fix?undefined:s.phase?.pursuit?.motion?.[o.targetId]
  const lead=(lag:number)=>{
    const at=position(a),offset=new Vector3(...X01_Muzzle).applyQuaternion(frameOf(a))
    const speed=a.stage===1&&s.phase?.merge===undefined?1410:1830
    let time=d/speed
    const aim=new Vector3(b.x,b.y,b.z)
    for(let k=0;k<3;k++){
      const t=time+lag
      aim.set(b.x+(b.vx-a.vx)*t,b.y+(b.vy-a.vy)*t,b.z+(b.vz-a.vz)*t).sub(offset)
      if(memory?.at===s.tick){
        const amount=Math.min(.28,t*t*.39)
        aim.x+=amount*memory.ax;aim.y+=amount*memory.ay;aim.z+=amount*memory.az
      }
      time=at.distanceTo(aim)/speed
    }
    return relative(a,aim)
  }
  const r=hard?lead(reacquire&&off>.29?.58:.148):relative(a,{x:b.x+(b.vx-a.vx)*dt,y:b.y+(b.vy-a.vy)*dt,z:b.z+(b.vz-a.vz)*dt})
  const high=a.y-o.terrainAhead>485
  if(!high&&r.up<-.14)return c
  const x=clamp(r.right*1.74),y=clamp(r.up*1.74)
  let fire=c.fire
  if(hard&&!a.modules?.control.disabled&&!a.reload&&a.ammo&&d<1240){
    const shot=lead(.045)
    fire=Math.hypot(shot.right*Math.cos(a.pitch),shot.up)<.046+7/d||!!a.talonBurst
  }
  return {...c,fire,vector:0,manual:false,bankKey:0,cursorX:x,cursorY:y,cursorLimit:1,right:x,up:y,
    thrust:closing>42&&d<600?.13:1,boost:closing<12&&a.speed<(reacquire?242:205)&&a.boost>(reacquire?1:17),flaps:false}
}

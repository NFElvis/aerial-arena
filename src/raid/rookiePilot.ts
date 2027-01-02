import {wingman14} from './wingman14.ts'
import {clamp} from '../core.ts'
import {aimRequest} from '../aero.ts'
import type {RadioMessage,RaidConfig,RaidInput,RaidSense} from './types.ts'

// Built-in rookie companion for human players in R10. It handles basic
// terrain avoidance and friendly-fire checks, but flies predictably, reacts
// late to missiles, ignores subsystem/vent opportunities, and tags along
// behind the leader—motivating players to bring their own AI wingman.
export function rookiePilot(v:RaidSense,rules?:RaidConfig['rules']):RaidInput{
  const cmd=rawPilot(v,rules)
  return (rules==='R14'||rules==='R15'||rules==='R15B'||rules==='R15C')?wingman14(v,cmd,'rookie'):cmd
}
function rawPilot(v:RaidSense,rules?:RaidConfig['rules']):RaidInput{
  const a=v.self,b=v.other,r=v.target
  const modern=rules==='R11'||rules==='R12'||rules==='R13'||(rules==='R14'||rules==='R15'||rules==='R15B'||rules==='R15C'),r10=rules==='R10'||modern
  const radio=(msg:RadioMessage)=>r10?{radio:msg}:{}
  const room=Math.min(v.clearance,a.y-v.terrainAhead)
  const flare=v.incomingTime!==null&&v.incomingTime<0.72
  if(room<215+Math.max(0,-a.vy)*1.8||v.obstacleAhead){
    return {up:1,thrust:1,flare,...radio({intent:'evade',focus:'boss',tag:'高度过低，拉起！'})}
  }
  if(v.incomingTime!==null&&v.incomingTime<0.85){
    const turn=Math.abs(a.bank)>0.25?-Math.sign(a.bank):v.id===2?-1:1
    return {
      right:turn,up:clamp(0.32-a.pitch,-0.4,0.8),thrust:1,flare,
      ...radio({intent:'evade',focus:'boss',tag:'有导弹！我先躲了'})
    }
  }
  if(!v.visible||b.x===null||b.y===null||b.z===null||b.vx===null||b.vy===null||b.vz===null){
    return {
      right:v.lastSeen?clamp(r.right*1.3):0.25,
      up:clamp(0.08-a.pitch,-0.4,0.5),
      thrust:0.65,
      ...radio({intent:'regroup',focus:'boss',tag:'跟丢目标，正在搜寻'})
    }
  }

  const d=r.range
  const leadMate=v.allies.find(p=>p.id===(v.leaderId??1))
  const distTo=(p:{x:number,y:number,z:number})=>Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)
  if(v.allies.some(p=>distTo(p)<95)){
    const side=v.id===2?-1:1
    return {right:side,up:clamp(0.18*side-a.pitch),thrust:0.35,...radio({intent:'clear',focus:'boss',tag:'靠太近了，让开点'})}
  }

  const dt=a.gun==='laser'?0:d/(modern?a.gun==='heavy'?((rules==='R15'||rules==='R15B'||rules==='R15C')&&v.mode==='battle'?1290:1140):1410:1450)
  const tx=b.x-a.x+(b.vx-(modern?a.vx:0))*dt,ty=b.y-a.y+(b.vy-(modern?a.vy:0))*dt,tz=b.z-a.z+(b.vz-(modern?a.vz:0))*dt
  const yaw=Math.atan2(Math.sin(a.yaw-Math.atan2(-tx,-tz)),Math.cos(a.yaw-Math.atan2(-tx,-tz)))
  const up=Math.atan2(ty,Math.hypot(tx,tz))-a.pitch
  const blocked=v.allies.some(p=>{
    const dist=distTo(p),frac=Math.min(1,dist/Math.max(1,d))
    return dist<d+180&&Math.hypot(p.x-a.x-tx*frac,p.y-a.y-ty*frac,p.z-a.z-tz*frac)<85
  })

  // Follows standard commands literally without smart crossfire geometry.
  let msg:RadioMessage={intent:'engage',focus:'boss',tag:a.rockets?'初训报到，紧跟在后':'导弹用尽，机炮支援'}
  let goalSpeed=d>1400?215:185
  if(leadMate&&v.order==='cover'){
    msg={intent:'cover',focus:'boss',tag:'收到掩护，尽力跟上'}
    goalSpeed=Math.min(220,leadMate.speed+15)
  }else if(leadMate&&v.order==='split'&&d>1900){
    msg={intent:'flank',focus:'boss',tag:'收到分进，略微侧偏'}
  }
  const thrust=clamp(0.45+(goalSpeed-a.speed)*0.02)
  const boost=a.speed<goalSpeed-28&&a.boost>30&&d>700
  const sideBias=leadMate&&v.order==='split'&&d>1900?(v.id===2?-0.18:0.18):0
  const steer=aimRequest(a,clamp((yaw+sideBias)*1.25),clamp(up*1.25),true)

  return {
    ...steer,
    thrust,boost,flare,
    fire:!blocked&&d<920&&Math.hypot(yaw,up)<0.09,
    missile:!blocked&&v.locked&&d>220&&d<2350,
    ...radio(msg)
  }
}

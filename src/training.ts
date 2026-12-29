import {isE6} from './e6/revision.ts'
// Player practice only. Do not change the frozen referees or replay pilots.
import {bot,clamp,angle,HZ,type Action,type Observation} from './core.ts'
import type {Kit} from './catalog.ts'
import {packed} from './payload.ts'
import type {BuiltinPilot} from './pilotProfile.ts'

export const trainingLevels={
  rookie:{label:'01　/　简单',name:'机动追踪',armament:'仅规避',note:'转向躲避，绝不还击'},
  hunter:{label:'02　/　普通',name:'近距格斗',armament:'主炮点射',note:'切入尾后，用主炮短点射'},
  ace:{label:'03　/　困难',name:'全装对抗',armament:'全部武器',note:'抢占高度，导弹与机炮协同'}
} as const

// Apply to the match copy only. Removing live stores also prevents spurious
// radar warnings and linked gun-pod bursts in the two introductory levels.
export function trainingKit(kit:Kit,tier:BuiltinPilot):Kit{
  if(tier==='ace')return kit
  const utility=kit.pack?.replace(/[^FB]/g,'')
  return packed(kit,utility||'--------')
}

// Start with the same airframe-aware navigation and terrain protection as
// free exhibition. The three practice pilots have different rules of engagement.
export function trainingPilot(v:Observation,tier:BuiltinPilot,fly=bot):Action{
  const a=v.self,r=v.target,t=v.time
  // Ordinary flies a relaxed intercept. Inside the merge, use the more
  // precise lead controller, but keep the same limited weapons and trigger.
  const tracking=tier==='hunter'&&v.visible&&r.range<1500
  const cmd=fly(v,tracking?'ace':tier)
  const risk=Math.min(v.clearance,a.y-v.terrainAhead,a.y-(v.terrainFan?.center.near??0))
  const safe=risk>320+Math.max(0,-a.vy)*2.8&&!v.obstacleAhead&&!a.returnDive&&!a.returnTurn&&v.edge>1150&&a.y<3850
  const inbound=v.incomingTime??Infinity
  if(tier==='rookie'){
    // Explicitly disarm on every path, including loss of contact and recovery.
    cmd.fire=cmd.missile=cmd.pod=cmd.reload=false
    delete cmd.select
    cmd.flare=inbound<.52&&a.flares>0&&!a.flareCD
    if(!safe||!v.visible||a.speed<140||a.stalled)return cmd
    const b=v.other,dx=b.x-a.x,dz=b.z-a.z
    // Predict the closest crossing on the visible track. Start separating
    // vertically before the player can fly through an otherwise gentle weave.
    const dy=b.y-a.y,x=b.vx-a.vx,y=b.vy-a.vy,z=b.vz-a.vz
    const cross=-(dx*x+dy*y+dz*z)/Math.max(1,x*x+y*y+z*z)
    if(cross>0&&cross<2.35&&Math.hypot(dx+x*cross,dy+y*cross,dz+z*cross)<96){
      const above=dy+y*cross<0||risk<610
      return {right:0,up:above?.77:-.61,thrust:.72,flare:cmd.flare,fire:false,missile:false,pod:false}
    }
    if(cmd.leg==='pass'||cmd.leg==='split')return cmd
    const nose=-(dx*Math.sin(b.yaw)+dz*Math.cos(b.yaw))/Math.max(1,Math.hypot(dx,dz))
    const threat=inbound<1.15||a.hitAge<1.3
    // Offer a crossing pass rather than an endless chase. Rejoin on a wide
    // arc when the player has fallen behind, with extra room for heavy jets.
    if(r.range<2350||threat){
      const side=a.legSide||Math.sign(a.bank<-.15?1:a.bank>.15?-1:r.right)||1
      const away=angle(r.right-(r.right<0?-Math.PI:Math.PI))
      const close=r.range<680||threat
      const tail=nose<-.77&&Math.abs(away)<1.28
      const sweep=clamp((2350-r.range)/1100,0,1)
      const bank=close?side*.68:tail?clamp(away*.48+side*.39,-.6,.6):
        clamp(r.right*.55+side*(.28+.38*sweep),-.61,.61)
      const height=clamp(b.y+(close?120:25),720,3150)
      return {right:bank,up:clamp((height-a.y)/1450-a.vy*.011,-.24,.29),
        thrust:clamp(.29+(168-a.speed)*.023+a.load*.27),flare:cmd.flare,fire:false,missile:false,pod:false}
    }
    return cmd
  }
  if(tier==='hunter'){
    // Move with the selected airframe, but allow a break between short bursts.
    // Suppress linked weapons even on an inherited airframe.
    cmd.missile=cmd.pod=false
    delete cmd.select
    const timeOnPass=1.35+.25*a.style
    cmd.fire=!!(v.visible&&cmd.fire&&t>10&&r.range<1050&&r.range>120&&
      t%timeOnPass<.89)
    if(!tracking&&safe&&v.visible&&!v.incoming&&a.speed>150){
      cmd.flaps=false
      if(cmd.cursorX!==undefined)cmd.cursorLimit=.76
      else if(!cmd.manual)cmd.right=clamp(cmd.right??0,-.76,.76)
      if(a.speed>205)cmd.boost=false
    }
    return cmd
  }
  // Historical practice had an extra pacing gate. On E6 the full
  // opponent uses the same rack and lock rules as the user.
  const elapsed=a.departure==null?Infinity:t-a.departure/HZ
  if(!isE6(a))cmd.missile=!!(v.visible&&cmd.missile&&t>10&&r.range>240&&elapsed>(a.followUp?2.3:7.5))
  if(safe&&v.visible&&!v.incoming&&a.speed>165&&r.range>3700&&a.y<2400){
    // Begin above the merge when there is space to descend.
    cmd.up=Math.max(cmd.up??0,clamp((Math.min(2450,v.other.y+480)-a.y)/960-a.vy*.009,0,.48))
  }
  return cmd
}

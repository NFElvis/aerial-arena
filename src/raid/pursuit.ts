import {since} from './rules.ts'
import {angle,clamp,position,relative} from '../core.ts'
import type {World} from './physicsPilot.ts'
import type {Raid,RaidInput,RaidSense} from './types.ts'

// The instructor sees velocity tracks on the same 10 Hz clock as his pilot.
// A continuous orbit counts once. Two separate breaks in the same direction
// justify a guess about a third. Lose the contact and the sampled arc resets.
type Habit={tick:number,heading:number,arc:number,steady:number,breakAt:number,direction:number,repeats:number,threat:number}
type Motion={at:number,vx:number,vy:number,vz:number,ax:number,ay:number,az:number}
export type Pursuit={
  motion?:Record<number,Motion>
  contacts:Record<number,Habit>,pressure?:number,reversal?:number,opening?:number,trap?:number,lured?:number,damaged?:number
  breakaway?:{start:number,side:number}
}
const delay=6
function watchTurn(m:Pursuit,id:number,tick:number,vx:number,vz:number){
  const h=Math.atan2(vx,-vz),speed=Math.hypot(vx,vz)
  const c=m.contacts[id]??={tick:-60,heading:h,arc:0,steady:0,breakAt:-2000,direction:0,repeats:0,threat:0}
  const delta=angle(h-c.heading)
  c.heading=h
  if(c.tick+delay!==tick||speed<70||Math.abs(delta)>.19){
    c.arc=0;c.steady=0;c.tick=speed<70?-60:tick
    return
  }
  c.tick=tick
  if(Math.abs(delta)<.012){
    if(++c.steady>4)c.arc=0
    return
  }
  c.steady=0
  if(c.arc*delta<0)c.arc=0
  const prior=Math.abs(c.arc)
  c.arc+=delta
  if(prior>=.39||Math.abs(c.arc)<.39||tick-c.breakAt<108)return
  const sign=Math.sign(c.arc)
  c.repeats=sign===c.direction&&tick-c.breakAt<1350?Math.min(c.repeats+1,3):1
  c.breakAt=tick;c.direction=sign
}

export function readBreak(s:Raid,id:number){
  const c=s.phase?.pursuit?.contacts[id]
  if(!c||c.repeats<2||s.tick-c.breakAt>1200||s.tick!==c.tick)return 0
  return c.direction
}

export function watchFormation(s:World){
  if(!s.phase)return
  const m:Pursuit=s.phase.pursuit??={contacts:{}}
  const a=s.p[0]
  let seen=0,guns=0
  for(let i=1;i<s.p.length;i++){
    if(m.contacts[i])m.contacts[i].threat*=.977
    if(s.tracks[i].sight?.tick!==s.tick)continue
    const b=s.p[i]
    if(!b.life)continue
    watchTurn(m,i,s.tick,b.vx,b.vz)
    if(a.inertial&&s.config.boss==='elite'){
      // Two successive observations are needed to estimate curvature.
      // Never extrapolate acceleration across loss of sight.
      const samples=m.motion??={},prev=samples[i]
      const dt=prev?.at===s.tick-delay?delay/60:0
      const accel=(key:'vx'|'vy'|'vz',rate:'ax'|'ay'|'az')=>dt?
        clamp((b[key]-prev[key])/dt*.74+prev[rate]*.26,-113,113):0
      samples[i]={at:s.tick,vx:b.vx,vy:b.vy,vz:b.vz,ax:accel('vx','ax'),ay:accel('vy','ay'),az:accel('vz','az')}
    }
    if(a.stage===2&&b.life<40)m.damaged=s.tick
    const r=relative(a,b),d=r.range
    if(d>2450)continue
    const bearing=relative(b,a)
    const nose=Math.hypot(r.right*Math.cos(a.pitch),r.up)
    const pursuer=Math.hypot(bearing.right*Math.cos(b.pitch),bearing.up)
    seen++
    if(pursuer<.43&&d<1410)guns++
    // A pilot holding a firing angle is a more important threat than a
    // briefly exposed wingman. The threat fades with lost time on target.
    if(pursuer<.42&&d<1760)m.contacts[i].threat=Math.min(1,m.contacts[i].threat+.055*(1-pursuer/.48))
    if(a.stage!==2)continue
    if(nose<.64&&pursuer<.66&&d>1150)m.opening=s.tick
    if(nose>1.6&&pursuer<.53&&d<940){
      m.pressure=i
      const closing=((b.vx-a.vx)*(a.x-b.x)+(b.vy-a.vy)*(a.y-b.y)+(b.vz-a.vz)*(a.z-b.z))/Math.max(1,d)
      if(i===s.target[0]&&closing>32&&d<580&&a.speed>155&&s.tick-(m.trap??-500)>430){
        m.trap=s.tick;m.lured=i
      }
    }
    if(m.pressure===i&&nose<.49&&d<1380&&pursuer>.97){m.reversal=s.tick;delete m.pressure}
  }
  let crossfireSeen=false
  if(since(s.config.rules,10)&&seen>=2){
    outer:for(let i=1;i<s.p.length;i++)if(s.p[i].life&&s.tracks[i].sight?.tick===s.tick)
      for(let j=i+1;j<s.p.length;j++)if(s.p[j].life&&s.tracks[j].sight?.tick===s.tick){
        const uI=position(s.p[i]).sub(a).normalize(),uJ=position(s.p[j]).sub(a).normalize()
        if(uI.dot(uJ)<=.5736){crossfireSeen=true;break outer}
      }
  }
  const ventDelay=since(s.config.rules,10)&&crossfireSeen?138:102
  if(a.vent&&a.ventStart!==undefined&&s.tick-a.ventStart>=ventDelay&&seen>=2&&guns&&
     (m.breakaway?.start??-1)<a.ventStart){
    const side=crossfire(s)
    m.breakaway={start:s.tick,side:Math.abs(side)>.15?-Math.sign(side):a.run?.side||-Math.sign(a.bank||1)}
  }
}

// Leave the countershot open for at least 1.7 seconds. If a second shooter
// still brackets the pass, roll out through the clearer shoulder using
// normal stick commands. The pilot can continue shooting into the bank.
export function breakFormation(s:Raid,o:RaidSense,c:RaidInput){
  const turn=s.phase?.pursuit?.breakaway,a=s.p[0]
  if(!turn||s.tick-turn.start>=115||!a.vent||a.arsenal||a.speed<135||
      o.clearance<390||o.edge<1200||a.y>3580||(o.incomingTime??10)<1.17)return
  const k=s.tick-turn.start
  const down=a.y>1830&&o.clearance>990&&a.y-o.terrainAhead>970
  const u=clamp((down?-.52:.61)-a.pitch*1.34,-.7,.81)
  return {...c,cursorX:undefined,cursorY:undefined,manual:false,bankKey:0,vector:0,
    right:turn.side*(k<72?1:.51),up:u,flaps:false,thrust:1,boost:a.speed<254&&a.boost>(a.boosting?1:10)}
}

// Signed lateral exposure to aircraft that can point into the extension.
// Positive means the right exit is more crowded. Do not chase a ghost track.
export function crossfire(s:World){
  const a=s.p[0]
  let danger=0
  for(let id=1;id<s.p.length;id++){
    if(s.tracks[id].sight?.tick!==s.tick)continue
    const b=s.p[id]
    if(!b.life)continue
    const r=relative(a,b)
    if(r.range>1850)continue
    const gun=relative(b,a)
    const threat=clamp(1-Math.hypot(gun.right*Math.cos(b.pitch),gun.up)/1.28,0,1)
    danger+=Math.sin(r.right)*(.36+threat)*clamp((2100-r.range)/1250,0,1)
  }
  return danger
}

// Prefer a real closing window over a long chase after the previous target.
// A steep rear bearing can be a suitable target on the entry to a reversal.
export function crossingTarget(s:World,held:number,turning:boolean){
  const a=s.p[0]
  if(a.arsenal||a.frostWindup)return held
  let best=0,next=held
  for(let i=1;i<s.p.length;i++){
    if(s.tracks[i].sight?.tick!==s.tick)continue
    const b=s.p[i]
    if(!b.life)continue
    const r=relative(a,b),d=r.range
    if(d<680||d>3050)continue
    const back=relative(b,a)
    const theta=Math.hypot(r.right*Math.cos(a.pitch),r.up)
    const inbound=Math.hypot(back.right*Math.cos(b.pitch),back.up)
    const closing=((a.vx-b.vx)*(b.x-a.x)+(a.vy-b.vy)*(b.y-a.y)+(a.vz-b.vz)*(b.z-a.z))/d
    const clean=theta<.68&&inbound<.68&&closing>145
    if(!clean&&(!turning||inbound>1.06||d<890))continue
    const threat=s.phase?.pursuit?.contacts[i]?.threat??0
    const score=(clean?5:2.5)-inbound*1.35-theta*.29-Math.abs(d-1570)*.00091+(held===i?.39:0)+threat*1.14
    if(score>best){best=score;next=i}
  }
  return next
}

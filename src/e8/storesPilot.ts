import type {Action,VisibleObservation} from '../core.ts'
import {BRAIN,HZ,LIMIT} from '../contestRules.ts'
import {activeCount,specials,type Special} from '../payload.ts'
import {channelWidth,grazePoints,missiles,pointsByCard} from './weapons.ts'

// Choices for a game pilot only. The rack, lock acquisition and missile
// simulation are unchanged. Read one visible snapshot, never rival inputs,
// decoy inventory, future paths or private weapon timers.
export function chooseStores(o:VisibleObservation,limit:number=LIMIT):Pick<Action,'select'|'missile'>{
  const {self:a,other:b,target:r}=o
  if(!a.stock||!a.rockets||a.salvo||a.recycle>BRAIN)return {missile:false}
  const d=Math.max(1,r.range),angle=Math.hypot(r.right*Math.cos(a.pitch),r.up)
  if(angle>.64)return {missile:false}
  const x=(b.x-a.x)/d,y=(b.y-a.y)/d,z=(b.z-a.z)/d
  const away=(b.vx*x+b.vy*y+b.vz*z)/Math.max(1,b.speed)
  const closing=a.vx*x+a.vy*y+a.vz*z-away*b.speed
  const tail=away>.32,head=away<-.55,opening=closing<0
  const hurry=o.time>limit/HZ-12||a.life<=22
  // The rail follows the aircraft's motion. A large angle of attack
  // during a snapshot matters more for a sluggish round than the Swift.
  const path=Math.acos(Math.max(-1,Math.min(1,(a.vx*x+a.vy*y+a.vz*z)/Math.max(1,a.speed))))
  const tight=angle<.105&&path<.23
  // Our own decoy-miss notice is evidence, not knowledge of hostile stock.
  const spoofed=a.missedBy===2&&a.resultTick!=null&&o.time-a.resultTick/HZ<4
  // An imminent break may lose the current close-range firing window.
  const threatened=o.incomingTime!=null&&o.incomingTime<2.2
  const spend=spoofed||o.time>limit/HZ*.56||a.life<56||a.hitAge<1.5
  let choice:Special|undefined,best=-Infinity,ready=false
  for(const id of specials){
    if(!activeCount(a.stock,id)||d>missiles[id].range||angle>channelWidth(id))continue
    // Compare where the encounter is heading by the end of a fresh lock.
    // Keep a good lock when two candidates have nearly the same value.
    const remaining=missiles[id].lock-(id===a.missile?a.lock:0)
    const range=d-closing*remaining/HZ
    if(range<90)continue
    const aim=angle+.48*path
    let value:number,good:boolean
    switch(id){
      case 'comet':
        // One heavy round costs two hardpoints. Look for a stable chase
        // or a clean nose-on pass after the initial long-range lock.
        value=(tail?7:head?2:3)+(spoofed?3:0)
        good=tail&&range>310&&range<2850&&aim<.34||
          !head&&range>390&&range<1690&&aim<.245||
          head&&range>520&&range<(a.departure===undefined?1320:1550)&&path<.18&&angle<.16||
          spend&&range>400&&range<1920&&aim<.29
        break
      case 'twin':
        // Both rails leave together. Favour a short crossing and use
        // the remaining firing window before a defensive break.
        value=(range<1220?6:2)+(tail?1:head?-2:0)+(spoofed?3:0)
        good=range>170&&range<(tail?1640:threatened?1510:head?1250:1330)&&
          (aim<(head&&!spend ? .235 : .395)||spend&&angle<.24)
        break
      case 'horizon':
        value=range>1950?5:1
        good=range>(tail?950:head?2770:1600)&&aim<.31
        break
      case 'swift':
        value=(range<1050?6:2)+(angle>.22?2:0)
        good=range>125&&range<(tail?1370:threatened?1510:head?1250:1170)&&aim<.58
        break
      case 'nova':
        value=(b.life<=grazePoints?9:range<1160?5:2)
        good=range>180&&range<(tail?1420:1220)&&aim<.39
        break
      case 'standard':
        value=range>990?4:3
        good=range>200&&range<(tail?2200:head?1510:1660)&&aim<.36
        break
    }
    if(hurry&&tight&&range>240&&id!=='horizon')good=true
    if(opening&&range>.8*missiles[id].range)good=false
    if(b.life<=pointsByCard[id]*(id==='twin'?2:1))value+=1
    if(id===a.initialType&&a.departure===undefined)value+=1.5
    if(id===a.missile)value+=.3+2.2*a.lock/missiles[id].lock
    // Start building the lock while closing, so a short cue isn't missed.
    // A usable alternative outranks an already locked, unsuitable store.
    if(good)value+=15
    if(value>best){best=value;choice=id;ready=good}
  }
  return {select:choice===a.missile?undefined:choice,missile:ready}
}

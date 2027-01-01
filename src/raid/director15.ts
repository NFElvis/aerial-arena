import {alive13,available13,blue13,nextLens13,sameLens13,type Beat13,type Lens13} from './show13Plan.ts'
import type {Raid,RaidEvent} from './types.ts'

export type Hits15=ReadonlyMap<number,{tick:number,actor:number,target:number}>
export type Guide15={losses:readonly RaidEvent[],hits?:Hits15}
export const guide15=(events:readonly RaidEvent[],hits?:Hits15):Guide15=>({
  losses:events.filter(e=>e.type==='kill'||e.type==='crash'),hits
})
const distance=(p:{x:number,y:number,z:number},q:{x:number,y:number,z:number})=>
  Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
const pair=(focus:number,partner:number):Lens13=>({focus,partner,mode:'track',cut:true})
const close=(focus:number):Lens13=>({focus,mode:'portrait',cut:true})
const sees=(c:Lens13,i:number)=>c.mode!=='missile'&&c.mode!=='wide'&&
  (c.focus===i||c.mode==='track'&&c.partner===i)
const nearby=(events:readonly RaidEvent[],e:RaidEvent)=>events.find(x=>x.target!==e.target&&Math.abs(x.tick-e.tick)<90)

// Start on the intended pair, not on the owner's current automatic lock.
// Recorded deaths inside a merged beat can be covered by a single two-shot.
export function openClip15(b:Beat13,guide?:Guide15):Lens13{
  if(b.kind==='decision')return {focus:b.target,mode:'wide',cut:true}
  if(b.kind==='crash'||b.actor===b.target)return close(b.target)
  if(guide){
    const losses=guide.losses.filter(e=>e.tick>=b.first&&e.tick<=b.last)
    const first=losses[0],other=first&&nearby(losses,first)
    if(first&&other)return pair(first.target,other.target)
    if(b.orphan){
      const fallen=guide.losses.find(e=>e.target===b.actor)
      return fallen&&fallen.tick>b.first?pair(b.actor,b.target):close(b.target)
    }
  }
  return pair(b.actor,b.target)
}

// Truncate only an automatic highlight, after scheduling the playlist.
// Shared picks keep their original bounds for manual angles and re-cuts.
// 40 frames after the last loss = 1.33–1.67 s at the default slow rates.
export function highlightEnd15(b:Beat13,guide:Guide15){
  if(b.terminal||b.kind!=='kill'&&b.kind!=='crash')return b.last
  let last=b.tick
  for(const e of guide.losses)if(e.tick>last&&e.tick<=b.last)last=e.tick
  return Math.min(b.last,last+40)
}

function engagement(s:Raid,cam:Lens13){
  let best=-Infinity,chosen:Lens13|undefined,current=-Infinity
  for(const [i,a] of s.p.entries())if(a.life>0)for(const [j,b] of s.p.entries()){
    if(!b.life||blue13(s,i)===blue13(s,j))continue
    const gap=distance(a,b)
    const score=4400/(gap+210)+(s.target[i]===j?2:0)+(s.target[j]===i?.7:0)+
      (a.flash?1:0)+(b.hitAge<.9?1:0)+(a.lock>0?1:0)+(cam.focus===i?.95:0)
    if(cam.focus===i&&cam.partner===j)current=score
    if(score>best){best=score;chosen=pair(i,j)}
  }
  return {chosen,current,best}
}

// Stateful presentation only. The live path receives no recording index:
// no speculative missile cut, no freeze and no use of later outcomes.
// Replays borrow the exact projectile id/owner/victim from verified contacts.
export class Director15{
  private last=-1
  private age=0
  private sinceRide=Infinity
  private following?:{id:number,owner:number,target:number}
  private hold?:{tick:number,seen:number}
  private rode=false
  reset(){
    this.last=-1;this.age=0;this.sinceRide=Infinity
    this.following=undefined;this.hold=undefined;this.rode=false
  }

  cut(s:Raid,cam:Lens13,rate=1,guide?:Guide15,beat?:Beat13):Lens13|undefined{
    if(this.last===s.tick)return
    if(this.last+1!==s.tick)this.reset()
    const first=this.last<0
    this.last=s.tick
    const speed=Math.max(.1,Math.min(8,rate||1)),dt=1/(60*speed)
    this.age+=dt;this.sinceRide+=dt
    const select=(lens:Lens13)=>{
      if(sameLens13(lens,cam))return
      this.age=0
      return lens
    }
    const alive=(i:number)=>alive13(s,i)
    const loss=guide?s.events.filter(e=>e.type==='kill'||e.type==='crash'):[]
    // The missile must never be replaced in flight by another round on
    // the same rail. Return to its true recipient on the contact frame.
    const flight=this.following
    if(flight){
      const q=s.projectiles.find(q=>q.id===flight.id&&q.owner===flight.owner&&q.target===flight.target&&!q.passed)
      if(q&&alive(flight.target))return
      this.following=undefined
      const i=flight.target
      if(loss.some(e=>e.target===i))this.hold={tick:s.tick,seen:0}
      return select(close(i))
    }
    // Keep both halves of an existing pair shot intact, including slot 0.
    // Let the normal simulation and playback clocks continue to advance.
    if(guide){
      if(this.hold){
        this.hold.seen+=dt
        if(this.hold.seen>=1.6||s.tick-this.hold.tick>=132)this.hold=undefined
      }
      const shown=loss.find(e=>sees(cam,e.target))
      if(shown)this.hold={tick:s.tick,seen:0}
      if(this.hold)return
      if(loss.length){
        const id=loss[0].target
        this.hold={tick:s.tick,seen:0}
        return select(loss.length>1?pair(id,loss[1].target):close(id))
      }
    }
    if(s.winner)return
    const broken=!alive(cam.focus)||cam.mode==='track'&&cam.partner!==undefined&&!alive(cam.partner)
    if(cam.mode==='missile')return select(nextLens13(s,cam.focus,'track'))
    if(first&&!beat&&s.tick<=1&&s.p.length>2)return select({focus:available13(s,cam.focus),mode:'wide',cut:true})
    if(cam.mode==='track'&&cam.partner===undefined&&!broken){
      return select(nextLens13(s,cam.focus,'track',s.target[cam.focus]))
    }

    // A shot is eligible only after launch, with enough remaining flight
    // to read the actual path. Neither misses nor proximity bursts qualify.
    const upcoming=guide?.losses.find(e=>e.tick>s.tick&&e.tick-s.tick<=Math.ceil(speed*210))
    if(guide?.hits&&!broken&&this.age>=2.65&&this.sinceRide>=16&&(!beat||!this.rode)&&speed<=1.5){
      for(const q of s.projectiles){
        if(q.kind!=='chaser'||q.passed||q.lured||s.tick-q.born<5||!alive(q.owner)||!alive(q.target))continue
        const hit=guide.hits.get(q.id)
        if(!hit||hit.actor!==q.owner||hit.target!==q.target||blue13(s,q.owner)===blue13(s,q.target))continue
        const time=(hit.tick-s.tick)/(60*speed)
        if(time<1.1||time>1.74||distance(q,s.p[q.target])<340)continue
        if(beat&&(beat.actor!==q.owner||beat.target!==q.target||beat.tick!==hit.tick||beat.last-hit.tick<38))continue
        if(upcoming&&upcoming.tick!==hit.tick&&upcoming.tick<hit.tick+105*speed)continue
        if(upcoming&&nearby(guide.losses,upcoming))continue
        this.following={id:q.id,owner:q.owner,target:q.target}
        this.sinceRide=0;this.rode=true
        return select({focus:q.owner,mode:'missile',projectile:q.id,cut:true})
      }
    }
    if(beat){
      // Clips have a deliberately limited span. Never flip the camera
      // between attack and victim on consecutive sides of the hit tick.
      if(!broken||s.tick>=beat.tick)return
      if(alive(beat.target))return select(close(beat.target))
      if(alive(beat.actor))return select(close(beat.actor))
      return
    }
    // Prepare a replay two-shot before the engagement, with no label or
    // commentary about its result. A live director cannot enter this path.
    if(guide&&upcoming){
      const {target,actor}=upcoming,second=nearby(guide.losses,upcoming)
      if(!broken&&sees(cam,target)&&(!second||sees(cam,second.target)))return
      if(!broken&&this.age<2.5)return
      if(second&&alive(second.target))return select(pair(target,second.target))
      if(!alive(actor)||target===actor)return select(close(target))
      return select(pair(target,actor))
    }

    // Live coverage has a general minimum dwell only. No replay-only
    // death treatment or freeze is inserted into an ongoing flight.
    if(!guide&&broken&&this.age<1.35&&this.age*speed<1.55)return
    if(!broken&&this.age<(cam.mode==='wide'?4.25:cam.mode==='portrait'?2.7:3.4))return
    const {chosen,current,best}=engagement(s,cam)
    if(!chosen)return
    if(broken||cam.mode!=='track')return select(chosen)
    if(best>current*1.27+1.6||this.age>=6.2&&chosen.focus!==cam.focus)return select(chosen)
    if(this.age>=7.8)return select(nextLens13(s,cam.focus,'chase'))
  }
}

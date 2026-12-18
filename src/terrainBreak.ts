import {HZ,skyDist,type Match,type Slot} from './core.ts'
import {sightRange} from './sight.ts'

// Only evaluate a completed replay. Both aircraft must be in visual range
// and out of cloud throughout the break. A hidden spawn, interrupted
// recording or memory from before a takeover is never a tactical event.
export function terrainBreak(frames:Match[],from:number){
  type Moment={tick:number,at:number,duration:number,range:number,reset?:Slot}
  let best:Moment|undefined
  const end=frames.at(-1)
  if(!end||end.free||!end.p[0].realistic||!end.p[0].pack||!end.p[1].pack)return
  let last=-1
  for(let i=from;i<frames.length;i++){
    const s=frames[i]
    if(!s||s.tick!==i||s.p[0].clouded||s.p[1].clouded||skyDist(...s.p)>=sightRange-200){
      last=-1
      continue
    }
    if(s.sight?.tick!==i)continue
    const duration=i-last-1
    if(last>=from&&duration>=.8*HZ){
      const before=frames[last]
      const reset=([0,1] as const).find(seat=>{
        const p=before.p[seat]
        if(p.lock<12)return false
        for(let j=last+1;j<i;j++){
          const q=frames[j].p[seat]
          if(q.missile!==p.missile||q.departure!==p.departure)return false
          if(!q.lock)return true
        }
        return false
      })
      if(!best||reset!==undefined&&best.reset===undefined||
          (reset===undefined)===(best.reset===undefined)&&duration>best.duration){
        best={tick:last+1,at:Math.max(from,last+1-2*HZ),duration,range:Math.round(skyDist(...s.p)),reset}
      }
    }
    last=i
  }
  return best
}

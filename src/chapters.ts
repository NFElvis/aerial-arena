import {HZ,skyDist,type Match,type Slot} from './core.ts'
import {pursuitMoment} from './pursuit.ts'
import {terrainBreak} from './terrainBreak.ts'

export type SceneMark={label:string,at:number,focus?:Slot}
// Use the last of equally costly mistakes. Branch from a stored frame,
// leaving five seconds to change the outcome, or ten for a quiet finish.
export function practicePoint(frames:Match[],from:number,pilot:Slot,takenAt?:number){
  const end=frames.length-1
  if(takenAt!==undefined&&takenAt>=from&&takenAt<end)return takenAt
  let best=0,at=end-10*HZ
  for(let i=from+1;i<=end;i++){
    const drop=frames[i-1].p[pilot].life-frames[i].p[pilot].life
    if(drop>0&&drop>=best){best=drop;at=i-5*HZ}
  }
  if(at<=from)at=end-10*HZ
  return at>from?at:undefined
}

export function highlights(frames:Match[],from:number,takenAt?:number){
  // Record whole simulation frames only, so taking over at a highlight
  // starts in the same state as stepping forward from the previous frame.
  const marks:SceneMark[]=[]
  if(frames[from]?.free||frames.length-from<2*HZ)return marks
  let distance=550,pass=-1
  let dodge:SceneMark|undefined,damage:SceneMark|undefined,best=0
  for(let i=from+1;i<frames.length;i++){
    const now=frames[i],prev=frames[i-1],range=skyDist(...now.p)
    if(range<distance){distance=range;pass=i}
    for(const j of [0,1] as const){
      if(now.p[j].dodges>prev.p[j].dodges)dodge={at:i,label:'机动',focus:j}
      const delta=prev.p[j].life-now.p[j].life
      if(delta>best&&!now.p[j].crashed){
        best=delta
        damage=now.collision?.tick===i?{at:i,label:'相撞',focus:j}:{at:i,label:'命中',focus:j===0?1:0}
      }
    }
  }
  const add=(item:SceneMark|undefined,seconds:number)=>{
    if(!item)return
    const at=Math.max(from,item.at-Math.round(seconds*HZ))
    if(!marks.some(m=>Math.abs(at-m.at)<1.6*HZ))marks.push({...item,at})
  }
  const end=frames[frames.length-1]
  if(end.winner!==null)add({at:end.tick,label:'终局'},3.2)
  const cover=terrainBreak(frames,Math.max(from,takenAt??from))
  if(damage?.label==='相撞')add(damage,2.1)
  const chase=pursuitMoment(frames,Math.max(from,takenAt??from))
  if(chase)add({at:chase.at,label:chase.reversed?'反咬':'咬尾',focus:chase.seat},0)
  const before=marks.length
  if(cover)add({at:cover.at,label:'遮挡',focus:cover.reset},0)
  if(before===marks.length)add(dodge,2.2)
  if(pass>=0)add({at:pass,label:'交汇'},1.85)
  add(damage,2.1)
  return marks.sort((a,b)=>a.at-b.at)
}

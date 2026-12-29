import {impactLabel} from './e6/telemetry.ts'
import {HZ,relative,skyDist,type Match,type Slot} from './core.ts'
import {sides} from './contestRules.ts'
import {missiles} from './catalog.ts'
import {describeHit,zoneName} from './hitFeedback.ts'

export type Angle='出场'|'同框'|'追击'|'伴飞'|'交汇'|'追弹'|'防守'|'反击'|'战术俯瞰'|'来弹'|'回看'|'胜者'
export type Shot={start:number,stop:number,focus:Slot,mode:number,label:Angle,missile?:number,cross?:number,lens?:'reveal'|'flyby'|'incoming'|'replay'|'winner',flip?:boolean,progress?:number}
type Candidate=Shot&{weight:number}
export type Caption={tick:number,side:Slot,title:string,detail:string,rank:number}
type Slow={start:number,stop:number,rate:number}
export type Rundown={shots:Shot[],cues:Caption[],slow:Slow[],deficit:number,closest:number,turn?:Caption}
type Track={id:number,owner:Slot,born:number,first:number,last:number,near:number,distance:number,hit:boolean,lured:boolean}
const other=(i:Slot):Slot=>i?0:1
const angle=(s:Match,i:Slot)=>{
  const r=relative(s.p[i],s.p[other(i)])
  return Math.hypot(r.right,r.up)
}
const hold=92
// A bounded set of continuous windows, not a frame-by-frame camera vote.
// All decisions use replay frames only. Captions start on the evidence tick.
export function rundown(frames:Match[],from=0):Rundown{
  const end=frames.length-1,last=frames[end]
  const candidates:Candidate[]=[],cues:Caption[]=[],slow:Slow[]=[]
  const tracks=new Map<number,Track>()
  const hits=[-Infinity,-Infinity],gun=[-Infinity,-Infinity]
  let deficit=0,closest=Infinity,turn:Caption|undefined
  const window=(c:Candidate)=>{
    c.start=Math.max(from,c.start);c.stop=Math.min(end+1,c.stop)
    if(c.mode!==15&&c.stop-c.start<hold&&c.stop===end+1)c.start=Math.max(from,c.stop-hold)
    if(c.start-from<hold&&c.start>from){
      if(c.mode===15)return
      c.start=from
    }
    if(c.stop-c.start>=(c.mode===15?35:hold))candidates.push(c)
  }
  const cue=(tick:number,side:Slot,title:string,detail:string,rank:number)=>cues.push({tick,side,title,detail,rank})
  const ramp=(tick:number,before:number,after:number,rate:number)=>slow.push({start:Math.max(from,tick-before),stop:tick+after,rate})
  const winner=last.winner
  for(let t=from;t<=end;t++){
    const s=frames[t],previous=frames[t-1]
    if(!s)continue
    const distance=skyDist(...s.p)
    closest=Math.min(distance,closest)
    if(winner===0||winner===1)deficit=Math.max(deficit,s.p[other(winner)].life-s.p[winner].life)
    if(t>from&&t<end&&distance<235&&distance<=skyDist(...previous.p)&&distance<skyDist(...frames[t+1].p)
      &&skyDist(...frames[Math.max(t-36,from)].p)>distance+60){
      window({focus:angle(s,0)<angle(s,1)?0:1,start:t-60,stop:t+57,cross:t,mode:9,label:'交汇',weight:62})
      cue(t,0,'近距交汇','两机间距 '+Math.round(distance)+' 米',2)
      if(distance<95)ramp(t,17,16,.56)
    }
    for(const m of s.projectiles){
      if(m.kind!=='chaser')continue
      let path=tracks.get(m.id)
      if(!path){
        path={id:m.id,born:m.born,owner:m.owner,first:t,last:t,near:t,distance:Infinity,hit:false,lured:false}
        tracks.set(m.id,path)
        if(m.beat!==2)cue(t,m.owner,'导弹离架',missiles[m.card??'standard'].name,3)
      }
      const range=skyDist(m,s.p[other(m.owner)])
      if(range<path.distance){path.distance=range;path.near=t}
      path.last=t;path.lured||=m.lured
    }
    for(const c of s.contacts){
      if(c.kind!=='chaser'||!c.part)continue
      const path=tracks.get(c.id)
      if(path){path.hit=true;path.near=t;path.distance=0}
    }
    if(t===from)continue
    for(const i of sides){
      const j=other(i),a=s.p[i],p=previous.p[i]
      if(a.flares<p.flares)cue(t,i,'释放诱饵','剩余 '+a.flares+' 次',4)
      if(a.dodges>p.dodges){
        cue(t,i,'机动脱险','来弹掠过',6)
        window({start:t-84,stop:t+49,focus:i,mode:7,label:'防守',weight:58})
      }else if(a.evadeKind===2&&a.evadeAge===0&&p.evadeAge!==0)cue(t,i,'诱饵奏效','来弹脱靶',5)
      const hit=s.strikes?.[i]
      if(!hit||hit.tick!==t)continue
      const reverse=t-hits[j]<5*HZ&&hits[j]>hits[i]&&p.life<previous.p[j].life
      hits[i]=t
      const lead=a.life>s.p[j].life&&p.life<=previous.p[j].life
      if(hit.gun&&t-gun[i]<34&&!hit.fatal&&!hit.critical&&!lead)continue
      if(hit.gun)gun[i]=t
      const info=describeHit(hit)
      if(winner===i&&lead){
        const impact=s.contacts.find(c=>c.owner===i&&c.part&&c.card)
        const weapon=impactLabel(s,i,impact?.card?missiles[impact.card].name:hit.gun?'机炮':'导弹')
        turn={tick:t,side:i,title:p.life<previous.p[j].life?'反超':'取得领先',detail:weapon+'命中'+zoneName(hit),rank:10}
      }
      cue(t,i,hit.fatal?info.result:lead&&p.life<previous.p[j].life?'机况反超':reverse?'转守为攻':info.result,info.area,hit.fatal?12:reverse||lead?10:info.major?8:6)
      const mode=hit.gun&&angle(s,i)<.18?0:9
      window({start:t-79,stop:t+54,focus:i,mode,label:reverse?'反击':'追击',weight:hit.fatal?92:reverse?80:info.major?68:49})
      if(hit.fatal||reverse||hit.loss>=30)ramp(t,23,19,hit.fatal?.38:.58)
    }
  }
  for(const path of tracks.values()){
    const {near,hit,owner,distance,id,first,last}=path
    if(!hit&&(distance>85||last===end&&near===end))continue
    const close=distance<39
    if(!hit&&close)ramp(near,18,17,.5)
    if(hit)ramp(near,15,12,.53)
    // Don't chase distant misses, swap targets during a salvo, or follow
    // a missile beyond a confirmed pass. Use a defender view on breakaways.
    if(hit||(!path.lured&&close)){
      window({start:Math.max(first+2,near-162),stop:Math.min(last+(hit?23:1),near+20),
        focus:owner,mode:15,label:'追弹',missile:id,weight:hit?(near===end?115:87):63})
    }else window({start:near-69,stop:near+56,focus:other(owner),mode:9,label:'防守',weight:59})
  }
  const selected:Shot[]=[]
  candidates.sort((a,b)=>b.weight-a.weight||a.start-b.start)
  for(const c of candidates){
    const buffer=c.mode===15||c.cross!==undefined?hold:26
    if(selected.some(x=>{
      const gap=x.mode===15||x.cross!==undefined?hold:buffer
      return x.start<c.stop+gap&&x.stop+gap>c.start
    }))continue
    if((c.cross!==undefined||c.mode===15)&&c.stop<end+1&&end+1-c.stop<hold)continue
    selected.push(c)
  }
  selected.sort((a,b)=>a.start-b.start)
  const shots:Shot[]=[]
  const add=(s:Shot)=>{
    const prev=shots.at(-1)
    if(prev&&prev.mode===s.mode&&prev.focus===s.focus&&!s.cross&&!prev.cross&&!s.missile&&!prev.missile)prev.stop=s.stop
    else shots.push(s)
  }
  function fill(start:number,stop:number,next?:Shot){
    if(stop<=start)return
    const prev=shots.at(-1)
    if(stop-start<hold){
      if(prev&&prev.mode!==15&&!prev.cross){prev.stop=stop;return}
      if(next&&next.mode!==15&&!next.cross){next.start=start;return}
    }
    while(start<stop){
      const lastShot=shots.at(-1)
      const intro=start-from<5*HZ
      const s=frames[start],a=angle(s,0),b=angle(s,1)
      let focus:Slot=a<=b?0:1
      if(intro)focus=start===from?0:1
      else if(Math.abs(a-b)<.23&&lastShot)focus=lastShot.focus
      const span=intro?HZ*2.6:skyDist(...s.p)>2400?HZ*5:HZ*3.8
      let cut=Math.round(start+span)
      if(lastShot?.mode===15&&stop-start>=hold){
        // A crossing can fall immediately behind a missile shot. Keep a
        // single sideline through the pass instead of orbiting the merge.
        const check=Math.min(start+55,stop-1)
        let min=start
        for(let i=start+1;i<=check;i++)if(skyDist(...frames[i].p)<skyDist(...frames[min].p))min=i
        if(min>start&&min<check&&skyDist(...frames[min].p)<190){
          const until=stop-start<2*hold?stop:start+hold
          add({start,stop:until,mode:9,focus:lastShot.focus,label:'交汇',cross:min})
          start=until;continue
        }
      }
      if(cut+hold>stop)cut=stop
      if(next&&cut===stop&&stop-start<3*HZ)focus=next.mode===15?next.focus:focus
      const mode=intro?(focus?1:7):Math.min(a,b)<.16&&skyDist(...s.p)<1350?0:
        lastShot?.mode===9&&lastShot.focus===focus?7:9
      add({start,stop:cut,focus,mode,label:intro?'出场':mode===0?'追击':mode===9?'同框':'伴飞'})
      start=cut
    }
  }
  let cursor=from
  for(const shot of selected){fill(cursor,shot.start,shot);add(shot);cursor=shot.stop}
  fill(cursor,end+1)
  return {shots,cues,slow,closest,deficit,turn}
}

export function shotAt(plan:Rundown,tick:number){
  let lo=0,hi=plan.shots.length
  while(lo+1<hi){
    const mid=(lo+hi)>>1
    if(plan.shots[mid].start<=tick)lo=mid
    else hi=mid
  }
  return plan.shots[lo]
}
export function paceAt(plan:Rundown,tick:number){
  let rate=1
  for(const s of plan.slow)if(s.start<=tick&&s.stop>tick)rate=Math.min(rate,s.rate)
  return rate
}
export function cueAt(plan:Rundown,tick:number){
  let pick:Caption|undefined
  for(let k=plan.cues.length-1;k>=0;k--){
    const c=plan.cues[k]
    if(c.tick<tick-105)break
    if(c.tick<=tick&&(!pick||c.rank-pick.rank>(pick.tick-c.tick)*.074))pick=c
  }
  return pick
}

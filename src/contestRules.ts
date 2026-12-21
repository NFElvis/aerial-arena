import type {Match,Slot} from './core.ts'

// One clock for the flight engine, the scoreboard and the headless referee.
// Ordinary play and old films have no court and keep their 150-second limit.
export const HZ=60,BRAIN=6,LIMIT=150*HZ
export const EXTRA=30*HZ,WINDOW=30*HZ,CLOSE=10
export const edition='0.35.5'
export const rulesId='arena-1v1-r7'
export const budget=Object.freeze({loadLimit:8,tickLimit:10,matchLimit:10800,watchdogMs:1000})
export type Pair<T>=[T,T]
export const sides=[0,1] as const
export type Verdict='flying'|'elimination'|'lead'|'stalemate'|'untouched'|'extra'|'forfeit'|'doubleFault'
export type Court=Readonly<{
  end:number
  last:Readonly<Pair<number>>
  verdict:Verdict
}>
export const newCourt=():Court=>({end:LIMIT,last:[0,0],verdict:'flying'})
export const inWindow=(last:number)=>last>LIMIT-WINDOW&&last<=LIMIT
export const lateHit=(court:Court)=>court.last.some(inWindow)
export const nearScore=(s:Match)=>Math.abs(s.p[0].life-s.p[1].life)<=CLOSE
export function clockView(s:Match,id:Slot){
  const {last,end}=s.court!
  return {phase:end>LIMIT?'extra' as const:'regular' as const,
    remaining:(end-s.tick)/HZ,close:nearScore(s),mine:inWindow(last[id]),theirs:inWindow(last[1-id])}
}
export function verdictPoints(s:Match):Pair<number>{
  if(!s.court||s.winner===null)throw Error('比赛尚未判定')
  const verdict=s.court.verdict
  if(s.winner===2)return verdict==='untouched'||verdict==='doubleFault'?[0,0]:[1,1]
  // The decisive event takes precedence even on the final simulation step.
  const win=verdict==='elimination'||verdict==='forfeit'?3:2
  return s.winner===0?[win,0]:[0,win]
}
export function forfeit(s:Match,blue:boolean,red:boolean){
  if(!s.court||s.winner!==null||(!blue&&!red))throw Error('无效的判罚时刻')
  s.winner=blue&&red?2:blue?1:0
  s.reason=blue&&red?'双方程序违规，各记零分':(blue?'蓝':'红')+'方程序违规判负'
  s.court={...s.court,verdict:blue&&red?'doubleFault':'forfeit'}
}
// Called once, AFTER collisions, ground contact and actual weapon loss.
// A strike with this tick is already capped to remaining life. Plane contact,
// ammunition expenditure and a stale burst do not buy extra time.
export function judgeStep(s:Match){
  let c=s.court!
  if(s.tick<=LIMIT){
    const blue=s.strikes?.[0],red=s.strikes?.[1]
    const a=blue?.tick===s.tick&&blue.loss>0,b=red?.tick===s.tick&&red.loss>0
    if(a||b)s.court=c={...c,last:[a?s.tick:c.last[0],b?s.tick:c.last[1]]}
  }
  if(s.winner!==null){
    s.court={...c,verdict:'elimination'}
    return
  }
  if(s.tick<c.end)return
  const [a,b]=s.p
  const lead=a.life===b.life?2:a.life>b.life?0:1
  const finish=(verdict:Verdict,reason:string,winner:Match['winner']=lead)=>{
    s.court={...c,verdict}
    s.winner=winner;s.reason=reason
  }
  if(c.end>LIMIT)return finish('extra','加时结束，按剩余机况判定')
  if(!nearScore(s))return finish('lead','到时机况差超过 '+CLOSE+' 点')
  if(lateHit(c)){
    s.court={...c,end:LIMIT+EXTRA}
    return
  }
  if(a.life===100&&b.life===100)return finish('untouched','全程双方无损，各得 0 分',2)
  finish('stalemate','最后 30 秒无人命中，各得 1 分',2)
}

export function courtCaption(s:Match){
  const c=s.court
  if(!c)return ''
  if(s.winner!==null)return s.reason
  if(c.end>LIMIT)return '加时 · 到时比较机况'
  if(s.tick<LIMIT-WINDOW)return ''
  if(!nearScore(s))return '机况差超过 '+CLOSE+' 点'
  if(lateHit(c))return '已有命中 · 按当前机况将加时'
  return s.p.every(p=>p.life===100)?'双方无损 · 暂各 0 分':'暂为平局 · 各 1 分'
}

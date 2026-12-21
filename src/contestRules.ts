import type {Match,Slot} from './core.ts'

// One clock for the flight engine, the scoreboard and the headless referee.
// Ordinary play and old films have no court and keep their 150-second limit.
export const HZ=60,BRAIN=6,LIMIT=150*HZ
export const EXTRA=30*HZ,WINDOW=30*HZ,CLOSE=10
export const edition='0.35.4'
export const rulesId='arena-1v1-r6'
export const budget=Object.freeze({loadLimit:8,tickLimit:10,matchLimit:10800,watchdogMs:1000})
export type Pair<T>=[T,T]
export const sides=[0,1] as const
export type Verdict='flying'|'elimination'|'lead'|'oneSide'|'stalemate'|'untouched'|'extra'|'forfeit'|'doubleFault'
export type Court=Readonly<{
  end:number
  last:Readonly<Pair<number>>
  verdict:Verdict
}>
export const newCourt=():Court=>({end:LIMIT,last:[0,0],verdict:'flying'})
export const inWindow=(last:number)=>last>LIMIT-WINDOW&&last<=LIMIT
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
  const [blue,red]=c.last.map(inWindow)
  if(blue&&red){
    s.court={...c,end:LIMIT+EXTRA}
    return
  }
  if(blue||red){
    // A lone hit must never convert an otherwise quiet draw to a defeat.
    const attacker=blue?0:1
    return lead===attacker?finish('oneSide','末段唯一命中方机况领先'):
      finish('oneSide',lead===2?'末段单方命中，机况持平':'末段单方追近，机况差在 10 点内',2)
  }
  if(a.life===100&&b.life===100)return finish('untouched','全程双方无损，各记零分',2)
  finish('stalemate','机况接近，末段双方无有效命中',2)
}

export function courtCaption(s:Match){
  const c=s.court
  if(!c)return ''
  if(s.winner!==null)return s.reason
  if(c.end>LIMIT)return '加时 · 到时比较机况'
  if(s.tick<LIMIT-WINDOW)return ''
  if(!nearScore(s))return '机况差超过 '+CLOSE+' 点'
  const [a,b]=c.last.map(inWindow)
  if(a&&b)return '双方命中 · 近分可加时'
  if(a||b){
    const ahead=a?s.p[0].life>s.p[1].life:s.p[1].life>s.p[0].life
    return (a?'蓝':'红')+'方命中 · '+(ahead?'暂时领先':'暂为平局')
  }
  return '近分 · 末段双方未命中'
}

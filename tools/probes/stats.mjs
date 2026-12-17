import {HZ} from '../../src/core.ts'
import {probes,tiers} from './matches.mjs'

// One observation for each pilot facing one of the three common opponents.
// In a built-in duel both seats qualify. Never add the return leg again.
export function observations(rows,rivals=tiers){
  const result=[]
  for(const game of rows){
    for(const seat of [0,1]){
      const [id,rival]=seat?[game.red,game.blue]:[game.blue,game.red]
      if(!rivals.includes(rival))continue
      const {map,seed,round,winner,reason,tick,last,contact,planes}=game
      const p=planes[seat],other=planes[1-seat]
      const win=winner===seat,timeout=reason==='时间结束',quiet=tick-last>=30*HZ
      result.push({id,rival,seat,round,map,seed,win,draw:winner===2,timeout,quiet,
        late:timeout&&win,stale:timeout&&win&&quiet,passive:timeout&&win&&!other.taken,
        crash:p.crash,otherCrash:other.crash,contact,collision:reason==='空中相撞',
        seconds:tick/HZ,taken:p.taken,dealt:other.taken,features:p.features})
    }
  }
  return result
}

export const sum=(rows,key)=>rows.reduce((s,r)=>s+Number(r[key]),0)
export const pct=x=>(100*x).toFixed(1)

// Invert two one-sided Chernoff bounds for independent [0,1] variables.
// A variable is the MEAN of a pair (can be 0, .5 or 1). No assumption of
// independence within the pair. Still gives a nonzero upper bound at 0 wins.
export function interval(p,n){
  function side(end){
    let mid=p
    for(let i=0;i<56;i++){
      const q=(mid+end)/2
      if(q===mid||q===end)break
      const kl=(p===0?0:p*Math.log(p/q))+(p===1?0:(1-p)*Math.log((1-p)/(1-q)))
      if(n*kl<=Math.log(40))mid=q
      else end=q
    }
    return end
  }
  return [side(0),side(1)]
}

export function summary(group){
  const n=group.length,pairs=Map.groupBy(group,r=>r.seed)
  for(const pair of pairs.values()){
    if(pair.length!==2||pair[0].seat===pair[1].seat)throw Error('换边不完整 '+pair[0].seed)
  }
  const win=sum(group,'win'),draw=sum(group,'draw'),rate=win/n
  const counts={}
  for(const k of ['timeout','late','quiet','stale','passive','crash','otherCrash','contact','collision']){
    counts[k]=sum(group,k)
  }
  return {n,win,draw,loss:n-win-draw,rate,ci:interval(rate,pairs.size),...counts,
    seconds:sum(group,'seconds')/n,taken:sum(group,'taken')/n,dealt:sum(group,'dealt')/n}
}

export function table(samples,ids,rivals=tiers){
  return ids.flatMap(id=>rivals.map(rival=>({
    id,rival,...summary(samples.filter(r=>r.id===id&&r.rival===rival))
  })))
}

// Alerts invite review. A single slow win is sufficient to keep an example,
// whereas slow draws require a sizeable frequency to flag pacing separately.
export function alerts(rows){
  const base=rows.find(r=>r.id==='hunter'&&r.rival==='hunter').rate
  const flags=[]
  for(const r of rows){
    if(!probes.includes(r.id))continue
    const risks=[]
    if(r.rival==='hunter'&&r.rate>=base-.10)risks.push('胜率接近或超过游隼自战')
    if(r.stale)risks.push('末30秒无进展的到时胜 '+r.stale)
    if(r.passive)risks.push('零直接伤害的到时胜 '+r.passive)
    if(r.quiet/r.n>=.25)risks.push('节奏：末段无进展 ≥25%')
    if(risks.length)flags.push(r.id+' / '+r.rival+'　'+risks.join('，'))
  }
  return {base,flags}
}

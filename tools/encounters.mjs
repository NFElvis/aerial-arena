// Re-run a fixed set of games without a renderer. The bank metric describes
// time spent in close, relatively level turns, not whether a play was good.
import {angle,bot,create,step,sense,BRAIN,HZ,skyDist,MAX_ROCKETS,LIMIT} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'

export const reviewStarts=[0,5,10,200,205,500,505,900,905]
export function round(map,jet,red,seed,swap,observe){
  const game=create(false,seed,{map,physics:'realistic',blue:{jet},red:{jet:red}})
  const [a,b]=game.p
  const heading=p=>Math.atan2(p.vx,-p.vz)
  const start=LIMIT-60*HZ
  let courseA=0,courseB=0,turnA=0,turnB=0
  let actions,near=0,skip=0,longest=0,last=0,leader=0,lateSwing=false
  while(game.winner===null){
    if(game.tick%BRAIN===0){
      actions=[bot(sense(game,0),swap?'ace':'hunter'),bot(sense(game,1),swap?'hunter':'ace')]
      if(game.tick>15*HZ&&skyDist(a,b)<1900&&game.p.every(p=>Math.abs(p.bank)>.82&&Math.abs(p.vy)<65)){
        near++
        skip=0
        longest=Math.max(longest,near)
      }else if(++skip>=HZ/BRAIN)near=0
    }
    observe?.(game,actions)
    const before=a.life+b.life
    step(game,actions)
    // Net horizontal turn deliberately cancels reversals. Count it only
    // in the last minute of a full match with no change of condition.
    if(game.tick>=start){
      const ha=heading(a),hb=heading(b)
      if(game.tick>start){turnA+=angle(ha-courseA);turnB+=angle(hb-courseB)}
      courseA=ha;courseB=hb
    }
    if(before!==a.life+b.life){
      last=game.tick
      const lead=Math.sign(a.life-b.life)
      if(lead&&leader&&lead!==leader&&last>120*HZ)lateSwing=true
      if(lead)leader=lead
    }
  }
  const sameTurn60=game.tick===LIMIT&&last<=start&&turnA*turnB>0&&Math.min(Math.abs(turnA),Math.abs(turnB))>=2*Math.PI
  return {map,seed,swap,winner:game.winner,ticks:game.tick,pass:longest*BRAIN/HZ,sameTurn60,
    quiet:(game.tick-last)/HZ,lateSwing,life:[a.life,b.life],
    crash:a.crashed||b.crashed,untouched:a.life===100&&b.life===100,
    used:2*MAX_ROCKETS-a.rockets-b.rockets,hits:a.rocketHits+b.rocketHits}
}

function stats(label,rows){
  const sum=fn=>rows.reduce((n,r)=>n+Number(fn(r)),0)
  const worst=rows.reduce((w,r)=>r.pass>w.pass?r:w)
  return {label,n:rows.length,seconds:+(sum(r=>r.ticks)/HZ/rows.length).toFixed(2),
    timeouts:sum(r=>r.ticks===LIMIT),turns8s:sum(r=>r.pass>=8),
    quiet60:sum(r=>r.ticks===LIMIT&&r.quiet>=60),sameTurn60:sum(r=>r.sameTurn60),lateSwing:sum(r=>r.lateSwing),
    flawless:sum(r=>r.life.includes(100)&&r.life.includes(0)),under30:sum(r=>r.ticks<30*HZ),
    hits:sum(r=>r.hits),used:sum(r=>r.used),crash:sum(r=>r.crash),untouched:sum(r=>r.untouched),
    blue:sum(r=>r.winner===0),red:sum(r=>r.winner===1),worst:[worst.map,worst.seed,worst.swap,worst.pass].join('/')}
}
if(import.meta.main){
  const total=[],sheets=[],holdout=process.argv.includes('--holdout'),review=process.argv.includes('--review')
  const pairs=review||process.argv.includes('--standard')?[['falcon','falcon']]:
    process.argv.includes('--swap')?[['falcon','volt']]:[['falcon','falcon'],['volt','falcon']]
  for(const [jet,red] of pairs)for(const first of review?reviewStarts:holdout?[10]:[0,5]){
    const rows=[]
    for(const map of arenaIds)for(let seed=first;seed<first+5;seed++)for(const swap of [0,1]){
      rows.push(round(map,jet,red,seed,swap))
    }
    sheets.push(stats(jet+'/'+red+' '+first+'–'+(first+4),rows))
    total.push(...rows)
  }
  if(process.argv.includes('--json'))console.log(JSON.stringify(total))
  else console.table([...sheets,stats('all',total)])
}

// Re-run a fixed set of games without a renderer. The bank metric describes
// time spent in close, relatively level turns, not whether a play was good.
import {bot,create,step,sense,BRAIN,HZ,skyDist,MAX_ROCKETS,LIMIT} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'

function round(map,jet,red,seed,swap){
  const game=create(false,seed,{map,physics:'realistic',blue:{jet},red:{jet:red}})
  const [a,b]=game.p
  let actions,near=0,skip=0,longest=0
  while(game.winner===null){
    if(game.tick%BRAIN===0){
      actions=[bot(sense(game,0),swap?'ace':'hunter'),bot(sense(game,1),swap?'hunter':'ace')]
      if(game.tick>15*HZ&&skyDist(a,b)<1900&&game.p.every(p=>Math.abs(p.bank)>.82&&Math.abs(p.vy)<65)){
        near++
        skip=0
        longest=Math.max(longest,near)
      }else if(++skip>=HZ/BRAIN)near=0
    }
    step(game,actions)
  }
  return {map,seed,swap,winner:game.winner,ticks:game.tick,pass:longest*BRAIN/HZ,
    crash:a.crashed||b.crashed,untouched:a.life===100&&b.life===100,
    used:2*MAX_ROCKETS-a.rockets-b.rockets,hits:a.rocketHits+b.rocketHits}
}

const total=[]
function stats(label,rows){
  const sum=fn=>rows.reduce((n,r)=>n+Number(fn(r)),0)
  const worst=rows.reduce((w,r)=>r.pass>w.pass?r:w)
  return {label,n:rows.length,seconds:+(sum(r=>r.ticks)/HZ/rows.length).toFixed(2),
    timeouts:sum(r=>r.ticks===LIMIT),turns8s:sum(r=>r.pass>=8),
    hits:sum(r=>r.hits),used:sum(r=>r.used),crash:sum(r=>r.crash),untouched:sum(r=>r.untouched),
    blue:sum(r=>r.winner===0),red:sum(r=>r.winner===1),worst:[worst.map,worst.seed,worst.swap,worst.pass].join('/')}
}
const sheets=[],holdout=process.argv.includes('--holdout')
const pairs=process.argv.includes('--standard')?[['falcon','falcon']]:
  process.argv.includes('--swap')?[['falcon','volt']]:[['falcon','falcon'],['volt','falcon']]
for(const [jet,red] of pairs)for(const first of holdout?[10]:[0,5]){
  const rows=[]
  for(const map of arenaIds)for(let seed=first;seed<first+5;seed++)for(const swap of [0,1]){
    rows.push(round(map,jet,red,seed,swap))
  }
  sheets.push(stats(jet+'/'+red+' '+first+'–'+(first+4),rows))
  total.push(...rows)
}
console.table([...sheets,stats('all',total)])

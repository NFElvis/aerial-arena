// Deterministic gameplay sample. Built-in pilots only, no claim of human aim.
// node tools/stores-review.mjs [seeds] [--clips]
import assert from 'node:assert/strict'
import {BRAIN,HZ,bot,create,sense,step} from '../src/core.ts'
import {arenaIds,matchSetup} from '../src/catalog.ts'
import {totalStores,recipes,primaryIds} from '../src/payload.ts'
const n=Number(process.argv[2]??1)
assert.ok(Number.isInteger(n)&&n>=1&&n<=50)
const clips=process.argv.includes('--clips')
const holdout=process.argv.includes('--holdout')
const level=holdout?'ace':'hunter'
const cases=process.argv.includes('--long')?[recipes[5]]:holdout?[recipes[2],recipes[3],recipes[5]]:recipes
const data=[]
for(let j=0;j<n;j++)for(const [k,map] of arenaIds.entries())for(const choice of cases){
  const seed=(holdout?1537:310)+j*121+k*9
  const gun=primaryIds[(j+k)%primaryIds.length]
  for(const seat of [0,1]){
    const params=new URLSearchParams({map,jet:'falcon',gun,pack:choice.pack,missile:choice.first,
      red_gun:gun,red_pack:recipes[0].pack,red_missile:'standard'})
    const config=matchSetup(params)
    if(seat)[config.blue,config.red]=[config.red,config.blue]
    const s=create(false,seed,config)
    const a=s.p[seat],b=s.p[1-seat]
    const row={name:choice.name,seat,seed,map,gun,spent:0,hit:0,spentAt:null,left:null,timeout:false,collision:false,valid:0}
    let action
    while(s.winner===null){
      if(!(s.tick%BRAIN))action=[0,1].map(i=>bot(sense(s,i),level))
      const before=a.rockets
      step(s,action)
      for(const p of s.p)assert.equal(p.rockets,totalStores(p.stock))
      if(a.rockets<before)row.spent++
      if(a.resultTick===s.tick){
        row.valid++
        if(a.resultHits)row.hit++
        if(clips&&!seat)console.log(JSON.stringify({key:choice.name,card:a.resultCard,mask:a.salvoHits,at:a.departure,end:s.tick,outcome:a.resultHits?a.feedback:'miss',open:'?watch=duel&blue='+level+'&red='+level+'&seed='+seed+'&'+params+'&view=trail&frame='+a.departure}))
      }
      if(!a.rockets&&!a.salvo&&!a.flight&&row.spentAt===null){
        row.spentAt=s.tick
        row.left=b.life
      }
      if(s.collision)row.collision=true
    }
    row.timeout=s.reason==='时间结束'
    row.win=s.winner===seat
    row.draw=s.winner===2
    row.duration=s.tick/HZ
    row.end=b.life
    data.push(row)
  }
}
console.log(JSON.stringify(Object.entries(Object.groupBy(data,r=>r.name)).map(([recipe,g])=>({
  recipe,games:g.length,won:g.filter(r=>r.win).length,draw:g.filter(r=>r.draw).length,timed:g.filter(r=>r.timeout).length,
  spentAll:g.filter(r=>r.spentAt!==null).length,stillFlying:g.filter(r=>r.left>0).length,
  laterDown:g.filter(r=>r.left>0&&!r.end).length,groups:g.reduce((v,r)=>v+r.valid,0),
  hits:g.reduce((v,r)=>v+r.hit,0),meanSeconds:Math.round(g.reduce((v,r)=>v+r.duration,0)/g.length)
}))))

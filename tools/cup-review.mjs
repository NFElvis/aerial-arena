// Round robin for the actual in-game pilots. The same entry changes seats,
// never airframes or operator, within a pair. No test-only aim correction.
import {parseArgs} from 'node:util'
import {Worker,parentPort,isMainThread,workerData} from 'node:worker_threads'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {engine,play} from './armament-review.mjs'

export const entries=[
  ['均衡','classic','MMMMSSLB','standard'],
  ['抢角','stream','MMSSSSNF','swift'],
  ['双拍','heavy','DDDDMSNB','twin'],
  ['重击','heavy','RRMSLLNB','comet'],
  ['远巡','classic','MMSSLLBB','horizon'],
  ['翼炮','stream','PPMMSSSS','standard'],
  ['擦击','laser','MMSSNNFB','nova'],
  ['长航','laser','MMSLFFBB','standard']
]
// Balanced assignment, NOT a claim these eight kits exhaust the legal pool.
// Across a complete block each kit flies every jet against each other kit
// once on every map per seat. Same-plane tiers isolate the pilot difference.
export function schedule(g,{suite='league',level='hunter',holdout=false}={}){
  const tasks=[],jets=g.jetIds
  const side=(i,j,pilot=level)=>{
    const [name,gun,pack,missile]=entries[i]
    assert.equal(g.parsePack(pack),pack)
    assert.ok(g.activeCount(pack,missile))
    return {name,pilot,kit:{gun,pack,missile,jet:jets[j%jets.length]}}
  }
  function pair(map,seed,a,b){
    for(const [left,right] of [[a,b],[b,a]])
      tasks.push({id:tasks.length,seed,map,mode:'stock',pilots:[left.pilot,right.pilot],
        names:[left.name,right.name],blue:left.kit,red:right.kit})
  }
  for(const [m,map] of g.arenaIds.entries())for(let j=0;j<jets.length;j++){
    const seed=(holdout?1650:103)+m*jets.length+j
    for(let a=0;a<entries.length;a++){
      if(suite==='league'){
        for(let b=a+1;b<entries.length;b++){
          const offset=1+(3*a+b+m+(holdout?2:0))%(jets.length-1)
          pair(map,seed,side(a,j),side(b,j+offset))
        }
      }else if(suite==='tiers'){
        pair(map,seed,side(a,j,'hunter'),side(a,j,'ace'))
        pair(map,seed,side(a,j,'rookie'),side(a,j,'hunter'))
      }else throw Error('suite 应为 league 或 tiers')
    }
  }
  return tasks
}

export function review(rows){
  const count=k=>rows.filter(t=>t[k]).length
  const tally={},guns=new Set(['classic','laser','stream','heavy','pod'])
  for(const r of rows)for(const i of [0,1]){
    const [kit,other]=i?[r.red,r.blue]:[r.blue,r.red]
    const role=r.pilots[i],foe=r.pilots[1-i],player=r.players[i]
    const groups=role===foe?['整备/'+r.names[i],'机型/'+kit.jet]:
      ['驾驶/'+role+'-'+foe,'同机/'+role+'-'+foe+'/'+kit.jet]
    for(const key of groups){
      const t=tally[key]??={n:0,wins:0,draws:0,open:0,finish:0,gun:0,stores:0,early:0,limit:0}
      t.n++
      if(r.win===i)t.wins++
      if(r.win===2)t.draws++
      if(r.limit)t.limit++
      if(r.end<1200)t.early++
      if(player.first&&player.first.tick<(r.players[1-i].first?.tick??Infinity))t.open++
      if(r.win===i&&guns.has(player.finish))t.finish++
      for(const [name,w] of Object.entries(player.weapons)){
        if(guns.has(name))t.gun+=w.points
        else if(name!=='joint')t.stores+=w.points
      }
    }
  }
  const lengths=rows.map(t=>t.end).sort((a,b)=>a-b)
  const median=(lengths[(rows.length-1)>>1]+lengths[rows.length>>1])/120
  return {matches:rows.length,limit:count('limit'),noHits:count('full'),quiet:count('quiet'),contact:count('contact'),
    collision:rows.filter(t=>t.reason==='空中相撞').length,short:rows.filter(t=>t.end<1200).length,median,tally}
}
export function link(r){
  const q=new URLSearchParams({watch:'duel',blue:r.pilots[0],red:r.pilots[1],map:r.map,seed:String(r.seed),...r.blue})
  for(const [name,v] of Object.entries(r.red))q.set('red_'+name,v)
  return 'http://127.0.0.1:4179/?'+q
}
async function main(){
  const {values:o}=parseArgs({options:{
    suite:{type:'string',default:'league'},level:{type:'string',default:'hunter'},
    jobs:{type:'string',default:'4'},root:{type:'string',default:'.'},out:{type:'string'},holdout:{type:'boolean'}
  }})
  const root=resolve(o.root),jobs=Number(o.jobs)
  assert.ok(Number.isInteger(jobs)&&jobs>0&&jobs<=16)
  assert.ok(['rookie','hunter','ace'].includes(o.level))
  const [g,pkg]=await Promise.all([engine(root),readFile(resolve(root,'package.json'),'utf8')])
  const tasks=schedule(g,o)
  const chunks=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((ok,bad)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{cup:tasks.filter(t=>t.id%jobs===i),root}})
    let rows
    w.once('message',v=>rows=v)
    w.once('error',bad)
    w.once('exit',code=>code||!rows?bad(Error('评测中断 '+i)):ok(rows))
  })))
  const rows=chunks.flat().sort((a,b)=>a.id-b.id)
  assert.equal(rows.length,tasks.length)
  assert.ok(rows.every((r,i)=>r.id===i))
  const stats=review(rows)
  const meta={version:JSON.parse(pkg).version,suite:o.suite,level:o.level,holdout:!!o.holdout}
  if(o.out)await writeFile(o.out,JSON.stringify({...meta,stats,rows})+'\n')
  console.log(JSON.stringify({...meta,stats}))
}
if(!isMainThread&&workerData?.cup){
  const g=await engine(workerData.root)
  parentPort.postMessage(workerData.cup.map(t=>play(g,t,t.pilots[0])))
}else if(import.meta.main)await main()

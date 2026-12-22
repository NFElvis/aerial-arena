// Compare two actual file-cup builds. Never read a real event, copy a
// participant workspace, start a station clock or run an external model.
import assert from 'node:assert/strict'
import {cpus,availableParallelism} from 'node:os'
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {sha} from '../invite/draw.mjs'
import {privateFile,publicFile} from '../invite/io.mjs'
import {policy,commitment,totals,phases} from '../duet/cup-policy.mjs'
import {hostPlan} from '../duet/concurrency.mjs'
import {eventsOf,runCupStage} from '../duet/cup-round.mjs'
import {artifacts} from '../duet/pack.mjs'
import {watchCup} from '../duet/cup-view.mjs'
import {builtinPilot} from '../builtin-pilot.mjs'
import {base,root,referenceTree,reference,leaguePilots} from './reference.mjs'

const args=process.argv.slice(2)
if(args.some(s=>!['--full','--current','--original'].includes(s))||args.includes('--current')&&args.includes('--original'))
  throw Error('用法　node tools/bench/league.mjs [--full] [--current | --original]')
const full=args.includes('--full'),n=full?16:2
const config=policy(n),seats=config.seats
const scripts=full?Object.values(leaguePilots(n)).flat():['gull','bell'].map(builtinPilot)
const keys={first:'42'.repeat(32),final:'43'.repeat(32),compare:'44'.repeat(32)}
const commitments=Object.fromEntries(phases.map(p=>[p,commitment(config,p,keys[p])]))
const counts=totals(n)

// Validate each original envelope before dropping only build metadata for
// cross-build comparison. Include every action, checkpoint and interrupt.
function digest(dir,index){
  const {phase,judge,kitHash,...body}=index
  function record(bytes){
    const {sha256,record}=JSON.parse(bytes)
    assert.equal(sha(JSON.stringify(record)),sha256)
    assert.equal(record.engine.toolHash,judge.toolHash)
    assert.equal(record.engine.commit,judge.commit)
    delete record.engine.toolHash
    delete record.engine.commit
    return sha(JSON.stringify(record))
  }
  const rows=index.rows.map(row=>{
    const log=privateFile(dir,phase,'results',row.no+'.json')
    const bytes=readFileSync(publicFile(dir,phase,row.path)),raw=readFileSync(log+'.gz')
    const journal=JSON.parse(readFileSync(log))
    assert.equal(sha(bytes),row.sha256)
    assert.equal(journal.digest,row.sha256)
    assert.equal(sha(raw),journal.raw)
    return {...row,sha256:record(bytes),raw:record(gunzipSync(raw))}
  })
  const table=phase==='final'?['standings.csv']:phase==='compare'?['changes.csv']:[]
  const files=['events.csv','overview.csv',...table].map(name=>sha(readFileSync(publicFile(dir,phase,name))))
  return sha(JSON.stringify([{...body,phase,rows},files]))
}

function check(dir,{phase,rows,scores,overall}){
  assert.equal(rows.length,counts[phase])
  assert.ok(rows.every((g,i)=>g.no===i+1&&!g.faults.length))
  if(phase==='compare'){
    for(const id of seats){
      const line=scores.changes[id]
      assert.equal(Object.keys(line.byEnemy).length,n-1)
      assert.equal(line.first.games+line.final.games,counts.personal/2)
    }
    return
  }
  if(full)for(const {board}of [scores,...Object.values(scores.maps),...(overall?[overall]:[])]){
    const values=new Map(board.map(({id,...line})=>[id,line]))
    assert.equal(values.size,n)
    for(let i=0;i<8;i++)assert.deepEqual(values.get(seats[i]),values.get(seats[i+8]))
  }
  for(const line of scores.pilots){
    assert.equal(line.games,counts.personal)
    assert.equal(Object.keys(line.byEnemy).length,n-1)
    assert.equal(line.wins+line.losses+line.draws,counts.personal)
  }
  if(phase==='final'){
    assert.deepEqual(overall.weights,{first:30,final:70})
    for(const r of overall.board)assert.equal(r.weighted,30*r.first+70*r.final)
    return
  }
  for(const id of seats){
    const games=rows.filter(r=>r.blue===id||r.red===id)
    const allowed=new Set(games.map(g=>g.no)),finished=new Set()
    assert.equal(allowed.size,counts.personal)
    for(const line of eventsOf(dir,phase,games).split('\r\n').slice(1,-1)){
      const [,no,kind]=/^"(\d+)","[^"]*","[^"]*","([^"]*)",/.exec(line)
      assert.ok(allowed.has(Number(no)))
      if(kind==='end')finished.add(Number(no))
    }
    assert.equal(finished.size,counts.personal)
  }
}

async function view(open,dir,state,index){
  const app=await open(dir,state)
  try{
    const get=async part=>{
      const response=await fetch(app.origin+'/'+index.phase+'/'+part)
      assert.equal(response.status,200)
      return response.text()
    }
    const board=await get('index?view=board')
    const data=JSON.parse(board)
    assert.equal(data.rows.length,index.rows.length)
    assert.deepEqual(data.overall,index.overall)
    assert.deepEqual(data.scores.changes,index.scores.changes)
    const path='timeline/'+index.rows.length,expected=await get(path),ms=[]
    for(let j=0;j<5;j++){
      const t=performance.now()
      assert.equal(await get(path),expected)
      ms.push(performance.now()-t)
    }
    console.log(index.phase,Buffer.byteLength(board)+' board bytes, last timeline median',
      ms.sort((a,b)=>a-b)[2].toFixed(2)+' ms')
    return sha(expected)
  }finally{await app.close()}
}

async function run(dir,name,build,stage,open,plan){
  const pack=await build(n)
  const state={name:'benchmark',config,session:'42'.repeat(8),keys,commitments,judge:pack.judge,
    kitHash:pack.kitHash,...plan,reports:{}}
  mkdirSync(privateFile(dir),{recursive:true})
  writeFileSync(privateFile(dir,'pilot-worker.cjs'),pack.portable['Judge/pilot-worker.cjs'])
  // Rotate programs for the second round. Twin seats stay paired, but the
  // comparison table now has genuine changes in both directions.
  const copy=(id,p)=>scripts[(seats.indexOf(id)+Number(p==='final'))%n]
  const meet={state,dir,ready:()=>seats,copy,log:()=>{}}
  const result=[]
  console.log(name,plan,pack.judge.toolHash)
  for(const phase of phases){
    let indexHash
    for(const verify of [false,true]){
      let peak=0
      const sample=setInterval(()=>{peak=Math.max(peak,process.memoryUsage.rss())},50)
      const start=performance.now()
      const progress=({done,total})=>{
        if(full&&done%960===0)console.log(name,phase,verify?'verify':'run',done+'/'+total,
          ((performance.now()-start)/1000).toFixed(2)+' s')
      }
      const index=await stage(meet,phase,{jobs:verify?plan.verifyJobs:plan.jobs,verify,progress})
        .finally(()=>clearInterval(sample))
      const s=(performance.now()-start)/1000
      const ticks=index.rows.reduce((n,g)=>n+g.tick,0)
      console.log(name,phase,verify?'verify':'run',index.rows.length+' games',ticks+' ticks',
        s.toFixed(3)+' s',(index.rows.length/s).toFixed(2)+' games/s',Math.ceil(peak/1048576)+' MiB sampled peak RSS')
      indexHash??=state.reports[phase].indexHash
      assert.equal(sha(JSON.stringify(index)),indexHash)
      if(verify){
        check(dir,index)
        const hash=digest(dir,index),timeline=await view(open,dir,state,index)
        result.push({phase,hash,timeline})
        console.log(name,phase,'normalised',hash,'timeline',timeline)
      }
    }
    // The next stage needs the checked first-half index, never its films.
    for(const path of [privateFile(dir,phase),publicFile(dir,phase,'replays'),publicFile(dir,phase,'events')])
      rmSync(path,{recursive:true,maxRetries:3})
  }
  return result
}

const cache=join(root,'.cache')
mkdirSync(cache,{recursive:true})
const temp=mkdtempSync(join(cache,'file-cup-'))
try{
  console.log(base,process.version,process.platform,cpus()[0].model,availableParallelism(),'logical CPUs',n,'seats')
  let expected
  if(!args.includes('--current')){
    const tree=referenceTree(temp)
    expected=await run(join(temp,'baseline'),'baseline',(await reference(tree,'pack.mjs')).artifacts,
      (await reference(tree,'cup-round.mjs')).runCupStage,(await reference(tree,'cup-view.mjs')).watchCup,
      {jobs:4,verifyJobs:4})
  }
  if(!args.includes('--original')){
    const result=await run(join(temp,'current'),'current',artifacts,runCupStage,watchCup,hostPlan(n))
    if(expected){
      assert.deepEqual(result,expected)
      console.log('identical replays, statistics, events, rankings and sampled timelines')
    }
  }
}finally{rmSync(temp,{recursive:true,force:true,maxRetries:3})}

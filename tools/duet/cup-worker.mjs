import {parentPort,workerData} from 'node:worker_threads'
import {readFileSync,existsSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {sha} from '../invite/draw.mjs'
import {alias,gameReport,recordGame,publicTape,validateFrames} from '../invite/review.mjs'
import {fileName} from '../invite/verify.mjs'
import {decodeSortie,encodeSortie} from '../../src/sortie.ts'
import {register} from '../../src/contest.ts'
import {persist} from './persist.mjs'
import {loadRunner} from './open/host.mjs'
import {mode} from './cup-policy.mjs'
import {recoverHostAbort} from './concurrency.mjs'

const {judge,session,source,out,sub,verify}=workerData
assert.equal(workerData.mode,mode)
const {runContest}=loadRunner(workerData.dir,judge)
const entries=new Map()
async function entry(id){
  if(!entries.has(id))entries.set(id,await register(source[id]))
  return entries.get(id)
}
const beat=()=>parentPort.postMessage({beat:true})
async function run(g){
  const ids=[g.blue,g.red],pair=await Promise.all(ids.map(entry))
  const path=fileName(g.no),tape=join(out,path),log=join(sub,g.no+'.json')
  const input=sha(JSON.stringify([session,judge,g,pair.map(p=>p.card.sha256)]))
  let record,digest,report
  if(verify||existsSync(log)){
    const saved=JSON.parse(readFileSync(log,'utf8'))
    assert.equal(saved.input,input,'开局或交卷变化')
    const bytes=readFileSync(tape),raw=readFileSync(log+'.gz')
    assert.equal(sha(bytes),saved.digest,'匿名录像校验失败')
    assert.equal(sha(raw),saved.raw,'主办录像校验失败')
    record=await decodeSortie(bytes.toString('utf8'),judge)
    assert.equal(record.fixture.draw,g.draw)
    assert.equal(record.fixture.map,g.map)
    assert.equal(record.engine.commit,judge.commit)
    assert.equal(record.engine.runtime,judge.runtime)
    for(let i=0;i<2;i++)assert.deepEqual(record.fixture.players[i],alias(pair[i].card,ids[i],session))
    assert.equal(record.engine.toolHash,judge.toolHash)
    const live=gameReport(g)
    if(verify){
      const unmasked=await decodeSortie(gunzipSync(raw).toString('utf8'),judge)
      assert.deepEqual(unmasked.fixture.players,pair.map(p=>p.card))
      assert.equal(sha(await publicTape(unmasked,g,session,judge,live.frame)),saved.digest)
    }else validateFrames(record,judge,live.frame)
    report=live.finish(record.decision)
    digest=saved.digest
  }else{
    const data=await recoverHostAbort(()=>recordGame(pair,g,judge,beat,{run:runContest}),event=>{
      persist(join(sub,'..','host-retries',g.no+'.json'),JSON.stringify({
        no:g.no,phase,reason:event.type,limitMs:event.limit,at:Date.now()
      }))
      beat()
    })
    record=data.record
    report=data.report
    // publicTape masks failures and identities, then decodes and checks the
    // entire physics timeline before a game can be checkpointed.
    const masked=await publicTape(record,g,session,judge)
    const raw=gzipSync(await encodeSortie(record),{level:2})
    persist(log+'.gz',raw)
    persist(tape,masked)
    digest=sha(masked)
    assert.equal(sha(readFileSync(tape)),digest)
    persist(log,JSON.stringify({input,digest,raw:sha(raw)}))
  }
  const {summary,events}=report
  return {row:{...summary,path,sha256:digest},events}
}
parentPort.on('message',async g=>{
  try{parentPort.postMessage(await run(g))}
  catch(e){parentPort.postMessage({error:'第 '+g.no+' 局未完成。'+String(e.message).slice(0,240)})}
})

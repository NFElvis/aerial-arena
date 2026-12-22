import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {Worker} from 'node:worker_threads'
import {readFileSync} from 'node:fs'
import {openTools} from '../tools/duet/open/build.mjs'
import {acceleration} from '../tools/engine/plugin.mjs'
import {portable} from '../tools/engine/artifact.mjs'
import {register} from '../src/contest.ts'
import {createCup} from '../src/tournament.ts'
import {frozen} from '../tools/frozen.mjs'
import {reviewSortie} from '../src/sortie.ts'

test('网页锦标赛启用计量 AA，旧赛继续使用原接口，同一裁判逐局切换不串场',async t=>{
  const {outputFiles}=await build({entryPoints:['src/worker.ts'],bundle:true,write:false,
    platform:'browser',target:'es2022',minify:true,format:'iife',
    external:['fs','path','crypto','node:*','module'],plugins:[openTools,acceleration(portable())]})
  const worker=new Worker("const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;self.postMessage=x=>parentPort.postMessage(x);"+
    outputFiles[0].text+"\nparentPort.on('message',data=>self.onmessage({data}));",{eval:true})
  t.after(()=>worker.terminate())
  const sample=readFileSync('tools/invite/kit/template.pilot.js','utf8')
  const players=await Promise.all(['one','two'].map(id=>register(sample.replace('pilot.local',id+'.test')
    .replace('新飞行员',id).replace('return {thrust:0.35,level:true}',
      'if(!AA.predictFlight({manual:true},1))throw Error("prediction missing");return {manual:true,up:-1,thrust:1}'))))
  const cup=createCup(players.map(p=>p.card),'league','rotation',frozen.fingerprint)
  assert.equal(cup.pilotTools,'aa06')
  const leg={map:'coast',draw:'01'.repeat(16),swap:0}
  const run=pilotTools=>new Promise((resolve,reject)=>{
    const receive=msg=>{
      if(msg.tick!==undefined)return
      worker.off('message',receive)
      worker.off('error',reject)
      if(msg.error)reject(Error(msg.error))
      else resolve(msg.record)
    }
    worker.once('error',reject)
    worker.on('message',receive)
    worker.postMessage({contest:{players,leg,judge:{commit:'test',fingerprint:frozen.fingerprint,runtime:'test',pilotTools}}})
  })
  const first=await run(cup.pilotTools)
  assert.deepEqual(first.decision.failures,[])
  assert.ok(first.decision.score.tick>0)
  assert.equal(reviewSortie(first,first.engine,false).corrections,0)
  const old=await run(undefined)
  assert.equal(old.decision.failures.length,2)
  assert.equal(old.decision.score.tick,0)
  assert.deepEqual(await run(cup.pilotTools),first)
})

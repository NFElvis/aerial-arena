// Run after building the standalone R14 kit from the same source revision.
// Use the shipped sample, never a contestant's editable files. All runs
// stay in memory and the supplied kit directory remains unchanged.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {flightGuide} from '../../src/raid/flightGuide.ts'

const root=resolve(process.argv[2]??'dist/raid-practice-r14')
const text=f=>readFileSync(join(root,f),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
const digest=buf=>createHash('sha256').update(buf).digest('hex')
const exe=await import(pathToFileURL(join(root,'tools/raid/train.mjs')))
const snapshot=await buildEngine(),hash=digest(snapshot)
assert.equal(digest(await exe.buildEngine()),hash)
assert.equal(text('给 AI 的驾驶指南.txt'),flightGuide(undefined,true,true,true))
for(const path of ['先读我.txt','docs/raid/选手练习.md']){
  const doc=text(path)
  assert.match(doc,/R14 并肩作战/)
  assert.match(doc,/54 种普通战/)
  assert.match(doc,/4 求援、5 集火/)
  assert.doesNotMatch(doc,/余烬按 R12/)
}
assert.match(text('docs/raid/接口参考/coop.ts.txt'),/v\.leaderId/)
assert.doesNotMatch(text('docs/raid/接口参考/coop.ts.txt'),/buildAiPromptTemplate/)
for(const path of ['tools/raid/flight-check.mjs','tools/raid/formation-launch.mjs']){
  assert.match(text(path),/const edition='R14'/)
}
assert.match(text('tools/raid/kit-launch.mjs'),/R14 编队练习/)
const wing='examples/raid/wing14.js'
if(existsSync(wing))assert.equal(text(wing),readFileSync(wing,'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n'))
const source=await loadEngine(snapshot)
const sample=join(root,'examples/raid/flight.js')
for(const [rules,form] of [
  ['R14',['--red','3','--map','pillars','--redAll',sample]],
  ['R14',['--boss','elite']],
  ['R13',['--rules','R13','--red','1','--map','city']],
  ['R12',['--rules','R12','--boss','ace']]
]){
  const opts=await exe.settings(['--games','2','--workers','2','--team','2','--all',sample,
    '--seconds','3','--seed','61124','--replay','61125','--save','in-memory.raid.json',...form])
  assert.equal(opts.config.rules,rules)
  const {report,tape}=await exe.batch(opts)
  assert.equal(report.engineSha256,hash)
  assert.equal(tape.format,'AA-'+rules)
  assert.equal(tape.config.seed,61125)
  assert.equal(report.rows.length,2)
  const movie=new source.Projection(tape)
  assert.ok(movie.index())
  assert.equal(movie.state.winner,report.rows[1].winner)
  assert.equal(movie.state.tick,report.rows[1].ticks)
  assert.equal(movie.state.reason,report.rows[1].reason)
  console.log(tape.format,tape.config.map??tape.config.boss,tape.ticks,tape.signature)
}
console.log('R14 独立练习包与当前源码引擎一致',hash)

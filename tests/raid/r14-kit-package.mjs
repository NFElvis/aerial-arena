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

const b=process.argv.includes('--r15b'),next=b||process.argv.includes('--r15'),edition=b?'R15B':next?'R15':'R14'
const root=resolve(process.argv.slice(2).find(s=>s!=='--r15'&&s!=='--r15b')??'dist/raid-practice-'+edition.toLowerCase())
const text=f=>readFileSync(join(root,f),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
const digest=buf=>createHash('sha256').update(buf).digest('hex')
const exe=await import(pathToFileURL(join(root,'tools/raid/train.mjs')))
const snapshot=await buildEngine(),hash=digest(snapshot)
assert.equal(digest(await exe.buildEngine()),hash)
assert.equal(text('给 AI 的驾驶指南.txt'),flightGuide(undefined,true,true,true,next,b))
for(const path of ['先读我.txt','docs/raid/选手练习.md']){
  const doc=text(path)
  assert.match(doc,b?/R15B 双机战术/:next?/R15 空战兵棋/:/R14 并肩作战/)
  assert.match(doc,/54 种普通战/)
  assert.match(doc,/4 求援、5 集火/)
  assert.doesNotMatch(doc,/余烬按 R12/)
}
assert.match(text('docs/raid/接口参考/coop.ts.txt'),/v\.leaderId/)
assert.doesNotMatch(text('docs/raid/接口参考/coop.ts.txt'),/buildAiPromptTemplate/)
for(const path of ['tools/raid/flight-check.mjs','tools/raid/formation-launch.mjs']){
  assert.match(text(path),new RegExp("const edition='"+edition+"'"))
}
assert.match(text('tools/raid/kit-launch.mjs'),new RegExp(edition+' 编队练习'))
const wing='examples/raid/wing14.js'
if(existsSync(wing))assert.equal(text(wing),readFileSync(wing,'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n'))
const source=await loadEngine(snapshot)
const sample=join(root,'examples/raid/flight.js')
for(const [rules,form] of [
  [edition,['--red','3','--map','pillars','--redAll',sample]],
  [edition,['--boss','elite']],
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
console.log(edition+' 独立练习包与当前源码引擎一致',hash)

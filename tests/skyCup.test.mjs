import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {build} from 'esbuild'
import {openTools} from '../tools/duet/open/build.mjs'
import {configure} from '../src/catalog.ts'
import {create,sense} from '../src/core.ts'
import {newCourt} from '../src/contestRules.ts'

// Keep the score and sandbox checks independent of the full tournament assets.
const first={kit:{jet:'volt',gun:'laser',pack:'MMMMLLFF',missile:'standard'},paint:66}
const final={kit:{jet:'wisp',gun:'stream',pack:'PPSSNNFF',missile:'nova'},paint:67}
const pilot={seat:'B',name:'模拟选手',first,final}
globalThis.SKY_CUP={pilots:[pilot],sheets:[]}
const {skyId,isSkyId,skyEntry,skySetup,skyLabel}=await import('../src/skyCup.ts')
const {scorebook}=await import('../src/aceMatch.ts')
delete globalThis.SKY_CUP

test('苍穹杯只认已收录的席位与半场，整备和涂装随交卷切换',()=>{
  const upper=skyId(pilot,'first'),lower=skyId(pilot,'final')
  const home=configure({map:'city'})
  for(const unknown of [null,'B','cup01-X-final','cup01-B-compare','constructor'])assert(!isSkyId(unknown))
  assert(isSkyId(upper)&&isSkyId(lower))
  assert.equal(skyLabel(upper),'模拟选手 · 上半场')
  assert.equal(skyEntry(upper).entry.paint,66)
  assert.equal(skyEntry(lower).entry.paint,67)
  const a=skySetup(home,upper),b=skySetup(home,lower)
  assert.equal(a.physics,'realistic')
  assert.equal(a.map,'city')
  assert.deepEqual(a.blue,home.blue)
  assert.notEqual(a.blue,home.blue)
  assert.deepEqual(a.red,first.kit)
  assert.deepEqual(b.red,final.kit)
  assert.notEqual(b.red,final.kit)
})

test('苍穹杯分半场计分，接管、录像和重复结算均不计分，不影响王牌进度',()=>{
  const saved=new Map(),ledger=()=>scorebook((k,v)=>saved.get(k)??v,(k,v)=>!!saved.set(k,v))
  const a=skyId(pilot,'first'),b=skyId(pilot,'final')
  const book=ledger(),run={challenge:a,pilots:['user',a]}
  assert.equal(book.award({...run,takenAt:0},0),undefined)
  assert.equal(book.award({...run,pilots:['user',b]},0),undefined)
  assert.equal(book.award({...run,pilots:['ace',a]},0),undefined)
  book.award(run,0)
  book.award(run,0)
  book.award({challenge:b,pilots:['user',b]},1)
  assert.deepEqual(ledger().score(a),{wins:1,losses:0,draws:0})
  assert.deepEqual(ledger().score(b),{wins:0,losses:1,draws:0})
  assert.equal(ledger().cleared(),0)
  const trial=scorebook((k,v)=>saved.get(k)??v,(k,v)=>!!saved.set(k,v),'E1')
  assert.deepEqual(trial.score(a),ledger().score(a))
  trial.award({challenge:b,pilots:['user',b]},0)
  assert.deepEqual(ledger().score(b),{wins:1,losses:1,draws:0})
})

test('杯赛挑战使用受限推演和比赛时钟，重飞能复现操作，本地导入不继承比赛接口',async()=>{
  const bundle=await build({entryPoints:['src/worker.ts'],plugins:[openTools],bundle:true,write:false,
    platform:'browser',format:'iife',target:'es2022',external:['fs','path','crypto','node:*','module']})
  // Run the bundled host. Guest programs still execute only in QuickJS.
  const initialize=new Function('self','require','__dirname',bundle.outputFiles[0].text)
  const s=create(false,42,skySetup(configure(),skyId(pilot,'final')))
  s.court=newCourt()
  const view=sense(s,1)
  const source=`function pilot(v){
    return {fire:typeof AA!=='undefined'&&AA.valid(v.self)&&v.round.remaining===150&&v.self.style===undefined,
      up:Math.random()}
  }`
  async function play(options){
    let reply
    const self={postMessage:r=>reply=r}
    initialize(self,createRequire(import.meta.url),import.meta.dirname)
    async function send(data){
      await self.onmessage({data})
      assert.equal(reply.error,undefined)
      return reply.result
    }
    await send({source,...options})
    return send({view})
  }
  const options={builtIn:true,cupSeed:0}
  const action=await play(options)
  assert.equal(action.fire,true)
  assert.deepEqual(action,await play(options))
  assert.equal((await play({})).fire,false)
  assert.equal((await play({builtIn:true})).fire,false)
})

test('从公开档案打包十席两轮、核对版本和涂装，保留素材署名',async()=>{
  const {loadSkyCup}=await import('../tools/sky-cup-assets.mjs')
  const {frozen}=await import('../tools/invite/version.mjs')
  await assert.rejects(loadSkyCup('wrong-build'),/模拟内核不匹配/)
  const data=await loadSkyCup(frozen.fingerprint)
  const {pilots,sheets,notice}=data
  assert.deepEqual(pilots.map(p=>p.seat),[...'ABCDEFGHIJ'])
  assert.equal(new Set(sheets.map(s=>s.id)).size,13)
  assert(sheets.every(s=>s.id>=64&&s.id<256&&s.url.startsWith('data:image/webp;base64,')))
  assert.match(notice,/meow-ai-arena/)
  assert.match(notice,/MIT License/)
  const phases=['first','final']
  for(const half of phases){
    assert.deepEqual(pilots.map(p=>p[half].rank).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10])
    for(const p of pilots){
      const e=p[half]
      assert.equal(e.wins+e.losses+e.draws,1728)
      assert.equal(sheets.find(s=>s.id===e.paint)?.jet,e.kit.jet)
      assert.match(e.sha256,/^[0-9a-f]{64}$/)
      assert(p.portrait.startsWith('data:image/webp;base64,'))
    }
  }
  assert.deepEqual(pilots.filter(p=>p.first.paint!==p.final.paint).map(p=>p.seat),['B','G','H'])
  assert.deepEqual(pilots.filter(p=>p.first.sha256===p.final.sha256).map(p=>p.seat),['C'])
  assert.equal(pilots.find(p=>p.first.rank===1).seat,'J')
  assert.equal(pilots.find(p=>p.final.rank===1).seat,'E')
})

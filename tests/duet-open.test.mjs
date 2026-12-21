import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import {artifacts} from '../tools/duet/pack.mjs'
import {airframes} from '../src/airdata.ts'
import {register,runContest} from '../src/contest.ts'
import {reviewSortie} from '../src/sortie.ts'
import {budget} from '../src/contestRules.ts'
import {decodeAction} from '../src/programAction.ts'
import {orientation,create,sense,step} from '../src/core.ts'
import {contestView} from '../src/contestView.ts'
import {Vector3} from 'three'
import {policy} from '../tools/duet/cup-policy.mjs'
import {tools,allowance,createMeter} from '../tools/duet/open/predict.mjs'
import {sha} from '../tools/invite/draw.mjs'
const draw='ab'.repeat(16)
const p={x:1,y:2,z:3}
const setup={physics:'realistic',map:'coast',blue:{jet:'volt',gun:'stream',pack:'PPDDLNFB',missile:'horizon'}}
const state=()=>create(false,4,setup)
const view=()=>contestView(sense(state(),0))
test('开放工具 · 坐标轴与真实姿态相同，倒飞和越顶往返可逆',()=>{
 const aa=tools(view())
 for(const bank of [0,.8,Math.PI/2,-Math.PI])for(const pitch of [-Math.PI/2,0,.54,Math.PI/2]){
   const a={bank,pitch,yaw:1.7,spin:.02},q=orientation(a)
   const actual=aa.bodyToWorld(a,p),expected=new Vector3(1,2,3).applyQuaternion(q)
   assert(aa.distance(actual,expected)<1e-9)
   assert(aa.distance(aa.worldToBody(a,actual),p)<1e-9)
 }
 assert.equal(aa.angleBetween({x:0,y:0,z:0},p),null)
 assert.equal(aa.valid({x:null,y:1,z:2}),false)
})
test('开放工具 · 输入只来自本机公开数据，物理步响应对齐，互不污染',()=>{
 const s=state(),v=contestView(sense(s,0)),copy=structuredClone(v)
 const aa=tools(v),action={manual:true,up:.3,right:.15,rudder:-.2,thrust:.8}
 const r=aa.predictTrajectory([{ticks:6,action},{ticks:6,action:{manual:true}}])
 assert.equal(r.track.length,12)
 for(let j=0;j<12;j++){
   step(s,[decodeAction(JSON.stringify(j<6?action:{manual:true}),v,true),{}])
   for(const k of ['x','y','z','pitch','bank','yaw','speed'])assert(Math.abs(s.p[0][k]-r.track[j][k])<1e-7,k)
 }
 assert.deepEqual(aa.predictFlight(action,6),tools({self:copy.self}).predictFlight(action,6))
 assert.deepEqual(v,copy)
 const displaced={...v.self,x:10,y:2100,z:40,jet:'raven'}
 assert.equal(aa.predictFlight({},1,displaced).tick,1)
 assert.throws(()=>aa.predictFlight({},1,{...displaced,x:null}))
 assert.equal(aa.budget().turn,36-13-7-2-2) // Invalid pose still consumes the reserved trial.
})
test('开放工具 · 弹道、地形、额度与无效请求',()=>{
 const v=view(),a=v.self,aa=tools(v)
 const pose={jet:'falcon',x:a.x,y:a.y,z:a.z-470,vx:0,vy:0,vz:0}
 assert(Number.isFinite(aa.terrain(0,0).surface))
 assert.equal(typeof aa.lineOfSight(a,pose),'boolean')
 assert(aa.envelope().limit>0)
 assert.throws(()=>aa.projectile('unknown',pose))
 const shell=aa.projectile('stream',pose,15)
 assert(shell.track.length>1)
 const missile=aa.projectile('twin',pose,24,{flareAt:3})
 assert.equal(missile.diverted,true)
 assert.equal(aa.predictFlight({},30),null)
 assert.equal(aa.budget().calls,0)
 assert.equal(aa.terrain(0,0),null)
 assert.throws(()=>tools(v).lineOfSight(a,{x:0,y:0,z:1e8}))
 assert.throws(()=>tools(v).predictFlight({},-1))
 assert.throws(()=>tools(v).predictTrajectory([{ticks:1},{ticks:6}]))
})
test('开放工具 · 跨步额度不会重置整局点数，试算触地不返回重生点',()=>{
 const v=view(),meter=createMeter()
 meter.begin(v)
 assert.equal(meter.ask(['flight',[{action:{},ticks:6}],null,false]).tick,6)
 meter.begin(v)
 assert.deepEqual(meter.ask(['budget']),{turn:36,calls:7,remaining:10793})
 const plan=[{ticks:30,action:{}}],pose={jet:'volt',x:0,y:1,z:0,vx:105,vy:-50,vz:0}
 const hit=meter.ask(['flight',plan,pose,true])
 assert.equal(hit.tick,1)
 assert.deepEqual(hit.track,[])
 assert.equal(hit.impactAt,1/60)
 for(let i=0;i<348;i++){
   meter.begin(v)
   meter.ask(['flight',plan,pose,true])
 }
 meter.begin(v)
 assert.equal(meter.ask(['budget']).remaining,4)
 assert.equal(meter.ask(['flight',plan,pose,true]),null)
 assert.equal(meter.ask(['line',p,p])!==null,true)
 meter.begin(v)
 assert.equal(meter.ask(['terrain',1,2]),null)
 assert.equal(meter.ask(['budget']).remaining,0)
})

test('开放工具 · 正式包、旧版、签名工作线程、自测、双边与实战录像',async t=>{
 const b=await artifacts(3),f=b.info
 const data=k=>JSON.parse(f[k])
 assert.throws(()=>policy(10,'file-cup-5'),/原始版本/)
 assert.equal(policy(10).mode,'file-cup-6')
 assert.match(f['RULES.md'],/每半场 192 局/)
 assert.match(f['RULES.md'],/得 2 分/)
 assert.match(f['RULES.md'],/30%.*70%/)
 assert.doesNotMatch(f['START.md'],/只按新开局|\{compare\}|\{total\}/)
 const spec=data('data/flight-model.json')
 for(const [jet,body] of Object.entries(airframes)){
  for(const [k,v] of Object.entries(body))assert.deepEqual(spec.aircraft[jet][k],v)
 }
 for(const [n,d] of Object.entries(spec.sourceHashes))assert.equal(sha(f[n]),d)
 assert.equal(spec.aero.g,9.80665)
 const heavy=data('data/weapons.json').main.heavy
 assert.equal(heavy.beat,45)
 assert.equal(heavy.nominalDamage,14)
 assert(!('base' in heavy||'charge' in heavy))
 assert.equal(spec.aircraft.volt.roll,1.37)
 assert.equal(data('data/tools.json').toolHash,b.judge.toolHash)
 assert.equal(data('data/response.json').rows.length,15)
 assert(!/公开全场首轮|只能在开发环境可用/.test(f['RULES.md']))
 for(const file of Object.keys(f).filter(k=>k.startsWith('reference/'))){
   assert(!/function (pilot|bot|classicPilot|fleetFlight|combatPilot|rotateStores)\(|@aerial-pilot|arena\.gull|\.pilot\.js/.test(f[file]),file)
 }
 const root=mkdtempSync(join(tmpdir(),'aa06-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 function load(n,bytes){
   const p=join(root,n)
   writeFileSync(p,bytes)
   return createRequire(import.meta.url)(p)
 }
 const runner=load('worker.cjs',b.portable['Judge/pilot-worker.cjs']),lab=load('physics.cjs',f['physics.cjs'])
 const v=view()
 assert.deepEqual(lab.tools(v).predictFlight({manual:true},4),tools(v).predictFlight({manual:true},4))
 const calc=join(root,'calc.cjs')
 writeFileSync(calc,b.portable['进阶/Console/calc.cjs'])
 const code='lab.tools(lab.observe(lab.start({seed:57}),0)).predictFlight({manual:true,up:0.1},6)'
 const input=JSON.stringify({code,files:[],flight:true})
 const result=JSON.parse(execFileSync(process.execPath,[calc],{input,encoding:'utf8',windowsHide:true,timeout:15000}))
 assert.deepEqual(result,lab.tools(lab.observe(lab.start({seed:57}),0)).predictFlight({manual:true,up:.1},6))
 const text=f['examples/template.pilot.js']
 const changed=text.replace('return {thrust:0.35,level:true}',`
   if(typeof __openTrial!=='undefined'||!Object.isFrozen(AA)||AA.version!==6)throw Error('tools')
   const p=AA.predictFlight({manual:true,up:.1},6)
   if(!p||!AA.valid(AA.forward(view.self))||AA.budget().turn!==29)throw Error('forecast')
   if(AA.predictFlight({},30)!==null||typeof require!=='undefined')throw Error('quota')
   return {manual:true,up:-.64,thrust:1}`)
 const check=await runner.checkPilot(changed)
 assert(check.valid,JSON.stringify(check))
 const self=await runner.selftest({file:changed})
 assert(self.valid,JSON.stringify(self).slice(0,300))
 const entries=await Promise.all([changed,text].map(register))
 const tape=await runner.recordContest(entries,'coast',draw,b.judge)
 assert.equal(tape.decision.failures.length,0)
 assert.equal(reviewSortie(tape,b.judge,false).corrections,0)
 const rejected=await runContest(entries,'coast',draw)
 assert.equal(rejected.failures[0].seat,0)
 const plain=[entries[1],entries[1]]
 const a=await runContest(plain,'coast',draw),c=await runner.runContest(plain,'coast',draw)
 assert.deepEqual(a.score,c.score)
 assert.deepEqual(budget,tape.engine.budget)
 assert.equal(allowance.perTurn,36)
})

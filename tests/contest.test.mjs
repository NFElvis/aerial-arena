import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {compile,PilotTimeout} from '../src/brain.ts'
import {sense} from '../src/core.ts'
import {packed} from '../src/payload.ts'
import {register,opening,runContest,officiate,programSeat} from '../src/contest.ts'
import {budget,edition,rulesId} from '../src/contestRules.ts'
import {contestView} from '../src/contestView.ts'
import {playLeg,standings,schedule,seats} from '../src/contestSeries.ts'
import {assemble,roster} from '../src/challengers.ts'
import {parse,format,preview} from '../src/pilotFile.ts'
import {decodeAction,PilotError,recordedAction} from '../src/programAction.ts'

const meta={id:'test.one',callsign:'测试甲',author:'fixture',jet:'volt',gun:'laser',pack:'MMSSLLBB',first:'horizon',engine:edition,rules:rulesId}
const fmt=(source,m=meta)=>format(m,source)
const good=await register(fmt('function pilot(){return {}}'))
const draw='41e403def12bc1eb1234567890abcdef'
const fixture={players:[good.card,good.card],map:'pillars',draw}
const view=sense(opening(fixture),0)
test('入场要求现行规则与版本，首选必须存在，裸程序可用于普通练习',async()=>{
  const source='function pilot(){return {}}'
  const file=await parse(fmt(source))
  assert.equal(preview(file).first,'horizon')
  assert.equal(format(file.meta,file.source),fmt(source))
  assert.equal(view.loadout.selected,'horizon')
  assert.equal(good.card.kit.missile,'horizon')
  for(const [field,v]of [['first','nova'],['first','L'],['rules','bad id']])
    assert.throws(()=>fmt(source,{...meta,[field]:v}))
  await assert.rejects(register(fmt(source,{...meta,engine:'999.0.0'})),/版本/)
  await assert.rejects(register(fmt(source,{...meta,rules:'other'})),/规则/)
  await assert.rejects(register(fmt(source,{...meta,rules:undefined})),/规则/)
  await assert.rejects(register(source),/完整/)
  const empty=await register(fmt(source,{...meta,first:undefined,pack:'-'}))
  assert.deepEqual(empty.card.kit,packed({jet:'volt',gun:'laser',missile:'standard'},'--------'))
})
test('同一航线两端的私人偏移与随机源互相独立，遮挡时不泄露位置',async()=>{
  const own=new Set(),other=new Set(),hidden=[]
  for(let n=0;n<256;n++){
    const part=(n*9876543>>>0).toString(16).padStart(8,'0')
    const s=opening({...fixture,draw:draw.slice(0,8)+part+draw.slice(16)})
    const v=sense(s,0)
    own.add(v.self.x)
    other.add(s.p[1].x)
    if(v.visible)continue
    const clean=contestView(v)
    for(const key of ['style','cursorDrop','cursorArc','leg','restUntil','mount','zoom','horizon','nearest'])
      assert.ok(!(key in clean.self))
    assert.equal(clean.target.range,16400);assert.equal(clean.lastSeen,null)
    assert.equal(clean.other.x,null);assert.ok(!('pack'in clean.other))
    hidden.push(JSON.stringify(clean))
  }
  assert.equal(own.size,1);assert.ok(other.size>100)
  assert.ok(hidden.length>100);assert.equal(new Set(hidden).size,1)
  const bump=opening({...fixture,draw:draw.slice(0,2)+'234567'+draw.slice(8)})
  const base=opening(fixture)
  assert.notEqual(bump.p[0].x,base.p[0].x);assert.deepEqual(bump.p[1],base.p[1])
  const otherRandom=opening({...fixture,draw:draw.slice(0,16)+'ffffffffffffffff'})
  assert.deepEqual(base,otherRandom)
  const s=await programSeat('function pilot(v){return {fire:!("style" in v.self)&&!!v.round&&!v.seed}}',draw,0)
  try{assert.equal(s.tick(view).fire,true)}finally{s.dispose()}
})
test('从加载开始固定两条不同的随机序列，不能读取宿主时间，复跑指令与计数相同',async()=>{
  const code='const first=Math.random(); function pilot(v){return {right:first,thrust:Math.random(),fire:typeof Date==="undefined"&&typeof performance==="undefined"}}'
  async function commands(seat){
    const p=await programSeat(code,draw,seat)
    try{return [p.tick(view),p.tick(view),p.usage()]}finally{p.dispose()}
  }
  const a=await commands(0),b=await commands(1)
  assert.deepEqual(a,await commands(0));assert.deepEqual(b,await commands(1))
  assert.ok(a[0].fire&&b[0].fire);assert.notEqual(a[0].right,b[0].right)
  assert.notEqual(a[0].thrust,a[1].thrust)
})
test('普通练习和正式赛都允许省略选组与指向，记录仍须使用裁判处理过的指令',()=>{
  for(const formal of [true,false]){
    assert.deepEqual(decodeAction('{"select":null,"pointer":null,"up":0.2}',view,formal),{up:.2})
    for(const raw of ['{"select":"bad"}','{"pointer":false}','{"fire":null}'])
      assert.throws(()=>decodeAction(raw,view,formal),PilotError)
  }
  assert.throws(()=>recordedAction({select:null}),PilotError)
  assert.throws(()=>recordedAction({pointer:null}),PilotError)
})
test('比赛只接受公开指令，数值钳制，挂载与指向的 null 等于省略',async()=>{
  async function check(body){
    const p=await programSeat('function pilot(){'+body+'}',draw,0)
    try{return p.tick(view)}finally{p.dispose()}
  }
  assert.deepEqual(await check('return {up:23,select:null,pointer:null}'),{up:1})
  assert.equal((await check('return {pointer:{right:2,up:-.45}}')).cursorX,1)
  const asyncPilot=await programSeat('async function pilot(v){return {fire:true}}',draw,0)
  try{assert.throws(()=>asyncPilot.tick(view),/同步返回/)}finally{asyncPilot.dispose()}
  for(const code of ['','return {someKey:1}','return {fire:1}','return {thrust:NaN}','return {up:Infinity}',
    'return {manual:true,pointer:{right:1,up:0}}','return {select:"bad"}','return {pointer:{}}','return {fire:null}',
    'return {a:"x".repeat(1300)}','throw Error("host_abort")'])
    await assert.rejects(check(code),PilotError)
})
test('延迟报错归责，换边随选手走，双方同时犯规不会由检查顺序决定胜负',async()=>{
  const bad=await register(fmt('function pilot(v){return v.time>=3?{fire:1}:{}}'))
  const a=await runContest([bad,good],'coast',draw),b=await runContest([good,bad],'coast',draw)
  assert.equal(a.score.tick,180);assert.equal(a.score.winner,1)
  assert.equal(b.score.winner,0);assert.equal(b.failures[0].seat,1)
  assert.equal(a.failures[0].code,'action')
  const both=await runContest([bad,bad],'coast',draw)
  assert.equal(both.score.verdict,'doubleFault')
  assert.deepEqual(both.failures.map(f=>f.seat),[0,1])
  assert.deepEqual(both.score.points,[0,0])
  for(const [code,reason]of [['function pilot(){throw Error("host_abort")}','program'],['var =','program'],
    ['while(true){}','load_limit'],['function pilot(){for(;;){}}','pilot_limit']]){
    const d=await runContest([good,await register(fmt(code))],'coast',draw)
    assert.equal(d.score.tick,0)
    assert.deepEqual(d.score.points,[3,0])
    assert.equal(d.failures[0].code,reason)
  }
})
test('主机失效沿用同一开局重试，普通异常和墙钟兜底不算程序输，不发半组积分',async()=>{
  const legs=await schedule(['coast'],1,draw)
  assert.equal(legs[0].draw,legs[1].draw)
  assert.deepEqual(seats([1,2],1),[2,1])
  let calls=0,disposed=0
  const host=()=>officiate(fixture,async i=>{
    if(i===1)throw new PilotTimeout({type:'host_abort',phase:'load',unit:'ms',limit:1000,interrupts:0,totalInterrupts:0})
    return {dispose(){disposed++}}
  })
  const pending=await playLeg(legs[0],host)
  assert.equal(disposed,2)
  assert.equal(pending.aborts.length,2);assert.equal(pending.record,undefined)
  const retry=await playLeg(legs[0],async()=>{if(++calls===1)throw Error('host');return {ok:true}})
  assert.equal(retry.record.ok,true);assert.equal(retry.aborts.length,1)
  const d=await runContest([good,await register(fmt('throw Error("bad")'))],'coast',draw)
  const b={...legs[1],aborts:[],decision:d}
  const summary=standings([pending,b])
  assert.equal(summary.scored,0);assert.equal(summary.pending,1)
  assert.equal(summary.players[1].points,0)
  assert.equal(standings([{...legs[0],aborts:[],decision:d},b]).players[1].points,3)
  const controller=new AbortController()
  const task=playLeg(legs[1],async()=>{controller.abort();throw Error('cancel')},controller.signal)
  await assert.rejects(task,/abort/i)
})
test('现役八人使用与普通文件相同的预算，全部可以通过选手观察口驱动',async()=>{
  const template=await readFile('examples/challenge/flight.template.js','utf8')
  for(const id of roster){
    const p=await register(assemble(id,template))
    const a=await compile(p.source,{competition:budget,randomSeed:11})
    try{
      const f=opening({...fixture,players:[p.card,good.card]})
      for(let i=0;i<15;i++){
        const v=sense(f,0)
        v.time=i*2
        const c=a.tick(v)
        assert.ok(Number.isFinite(c.thrust))
      }
    }finally{a.dispose()}
  }
})

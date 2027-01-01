import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {Bearings141} from '../../src/raid/bearings141.ts'
import {story141} from '../../src/raid/story141.ts'
import {Commentary13} from '../../src/raid/show13Call.ts'

const engine=await loadEngine(await buildEngine())
const side=n=>Array.from({length:n},()=>({jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}))
const config=(rules='R14',seed=51007,map='canyon',b=3,r=3)=>
  ({rules,seed,map,team:side(b),rivals:side(r),boss:'spar',limit:14400})
function sequence(c,signature){
  const s=engine.createRaid(c),r=new engine.Recorder(s.config)
  const live=new Commentary13(true),calls=[],rays=new Bearings141()
  while(!s.winner){
    engine.stepRaid(s)
    r.append(s);rays.record(s)
    live.observe(s)
    const line=live.line(s.tick)
    if(line?.tick===s.tick)calls.push(line)
    if(!s.winner&&line)assert.doesNotMatch(line.text,/获胜|逆转|终场|绝杀|最终|平局/)
  }
  const tape=r.finish(s)
  assert.equal(tape.signature,signature)
  const film=new engine.Projection(JSON.parse(JSON.stringify(tape)))
  const imported=new Bearings141()
  let done=false
  do{done=film.index(1);imported.record(film.state)}while(!done)
  const before=structuredClone(film.events)
  const x=story141(film.state,film.events,imported)
  assert.deepEqual(x,story141(s,film.events,rays))
  assert.deepEqual(film.events,before)
  assert.ok(x)
  const {beats,moments}=x
  assert.equal(beats.at(-1).tick,s.tick)
  assert.equal(beats.at(-1).terminal,true)
  assert.equal(beats.filter(b=>b.terminal).length,1)
  for(const [i,b] of beats.entries()){
    assert.ok(b.first>=0&&b.first<b.tick&&b.tick<=b.last&&b.last<=s.tick)
    assert.ok(b.last-b.first<=360)
    assert.ok(!i||beats[i-1].last<b.first)
    assert.ok(b.name&&b.fact)
  }
  for(const e of film.events.filter(e=>e.type==='kill'||e.type==='crash')){
    assert.equal(beats.filter(b=>b.first<=e.tick&&e.tick<=b.last).length,1)
  }
  for(const [i,m] of moments.entries()){
    assert.ok(m.title&&m.fact&&m.beats.some(b=>b.first<=m.tick&&m.tick<=b.last))
    assert.ok(!i||moments[i-1].tick<=m.tick)
  }
  return {...x,calls}
}
test('R13 熔火环礁 51008 · 四段覆盖五次出局，保留第 33–58 秒转折与最终击落',()=>{
  const x=sequence(config('R13',51008,'caldera'),'323491219')
  assert.equal(x.title,'孤机逆转')
  assert.match(x.fact,/蓝1.*1 对 3.*红2、红1、红3/)
  assert.equal(x.beats.length,4)
  assert.ok(!x.beats.some(b=>b.fact.includes('交叉火力')))
  assert.equal(x.moments.find(m=>m.kind==='first').tick,1980)
  assert.equal(x.moments.some(m=>m.kind==='command'),false)
  const pair=x.beats.find(b=>b.first<=2386&&b.last>=2403)
  assert.match(pair.fact,/红1击落蓝2.*蓝1击落红2/)
  assert.ok(x.moments.some(m=>m.kind==='turn'&&m.tick===3465&&m.fact.includes('1 对 1')))
  assert.equal(x.beats.at(-1).tick,6625)
  assert.ok(x.calls.some(line=>line.tick===3465&&line.text.includes('各剩 1 架')))
})
test('R14 赤砂峡谷 51007 · 蓝三接任后独自逆转，实况只在判定时播报结果',()=>{
  const x=sequence(config(),'-1902255885')
  assert.match(x.beats[0].fact,/交叉火力夹角 100°/)
  const handoffs=x.moments.filter(m=>m.kind==='command')
  assert.deepEqual(handoffs.map(m=>[m.tick,m.actor,m.target]),[[1923,2,1],[2894,3,2],[3606,5,0]])
  assert.match(x.fact,/蓝3.*1 对 3.*红2、红1、红3/)
  const alone=x.moments.find(m=>m.kind==='solo')
  assert.equal(alone.tick,2894)
  assert.deepEqual(alone.beats.map(b=>b.tick),[2894,3056,3606,4913])
  assert.match(x.calls.find(c=>c.tick===2894).text,/蓝3号机接任/)
  assert.match(x.calls.at(-1).text,/蓝队获胜/)
  assert.ok(x.calls.some(c=>/先后命中/.test(c.text)))
})

// Minimal synthetic event ledgers below isolate cases which may cease to
// occur in a particular autonomous opening. Do not mutate a real recording.
const hit=(tick,actor,target,value=5)=>({type:'hit',tick,actor,target,value})
const kill=(tick,actor,target)=>({type:'kill',tick,actor,target})
const crash=(tick,target)=>({type:'crash',tick,actor:target,target,detail:'触地'})
function end(events=[],tick=900,winner='team'){
  const s=engine.createRaid(config('R14',51603,'coast',2,2))
  for(const x of events)if((x.type==='kill'||x.type==='crash')&&x.tick<=tick)s.p[x.target].life=0
  s.tick=s.config.limit=tick;s.winner=winner
  return s
}
test('R14.1 · 出局后命中须严格晚于出局，错误席位、未来事件与同帧互换不能充数',()=>{
  const list=[kill(150,0,1),hit(155,1,3),hit(160,1,3),hit(250,99,0),hit(901,0,2)]
  const s=end(list)
  const x=story141(s,list)
  const late=x.moments.filter(m=>m.kind==='after')
  assert.equal(late.length,1)
  assert.equal(late[0].tick,155)
  assert.equal(late[0].orphan,true)
  assert.ok(!x.moments.some(m=>m.tick>900))
  const draw=[kill(710,0,1),hit(710,1,0),kill(710,1,0)]
  const y=story141(end(draw,710,'draw'),draw)
  assert.equal(y.beats.at(-1).kind,'decision')
  assert.ok(!y.moments.some(m=>m.kind==='solo'||m.kind==='after'||m.kind==='command'))
})
test('R14.1 · 合击只认同队不同机位对同一目标的真实命中，不将请求、误伤和间隔过长的命中混算',()=>{
  const list=[hit(1,1,0),hit(242,2,0),hit(244,3,0),hit(246,1,3),hit(247,1,0,0),
    {type:'request',actor:1,target:0,detail:'focus',tick:248}]
  const s=end(list)
  assert.ok(!story141(s,list).moments.some(m=>m.kind==='joint'))
  list.push(hit(249,1,0,8))
  const x=story141(s,list)
  assert.equal(x.moments.filter(m=>m.kind==='joint').length,1)
  assert.match(x.moments.find(m=>m.kind==='joint').fact,/13 点伤害/)
  assert.doesNotMatch(JSON.stringify(x),/交叉火力|救援成功|成功掩护/)
})
test('R14.1 · 短局时限和平局只用判定，未决录像和余烬没有普通战故事',()=>{
  const s=end([],1,'draw')
  assert.equal(story141(s,[]).beats[0].kind,'decision')
  assert.deepEqual(story141(s,[]).beats.map(b=>[b.first,b.last]),[[0,1]])
  s.winner=null
  assert.equal(story141(s,[]),undefined)
  s.config.rivals=undefined;s.winner='boss'
  assert.equal(story141(s,[]),undefined)
})
test('R14.1 · 退回或跨步后清掉旧实况，不把另一段的命中算成合击',()=>{
  const s=end(),desk=new Commentary13(true)
  s.winner=null
  const see=(t,actor)=>{s.tick=t;s.events=[hit(t,actor,0,2)];desk.observe(s);return desk.line(t)?.text}
  see(200,1)
  assert.match(see(201,2),/先后命中/)
  assert.equal(see(199,1),undefined)
  assert.equal(see(205,2),undefined)
})

test('R14.1 · 末段连杀 0 至 60 步，终场只能有一次且两次出局均有画面',()=>{
  for(const gap of [0,1,17,59,60,61]){
    const log=[kill(900-gap,1,3),kill(900,2,0)]
    const x=story141(end(log),log)
    const last=x.beats.at(-1)
    assert.equal(last.terminal,true)
    assert.equal(last.last,900)
    assert.equal(last.tick,900)
    assert.equal(last.kind,gap?'kill':'decision')
    assert.equal(x.beats.filter(b=>b.terminal).length,1)
    if(gap<=60){
      assert.match(last.fact,/蓝1击落红2.*蓝2击落红1/)
      assert.ok(last.first<=900-gap)
    }
    assert.ok(x.beats.every(b=>b.first<b.tick&&b.tick<=b.last))
    assert.ok(x.moments.every(m=>m.beats.some(b=>b.first<=m.tick&&b.last>=m.tick)))
  }
})
test('R14.1 · 同帧合击赶上时限且无出局，仍用时限判定，保留可播放的合击与终场',()=>{
  for(const gap of [0,1,60,61,159]){
    const log=[hit(900-gap,1,0),hit(900-gap,2,0)]
    const x=story141(end(log),log)
    const last=x.beats.at(-1)
    assert.ok(last.terminal)
    assert.equal(last.kind,'decision')
    assert.equal(last.tick,900)
    assert.deepEqual(x.moments.map(m=>m.kind).sort(),['finish','joint'])
    for(const m of x.moments)assert.ok(m.beats.some(b=>b.first<=m.tick&&b.last>=m.tick))
    assert.doesNotMatch(JSON.stringify(x),/击落|出局/)
    if(gap===0){
      assert.match(last.fact,/命中红1.*时限已到/)
      const desk=new Commentary13(true),s=end(log)
      s.winner=null;s.events=log;desk.observe(s)
      assert.match(desk.line(900).text,/同时命中/)
      assert.doesNotMatch(desk.line(900).text,/获胜|终场/)
    }
  }
})

test('熔火环礁 52009 · 交叉火力与两次出局后命中都可在本局和重算中复现',()=>{
  const x=sequence(config('R14',52009,'caldera'),'651665528')
  assert.match(x.beats.map(b=>b.fact).join(' '),/红2出局后.*交叉火力夹角 75°.*蓝2出局后/)
})
test('合击与交叉火力单独认定，缺证、平行、过期、擦爆和重复命中不推测夹角',()=>{
  const ray=(owner,tick,dx,dy,splash=false)=>({tick,contacts:[{owner,target:0,x:0,y:0,z:0,
    fromX:-dx,fromY:-dy,fromZ:0,power:5,part:'hull',splash,gun:'classic'}]})
  function angle(time,dx,dy,splash=false,twice=false){
    const rays=new Bearings141()
    rays.record(ray(1,3,1,0))
    if(twice)rays.record(ray(1,3,-1,0))
    rays.record(ray(2,time,dx,dy,splash))
    return rays.crossing([3,time].map((tick,i)=>({tick,weapon:'classic',actor:i+1,target:0})))
  }
  assert.equal(angle(93,0,1),90)
  assert.equal(angle(94,0,1),0)
  assert.equal(angle(40,1,0),0)
  assert.equal(angle(52,0,1,true),0)
  assert.equal(angle(4,0,1,false,true),0)
  assert.equal(angle(3,0,0),0)
})

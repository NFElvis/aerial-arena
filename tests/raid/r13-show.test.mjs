import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {
  Director13,angles13,clipSpeed13,clipLens13,ending13,hasEnding,
  picks13,playlist13,rowOrder13,seat13,verdict13
} from '../../src/raid/show13Plan.ts'
import {call13,Commentary13} from '../../src/raid/show13Call.ts'

const engine=await loadEngine(await buildEngine())
const kit={jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}
const side=n=>Array.from({length:n},()=>({...kit}))
const setup=(blue=1,red=1)=>({seed:41077,team:side(blue),...(red?{rivals:side(red)}:{}),
  boss:red?'spar':'ace',limit:14400,rules:'R12'})
const launch=(tick,actor=1,target=0)=>({type:'launch',actor,target,tick,detail:'青隼'})
const kill=(tick,actor=1,target=0)=>({type:'kill',actor,target,tick,weapon:'swift',detail:'机身'})

test('R13 导播 · 九种人数与两种阵营的座位顺序、焦点、解说和事件归位不更改录像签名',()=>{
 for(const blue of [1,2,3])for(const red of [1,2,3]){
   const config=setup(blue,red),s=engine.createRaid(config),rec=new engine.Recorder(config)
   const initial=rowOrder13(s)
   assert.deepEqual(initial.map(i=>seat13(s,i)),[...side(blue).map((_,i)=>'蓝'+(i+1)),...side(red).map((_,i)=>'红'+(i+1))])
   const director=new Director13(),talk=new Commentary13()
   let camera={mode:'track',focus:1},switches=0
   for(let k=0;k<300;k++){
     engine.stepRaid(s)
     const cut=director.cut(s,camera)
     if(cut){camera=cut;switches++}
     talk.observe(s)
     assert.ok(s.p[camera.focus].life>0)
     if(camera.partner!==undefined)assert.notEqual(s.sides[camera.focus],s.sides[camera.partner])
     rec.append(s)
   }
   assert.ok(switches>=1&&switches<6)
   const prefix=rec.finish(s),film=new engine.Projection(prefix)
   assert.ok(film.index())
   assert.equal(ending13(film.state,film.events),undefined)
   assert.equal(film.state.tick,s.tick)
   assert.equal(film.state.p[1].life,s.p[1].life)
 }
})

test('R13 导播 · 焦点失效立即换机，零号红机是有效机位。连续新发射不会逐步抖切',()=>{
 const s=engine.createRaid(setup(2,3))
 const d=new Director13()
 let cam={focus:1,mode:'track'}
 for(let t=1;t<=65;t++){
   s.tick=t;s.events=[launch(t,2,0)]
   const next=d.cut(s,cam)
   if(t===1){assert.ok(next);cam=next}
   else assert.equal(next,undefined)
 }
 s.p[cam.focus].life=0;s.tick++
 assert.ok(s.p[d.cut(s,cam).focus].life>0)
 s.p.forEach((p,i)=>{p.life=i===0?70:0})
 s.tick++;s.winner='boss';s.events=[kill(s.tick,0,1)]
 assert.equal(d.cut(s,{focus:1,mode:'track'}).focus,0)
 assert.equal(verdict13(s),'红队获胜')
 s.tick++;s.p[0].life=0;s.winner='draw'
 assert.equal(d.cut(s,{focus:0,mode:'track'}).mode,'wide')
})

test('R13 导播 · 终场判定仅取真实末帧，未决、时限、同归、坠毁、提前结束与已失去的射手',()=>{
 const s=engine.createRaid(setup(1,2))
 s.tick=431;s.events=[kill(429,0,1)]
 assert.equal(hasEnding(s),false)
 assert.equal(verdict13(s),'')
 assert.equal(ending13(s,s.events),undefined)
 s.winner='team';s.reason='时限 · 按全队剩余机况比例 · 蓝队胜'
 const timed=ending13(s,s.events)
 assert.equal(timed.kind,'decision')
 assert.equal(angles13(timed).some(a=>a[0]==='victim'),false)
 assert.equal(clipSpeed13(timed,timed.last-2),1)
 assert.match(call13(s).text,/蓝队获胜/)
 s.winner='draw';s.events=[kill(431,0,1),kill(431,1,0)];s.p.forEach(a=>a.life=0)
 const draw=ending13(s,s.events)
 assert.equal(draw.kind,'decision')
 assert.equal(clipLens13(s,draw,'director').mode,'wide')
 assert.equal(verdict13(s),'平局')
 s.winner='boss';s.p[2].life=7
 const crash=ending13(s,[{tick:431,actor:1,target:1,type:'crash',detail:'触地'}])
 assert.equal(crash.kind,'crash')
 assert.equal(clipLens13(s,crash,'victim').focus,2)
 s.winner='boss';s.p[0].life=0
 const late=ending13(s,[kill(300,1,0),kill(431,0,1)])
 assert.equal(clipLens13(s,late,'director').focus,2)
 assert.equal(clipLens13(s,late,'pilot').focus,2)
 assert.ok(angles13(late).every(([angle])=>!['pair','pilot'].includes(angle)))
 s.tick=s.config.limit;s.p[1].life=5
 assert.equal(ending13(s,[kill(s.tick,1,0)]).kind,'decision')
 const ace=engine.createRaid(setup(2,0));ace.tick=302;ace.winner='boss';ace.reason='时间耗尽'
 assert.equal(verdict13(ace),'余烬获胜')
 assert.equal(ending13(ace,[]).kind,'decision')
})

test('R13 导播 · 由末帧接触编号决定弹道镜头，错过的另一发不可顶替',()=>{
 const s=engine.createRaid(setup())
 s.tick=1074;s.winner='team';s.p[0].life=0
 s.contacts=[{id:88,owner:1,target:0,card:'swift',kind:'chaser',power:8,part:'hull'}]
 const e=ending13(s,[kill(s.tick)])
 assert.equal(e.projectile,88)
 assert.equal(ending13({...s,contacts:[...s.contacts,{...s.contacts[0],id:89}]},[kill(s.tick)]).projectile,undefined)
 assert.equal(angles13(e).some(v=>v[0]==='round'),true)
 assert.deepEqual([e.first,e.tick-60,e.tick-16].map(t=>clipSpeed13(e,t)),[1,.5,.25])
 s.tick-=112;s.winner=null;s.p[0].life=8
 s.projectiles=[{id:77,owner:1,target:0,card:'swift',kind:'chaser'}]
 assert.equal(clipLens13(s,e,'round').mode,'track')
 s.projectiles.push({...s.projectiles[0],id:88})
 assert.equal(clipLens13(s,e,'round').projectile,88)
 assert.equal(clipLens13(s,e,'director').projectile,88)
 s.tick=e.tick-18
 assert.equal(clipLens13(s,e,'director').focus,0)
})

test('R13 导播 · 聚合连射与时间邻近的事件，精选连播按时间顺序且片段没有重叠',()=>{
 const s=engine.createRaid(setup(2,1))
 s.tick=1440;s.winner='team';s.p[0].life=0
 const events=[launch(1),launch(2),launch(3),launch(521),kill(901,0,2),kill(1440)]
 const marks=picks13(s,events)
 assert.deepEqual(marks.map(b=>b.tick),[1,901,1440])
 const list=playlist13(marks,ending13(s,events))
 assert.ok(list.at(-1).terminal)
 for(const [i,b] of list.entries()){
   assert.ok(b.first>=0&&b.last<=s.tick&&b.tick<=b.last)
   if(i)assert.ok(list[i-1].last<b.first)
 }
})

test('R13 解说 · 不提前揭晓结果，识别误击与战况，倒回不会续播未来句子',()=>{
 const s=engine.createRaid(setup(2,2)),talk=new Commentary13()
 s.tick=7;talk.observe(s)
 assert.equal(talk.line(7).topic,'开场')
 s.tick=235;s.events=[launch(s.tick)];talk.observe(s)
 assert.match(talk.line(235).text,/青隼/)
 s.tick++;s.events=[kill(s.tick,1,2)];talk.observe(s)
 assert.match(talk.line(236).text,/误击/)
 assert.doesNotMatch(talk.line(236).text,/获胜|平局/)
 s.tick=80;s.events=[];talk.observe(s)
 assert.equal(talk.line(80).topic,'开场')
 s.tick=1100;s.winner='draw';s.reason='双方全灭';talk.observe(s)
 assert.match(talk.line(1100).text,/平局/)
})

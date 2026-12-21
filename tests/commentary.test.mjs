import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clone,create,HZ} from '../src/core.ts'
import {availableThrust} from '../src/damage.ts'
import {evidence,callMatch} from '../src/commentary.ts'
import {Announcer,localVoices} from '../src/announcer.ts'

const names=['试飞甲','试飞乙']
function film(length){
  const frame=create(false,74)
  return Array.from({length},(_,tick)=>{
    const s=clone(frame)
    for(const p of s.p)p.realistic=true
    return {...s,tick}
  })
}

test('发射诱饵不宣布成功，一轮导弹全部脱靶且有实际规避记录才解说',()=>{
  const frames=film(50),s=frames[49]
  s.p[0].flares--
  assert.ok(!evidence(frames,0,names).some(e=>e.topic==='规避'))
  s.p[0].evadeAge=0;s.p[0].evadeKind=2
  frames[48].p[0].evadeAge=1
  s.p[1].flight=1
  assert.ok(!evidence(frames,0,names).some(e=>e.topic==='规避'))
  s.p[1].flight=0;s.p[1].waveHits=1
  assert.ok(!evidence(frames,0,names).some(e=>e.topic==='规避'))
  s.p[1].waveHits=0
  s.p[1].salvo=1
  assert.ok(!evidence(frames,0,names).some(e=>e.topic==='规避'))
  s.p[1].salvo=0
  assert.match(evidence(frames,0,names).at(-1).text,/试飞甲的诱饵奏效/)
})

test('新弹离架时不延用上一轮规避解说，精编与原速分别计算可读时间',()=>{
  const frames=film(1180)
  const call=()=>callMatch(frames,0,names,new Float32Array(frames.length).fill(1))
  for(const i of [0,1])for(const s of frames.slice(779+i))s.p[i].dodges=1
  const old=call().full.find(line=>line.topic==='规避')
  assert.equal(old.tick,780)
  assert.ok(old.stop>822)
  frames[822].projectiles=[{owner:1,kind:'chaser',card:'twin',born:822,beat:1}]
  frames[844].projectiles=[{owner:1,kind:'chaser',card:'twin',born:844,beat:2}]
  const script=call()
  for(const cut of [script.edited,script.full]){
    assert.ok(!cut.some(c=>c.topic==='规避'&&c.stop>822))
    assert.ok(cut.some(c=>c.topic==='发射'&&c.tick===822))
  }
  const slow=callMatch(frames,0,names,new Float32Array(frames.length).fill(1).fill(.2,780,822))
  assert.ok(slow.edited.some(c=>c.topic==='规避'&&c.stop<=822))
  assert.deepEqual(slow.full,script.full)
})

test('仅在真实部件伤势跨过门槛后复核当前推力，旧的命中记录与经典模式不生成解说',()=>{
  const frames=film(10+HZ+2)
  frames[10].strikes={0:{tick:10,loss:1,gun:true,part:'engine'}}
  for(const s of frames.slice(10))s.p[1].engine=.5
  frames[10+HZ].p[1].engine=.75
  const calls=()=>evidence(frames,0,names).filter(e=>e.text.includes('可用推力'))
  assert.equal(calls().length,1)
  assert.equal(calls()[0].tick,10+HZ)
  assert.ok(calls()[0].text.includes(availableThrust(frames[10+HZ].p[1])+'%'))
  frames[10+HZ].p[1].realistic=false
  assert.equal(calls().length,0)
  frames[10+HZ].p[1].realistic=true
  frames[10].strikes[0].tick=9
  assert.equal(calls().length,0)
})

test('截断的录像不重报开场或先前离架的导弹，判罚和撞机不编造最后一击',()=>{
  const frames=film(450)
  const from=150
  frames.fill(undefined,0,from)
  frames[from+1].projectiles=[{kind:'chaser',born:12,owner:1}]
  const last=frames.at(-1)
  const script=()=>callMatch(frames,from,names,new Float32Array(frames.length).fill(1))
  assert.equal(script().closing,undefined)
  assert.ok(!script().edited.some(e=>e.topic==='发射'||e.topic==='开场'))
  last.strikes={1:{tick:last.tick-1,fatal:true}}
  last.winner=1;last.reason='空中相撞'
  assert.match(script().closing.text,/相撞/)
  last.court={verdict:'forfeit'}
  assert.match(script().closing.text,/判罚/)
  const zero=callMatch([{...last,tick:0}],0,names,new Float32Array([1]))
  assert.equal(zero.edited.length,0)
  assert.doesNotMatch(zero.closing.text,/击毁|反超|最后一击/)
})

test('解说区分全程无损与近分停火，单方命中也能触发加时',()=>{
  function phrase(t,life,last,extra=false){
    const frames=film(2)
    for(const [i,s] of frames.entries()){
      s.tick=t-1+i
      s.p[0].life=life
      s.court={last,end:(extra&&i?180:150)*HZ,verdict:'flying'}
    }
    const reel=[]
    reel[t-1]=frames[0];reel[t]=frames[1]
    return evidence(reel,t-1,names).find(x=>x.topic===(extra?'加时':'局势')).text
  }
  assert.match(phrase(140*HZ,100,[0,0]),/拿不到分/)
  assert.match(phrase(140*HZ,96,[0,0]),/各拿一分/)
  assert.match(phrase(140*HZ,96,[0,135*HZ]),/会进加时/)
  const call=phrase(150*HZ,96,[0,135*HZ],true)
  assert.match(call,/加时三十秒/);assert.doesNotMatch(call,/双方都有命中/)
})

test('加时耗尽按机况结算时不报击毁，平局不宣布胜者',()=>{
  const last=film(1)[0]
  last.winner=0;last.p[1].life=64
  last.court={verdict:'extra'}
  const closing=()=>callMatch([last],0,names,new Float32Array([1])).closing.text
  assert.match(closing(),/加时结束.*试飞甲.*剩余机况/)
  assert.doesNotMatch(closing(),/绝杀|最后一击/)
  last.p[0].life=64;last.winner=2;last.reason='加时结束，按剩余机况判定'
  assert.match(closing(),/战平/)
  assert.doesNotMatch(closing(),/获胜|取胜|最后一击/)
})

test('语音只使用本机中文，跨帧不重复，拖到半句不补播，取消的旧回调不会关闭下一句',t=>{
  const spoken=[],errors=[]
  let cancelled=0
  const before=globalThis.SpeechSynthesisUtterance
  t.after(()=>{if(before)globalThis.SpeechSynthesisUtterance=before;else delete globalThis.SpeechSynthesisUtterance})
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  const local={lang:'zh-CN',localService:true},online={lang:'zh-CN',localService:false}
  assert.deepEqual(localVoices([online,local,{lang:'en-US',localService:true}]),[local])
  const player=new Announcer({cancel(){cancelled++},speak(u){spoken.push(u)}},()=>errors.push('error'))
  const a={text:'可用推力只剩60%。'},b={text:'双方进入加时。'}
  player.play(a,online,40,true);player.play(a,local,0,true)
  assert.equal(spoken.length,0)
  player.play(a,local,42,true);player.play(a,local,42,true)
  assert.equal(spoken.length,1);assert.equal(spoken[0].volume,.42)
  assert.match(spoken[0].text,/百分之60/)
  player.stop()
  player.play(a,local,42,true);player.play(b,local,42,false);player.play(b,local,42,true)
  assert.equal(spoken.length,1)
  player.stop(true);player.play(b,local,42,true)
  assert.equal(spoken.length,2);assert.equal(cancelled,1)
  spoken[0].onerror()
  assert.equal(errors.length,0)
  spoken[1].onerror()
  assert.equal(errors.length,1)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {create,step,clone} from '../src/core.ts'
import {matchSetup,guns} from '../src/catalog.ts'
import {effectBank,effectSample,effectRate,impactEvents} from '../src/impactAudio.ts'
import {RotarySound,gunCues,shotGroup,departureCues} from '../src/weaponMix.ts'
import {stageText} from '../src/duelHud.ts'
import {beginGroup,rampLength} from '../src/armament.ts'

const trial=(gun='stream',pack='PPM')=>create(false,17,matchSetup(new URLSearchParams({gun,pack})))
test('后台音效清单覆盖全部变体，机械循环首尾连续，各层可重建',()=>{
  const entries=new Set(effectBank.map(e=>e.key))
  assert.equal(entries.size,effectBank.length)
  for(const {kind,take,key} of effectBank){
    const x=effectSample(kind,take)
    assert.equal(key,kind+take)
    assert.ok(x.every(v=>Number.isFinite(v)&&Math.abs(v)<.68))
    if(kind==='rotary'){
      assert.ok(x.length>effectRate)
      assert.ok(Math.abs(x[0]-x.at(-1))<1e-5)
    }else assert.ok(Math.abs(x[0])+Math.abs(x.at(-1))<.0002,key)
    if(!take)assert.deepEqual(x,effectSample(kind,0))
  }
})

test('音效按实际发出的重炮和弹仓读取，丢帧不改变声源，跳帧不追播',()=>{
  const s=trial('heavy'),history=[clone(s)]
  step(s,[{fire:true},{}]);history.push(clone(s))
  step(s,[{pod:false},{}]);history.push(clone(s))
  const before=clone(s)
  assert.equal(s.p[0].gun,'heavy')
  assert.deepEqual(shotGroup(s,0,0,0,false,history).map(x=>x.kind),['heavy','bloom','eject','pod','pod'])
  assert.deepEqual(shotGroup(s,0,2,0,true,history),[])
  s.tick=27
  assert.deepEqual(shotGroup(s,0,0,0,true,history),[])
  s.tick=2
  assert.deepEqual(before,s)
  const impulse=impactEvents('heavy',1,2,1)[0]
  assert.deepEqual(gunCues('heavy',guns.heavy.damage,impulse,true).map(c=>c.kind),['heavy','bloom','eject'])
  const wings=gunCues('pod',0,impulse,false)
  assert.ok(wings[0].pan*wings[1].pan<0&&wings[0].take!==wings[1].take)
  assert.ok(wings[1].delay>wings[0].delay)
})

test('流光等待有效开火，整轮使用一个持续声源，松手与暂停都能收住',()=>{
  const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(v){this.value=v}})
  const starts=[],ends=[],ctx={
    currentTime:0,createBufferSource:()=>({connect(node){return node},playbackRate:param(),start(t){starts.push(t)},stop(t){ends.push(t)}}),
    createGain:()=>({connect(){},gain:param()})
  }
  const a=trial().p[0],rotary=new RotarySound()
  const run=(tick,fired)=>{ctx.currentTime=tick/60;return rotary.update(ctx,{},()=>({}),a,tick,fired,false)}
  a.spinUp=1;run(1,false)
  assert.equal(starts.length,0)
  run(2,true)
  const cold=rotary.voice.source.playbackRate.value
  for(let i=3;i<40;i++){a.spinUp=Math.min(i,rampLength);run(i,i%2===0)}
  assert.equal(starts.length,1)
  assert.ok(rotary.voice.source.playbackRate.value>cold)
  a.spinUp--
  assert.ok(run(40,false)>.9)
  assert.equal(run(41,false),0)
  a.overheat=50
  run(42,false)
  assert.equal(ends.length,1)
  rotary.stop(.7)
  assert.ok(ends.at(-1)<.73)
  run(43,true);assert.equal(starts.length,1)
})
test('叠羽两次声像对开，岩鹰有独立低频，不能预报还没发生的命中',()=>{
  const s=trial('classic','DD')
  beginGroup(s,0)
  const a=s.p[0],first=departureCues(a,0,false)
  assert.equal(stageText(s,0),'叠羽 · 首枚离架')
  while(a.salvo)step(s,[{},{}])
  const last=departureCues(a,1,false)
  assert.ok(first[0].pan*last[0].pan<0)
  assert.equal(stageText(s,0),'叠羽 · 次枚在途')
  assert.ok(departureCues({...a,missile:'comet'},0,true).some(x=>x.kind==='bloom'))
})

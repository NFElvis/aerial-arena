import test from 'node:test'
import assert from 'node:assert/strict'
import {effectBank,effectRate,effectSample} from '../src/impactAudio.ts'
import {launchCues} from '../src/weaponMix.ts'
import {runs} from '../src/e6/weapons.ts'
import {strikeCues} from '../src/strikeAudio.ts'

// Broad bands are deliberately approximate. This catches an accidental
// swap between a muzzle report, a sustained motor and a feedback cue.
function profile(samples){
  let power=0,mean=0,low=0,top=0,bass=0,air=0
  for(const x of samples){
    power+=x*x;mean+=x
    low+=.04*(x-low);top+=.32*(x-top)
    bass+=low*low;air+=(x-top)**2
  }
  const correlation=hz=>{
    const lag=Math.round(effectRate/hz)
    return samples.subarray(lag).reduce((n,x,i)=>n+x*samples[i],0)/power
  }
  return {rms:Math.sqrt(power/samples.length),offset:mean/samples.length,
    bass:bass/power,air:air/power,pulse:correlation(66),octave:correlation(132)}
}

test('流光连续声有低频压力脉冲，星弦不复用转膛节奏，循环接缝连续',()=>{
  const bed=effectSample('rotary',0),beam=effectSample('beam',0)
  const roar=profile(bed),arc=profile(beam)
  assert.ok(roar.pulse>.25&&roar.pulse<.75)
  assert.ok(roar.pulse>roar.octave+.2)
  assert.ok(Math.abs(arc.pulse)<.09)
  assert.ok(roar.bass>.36&&roar.air<.11)
  assert.ok(arc.air>roar.air*2&&arc.bass<roar.bass)
  for(const data of [bed,beam]){
    const p=profile(data)
    assert.ok(p.rms>.04&&p.rms<.20&&Math.abs(p.offset)<.001)
    assert.ok(Math.abs(data.at(-1)-data[0])<1e-6)
    // A loop stitched with a silent gap would also have equal end points.
    const end=data.slice(-Math.floor(effectRate*.04))
    assert.ok(profile(end).rms>p.rms*.4)
  }
})

test('首击有材质和距离层，连续命中缩短尾声，座舱受击保留左右和低频震动',()=>{
  const event={part:'port',side:-1,power:3,heavy:false,graze:false}
  const sent=strikeCues(event,2,false,.15,false)
  const felt=strikeCues(event,2,true,.15,true)
  assert.ok(sent.some(e=>e.kind==='fragment')&&!sent.some(e=>e.kind==='frameHit'))
  assert.ok(felt.some(e=>e.kind==='frameHit')&&!felt.some(e=>e.kind==='fragment'))
  for(const cue of felt)assert.ok(cue.pan<0)
  for(const cue of strikeCues({...event,part:'starboard'},2,true,0,true))assert.ok(cue.pan>0)
  const repeated={...event,repeated:true}
  const rapid=strikeCues(repeated,0,false,0,false)
  assert.deepEqual(rapid.map(e=>e.kind),['fragment'])
  assert.deepEqual(strikeCues(repeated,1,true,0,true).map(e=>e.kind),['frameHit'])
  assert.ok(strikeCues({...repeated,heavy:true},1,true,0,true).some(e=>e.kind==='shock'))
  assert.ok(!strikeCues({...event,heavy:true,graze:true},2,true,0,true).some(e=>e.kind==='shock'))
  for(let i=0;i<4;i++){
    const frame=effectSample('frameHit',i),fragment=effectSample('fragment',i)
    assert.ok(profile(frame).bass>profile(fragment).bass)
    assert.ok(fragment.length<effectRate*.11&&frame.length>fragment.length)
  }
})

test('六种导弹从离架到点火分别发声，叠羽两侧分开，未点火或倒带不播发动机',()=>{
  const bank=new Set(effectBank.map(e=>e.key)),identities=new Set()
  for(const [card,{ignition}] of Object.entries(runs)){
    const sample=age=>{
      const p={kind:'chaser',born:23,card,lane:0,beat:1,owner:0,engineOn:age>=ignition}
      return {tick:p.born+age,projectiles:card==='twin'?[p,{...p,lane:1,beat:2}]:[p]}
    }
    const split=sample(0),start=sample(ignition)
    const release=launchCues(split,0,split.tick-1,false)
    const lit=launchCues(start,0,start.tick-1,false)
    assert.ok(release.length>=2&&release.every(c=>['eject','release'].includes(c.kind)))
    assert.ok(lit.length>0&&lit.every(c=>['plume','rush','bloom'].includes(c.kind)))
    for(const c of [...release,...lit]){
      assert.ok(bank.has(c.kind+c.take))
      assert.ok(Math.abs(c.pan)<1&&c.level>0&&c.level<1.35&&c.delay>=0&&c.delay<.1)
    }
    if(card==='twin'){
      assert.equal(lit.length,2)
      assert.ok(lit[0].pan*lit[1].pan<0&&lit[0].delay<lit[1].delay)
    }
    const cold=structuredClone(start)
    cold.projectiles.forEach(p=>p.engineOn=false)
    assert.deepEqual(launchCues(cold,0,cold.tick-1,false),[])
    assert.deepEqual(launchCues(start,0,start.tick+1,false),[])
    identities.add(JSON.stringify(lit))
  }
  assert.equal(identities.size,6)
})

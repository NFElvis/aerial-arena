import test from 'node:test'
import assert from 'node:assert/strict'

// Mirrors the release define in this isolated Node test process. The old
// mode is still selected explicitly for the paired input measurements.
globalThis.R13_EDITION=true
const {motion13}=await import('../../src/skyEdition.ts')
delete globalThis.R13_EDITION
const {trackPass,cases,suite}=await import('../../tools/raid/motion-lab.mjs')
const {drawSky}=await import('../../src/skyView.ts')
const {turnHint}=await import('../../src/mouseHud.ts')
const {jetIds}=await import('../../src/fleet.ts')

test('R13 · 连续斜扫时避免水平跟瞄与空间追击反复争夺坡度',()=>{
  assert.ok(motion13)
  for(const side of [-1,1]){
    const flight={jet:'raven',v:158,h:17,w:-12,pitch:34,bank:72,side}
    const prior=trackPass(flight,false)
    const next=trackPass(flight)
    assert.ok(prior.reversals>=6&&prior.extra>120,JSON.stringify(prior))
    assert.ok(next.reversals===0&&next.extra<1&&next.meanError<.25,JSON.stringify(next))
    assert.equal(next.stalled,0)
    assert.deepEqual(next,trackPass(flight,true))
  }
})

test('R13 · 五机高坡度跟瞄、斜向下压、连续水平扫线与快慢采样',()=>{
  const {level,climb,slash}=cases()
  for(const jet of jetIds){
    const banked=climb.filter(t=>t.jet===jet&&t.v===158&&t.h===17&&t.w<0)
    const descending=slash.filter(t=>t.jet===jet&&t.v===213&&t.w<0&&t.h<=13)
    const {old,current}=suite([...banked,...descending])
    assert.ok(old.oscillating>0)
    assert.equal(current.oscillating,0,jet)
    assert.ok(current.extra[2]<35,jet)
    assert.ok(current.meanError[0]<old.meanError[0],jet)
    const horizontal=suite(level.filter(t=>t.jet===jet))
    assert.equal(horizontal.current.oscillating,0)
    assert.ok(horizontal.current.meanError[0]<horizontal.old.meanError[0]+.015)
    assert.ok(horizontal.current.extra[2]<2)
  }
})

test('R13 · 远向白圈与旧式窗口指向均无角度文字，保留尖角和返航状态',()=>{
  let depth=0,arcs=0
  const words=[],arrows=[],layout={w:1920,h:1080,unit:1,compact:false}
  const ctx=new Proxy({
    save(){depth++},restore(){depth--},arc(){arcs++},
    rotate(value){arrows.push(value)},fillText(text){words.push(text)},
    measureText(){return {width:48}}
  },{get:(o,k)=>o[k]??(()=>{})})
  const mark={x:1650,y:665,back:false,arc:2.4,dir:.7,auto:false}
  const nose={x:320,y:460,back:true}
  drawSky(ctx,mark,nose,layout)
  drawSky(ctx,{...mark,arc:.8,dir:-.2},nose,layout)
  turnHint(ctx,146,1650,665,layout)
  assert.equal(arcs,8)
  assert.deepEqual(arrows,[.7,-.2])
  assert.deepEqual(words,[])
  drawSky(ctx,{...mark,auto:true},nose,layout)
  assert.deepEqual(words,['返航中'])
  assert.equal(depth,0)
})

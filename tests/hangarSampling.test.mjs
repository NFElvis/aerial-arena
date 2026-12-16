import test from 'node:test'
import assert from 'node:assert/strict'
import {HangarSampling} from '../src/hangarSampling.ts'

function renderer(){
  const copies=[],draws=[]
  return {
    copies,draws,autoClear:true,
    render(mesh){
      assert.equal(this.autoClear,false)
      const u=mesh.material.uniforms
      draws.push(u.weight?.value??0)
    },
    copyFramebufferToTexture(texture){copies.push(texture)}
  }
}
const offset=(s,w=1920,h=1080)=>{
  const p=new Array(16).fill(0)
  s.offset(p,w,h)
  return [p[8]*w/2,p[9]*h/2]
}

test('静止后只补四个子像素采样，偏移互相抵消，菜单重绘不会额外采样',()=>{
  const r=renderer(),s=new HangarSampling()
  assert.ok(s.begin(true,true))
  assert.deepEqual(offset(s),[0,0])
  assert.ok(s.finish(r,1920,1080))
  const xy=[0,0]
  for(let i=1;i<=4;i++){
    assert.ok(s.begin(false,true))
    assert.ok(s.refining)
    const shift=offset(s)
    for(const k of [0,1]){
      assert.ok(Math.abs(shift[k])>0&&Math.abs(shift[k])<.5)
      xy[k]+=shift[k]
    }
    assert.equal(s.finish(r,1920,1080),i<4)
    assert.equal(r.autoClear,true)
  }
  assert.deepEqual(xy,[0,0])
  assert.deepEqual(r.draws,[0,.5,2/3,.75,.8])
  assert.equal(new Set(r.copies).size,1)
  assert.equal(r.copies.length,4)
  assert.ok(!s.begin(false,true))
  assert.ok(!s.begin(false,true))
})

test('恢复操控、换机与调整渲染尺寸立即中断补样，旧视角不会带进新帧',()=>{
  const r=renderer(),s=new HangarSampling()
  s.begin(true,true);s.finish(r,1920,1080)
  s.begin(false,true);s.finish(r,1920,1080)
  assert.ok(s.refining)
  assert.ok(s.begin(true,false))
  assert.equal(s.refining,false)
  assert.deepEqual(offset(s),[0,0])
  assert.ok(!s.begin(false,false))
  let disposed=0
  r.copies[0].addEventListener('dispose',()=>disposed++)
  for(let i=0;i<10;i++){
    assert.ok(s.begin(true,true))
    assert.deepEqual(offset(s),[0,0])
    s.finish(r,960,540)
    assert.equal(r.draws.at(-1),0)
  }
  assert.equal(disposed,1)
  assert.equal(new Set(r.copies).size,2)
  assert.equal(r.copies.at(-1).image.width,960)
})

test('补样只改自身的清屏状态，渲染报错后也会恢复',()=>{
  const s=new HangarSampling(),r=renderer()
  r.render=()=>{throw Error('context interrupted')}
  s.begin(true,true)
  assert.throws(()=>s.finish(r,800,600),/interrupted/)
  assert.equal(r.autoClear,true)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {flightSight,steering} from '../src/flightInstruments.ts'
import {combinerNose} from '../src/combinerHud.ts'
import {hudLayout} from '../src/hudCanvas.ts'

// Measure the actual paths in CSS pixels, independent of device scale.
function capture(){
  const lines=[],rings=[],stack=[]
  let x=0,y=0,u=1
  const g={
    globalAlpha:1,beginPath(){},stroke(){},fill(){},
    save(){stack.push([x,y,u,this.globalAlpha])},
    restore(){[x,y,u,this.globalAlpha]=stack.pop()},
    translate(dx,dy){x+=dx*u;y+=dy*u},
    scale(a,b){assert.equal(a,b);u*=a},
    moveTo(i,j){lines.push([x+i*u,y+j*u])},
    lineTo(i,j){lines.push([x+i*u,y+j*u])},
    arc(i,j,r){rings.push({x:x+i*u,y:y+j*u,r:r*u,opacity:this.globalAlpha})}
  }
  return {g,lines,rings}
}

test('机头点保持投影位置，手机、追尾与座舱的短线不覆盖中心',()=>{
  for(const [w,h] of [[390,844],[844,390],[1280,720],[1920,1080],[3840,2160]]){
    for(const seat of [false,true]){
      const {g,lines,rings}=capture(),l=hudLayout(w,h)
      const x=w*.5+.25,y=h*.41
      if(seat)combinerNose(g,x,y,'white',h/590)
      else flightSight(g,x,y,'white',l)
      assert.equal(rings.length,1)
      assert.equal(rings[0].x,x);assert.equal(rings[0].y,y)
      assert.equal(lines.length,6)
      const arms=lines.map(([i,j])=>Math.hypot(i-x,j-y))
      assert.ok(Math.min(...arms)>6&&Math.max(...arms)<25)
      assert.ok(Math.max(...arms)>17)
    }
  }
})
test('白圈在准星正中、轻微偏移和大幅转弯时都完整可见，尺寸与亮度恒定',()=>{
  for(const [w,h] of [[1280,720],[844,390],[1920,1080],[3840,2160]]){
    const l=hudLayout(w,h)
    const {g,lines}=capture()
    flightSight(g,0,0,'white',l)
    let radius
    for(const d of [0,.5,1,3,8,14,21,65,220]){
      const {g,rings}=capture()
      steering(g,w/2+d,h/2,l)
      assert.equal(g.globalAlpha,1)
      assert.equal(rings.length,4)
      radius??=rings[0].r
      for(const p of rings){
        assert.equal(p.x,w/2+d);assert.equal(p.y,h/2)
        assert.equal(p.r,radius);assert.equal(p.opacity,1)
      }
    }
    assert.ok(radius>=11&&radius<16)
    assert.ok(radius<Math.max(...lines.map(([x])=>x)))
  }
})

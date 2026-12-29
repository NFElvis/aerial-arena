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
      assert.ok(Math.min(...arms)>4&&Math.max(...arms)<17)
      assert.ok(Math.max(...arms)>11)
    }
  }
})
test('指向圈与机头重合时不重复绘制，分开后渐显且位置不漂',()=>{
  const l=hudLayout(1280,720)
  let last=0
  for(let d=0;d<=22;d++){
    const {g,rings}=capture()
    steering(g,640+d,300,d,l)
    assert.equal(g.globalAlpha,1)
    if(d===0)assert.equal(rings.length,0)
    if(d>=12)assert.equal(rings.length,4)
    const alpha=rings[0]?.opacity??0
    assert.ok(alpha>=last&&alpha-last<.18)
    last=alpha
    for(const p of rings)assert.ok(p.x===640+d&&p.y===300&&p.r<=10)
  }
})

test('咬尾时推迟白圈显现，离开目标后仍指向原鼠标位置',()=>{
  for(const d of [8,14,21]){
    const {g,rings}=capture()
    steering(g,640+d,300,d,hudLayout(1280,720),true)
    if(d===8)assert.equal(rings.length,0)
    else{
      assert.equal(rings.length,4)
      assert.equal(rings[0].x,640+d)
      if(d===14)assert.ok(rings[0].opacity>.4&&rings[0].opacity<.65)
      else assert.equal(rings[0].opacity,1)
    }
  }
})

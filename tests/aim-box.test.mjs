import test from 'node:test'
import assert from 'node:assert/strict'
import {Hud} from '../src/hud.ts'
import {create} from '../src/core.ts'
import {defaults,legends} from '../src/bindings.ts'
import {missiles} from '../src/e8/weapons.ts'

// Count the four stroked elbows around the projected aircraft. The smaller
// lead cue, the stick circle, lock arcs and the label line do not qualify.
function paint({centerLead=false,dx=0,dy=0,lock=0,assist=true,visible=true,hidden=false,
  watch=false,replay=false,frame=true,gun='classic',pods=false,reloading=false}={}){
  const blue={jet:'falcon',gun,missile:'standard',pack:pods?'PPMMMSSB':'MMMMSSLB'}
  const s=create(false,31,{physics:'realistic',map:'coast',blue}),[a,b]=s.p
  Object.assign(a,{flightModel:'E8',x:0,y:1500,z:0,yaw:0,pitch:0,bank:0,manual:false,
    mouseAim:true,gunAssist:assist,podLinked:pods,spareReload:reloading?60:0,lock})
  Object.assign(b,{flightModel:'E8',x:0,y:1500,z:-520,vx:58,vy:0,vz:-190})
  const nose={x:640,y:318,back:false},target={...nose,x:nose.x+dx,y:nose.y+dy}
  const view={width:1280,height:720,glance:false,rivalVisible:visible,goal:target,
    project:p=>Math.abs(p.z-b.z)<.01?target:centerLead?nose:{...nose,x:nose.x+p.x*.65}}
  const corners=new Set(),stack=[],gradient=()=>({addColorStop(){}})
  const dots=[],primaryDots=[]
  let x=0,y=0,angle=0,part=[],paths=[],arcs=[],lead=false,ring=false
  const point=(u,v)=>[x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)]
  const ctx=new Proxy({
    globalAlpha:1,createLinearGradient:gradient,createRadialGradient:gradient,
    save(){stack.push([x,y,angle,this.globalAlpha])},
    restore(){[x,y,angle,this.globalAlpha]=stack.pop()},
    translate(u,v){[x,y]=point(u,v)},rotate(t){angle+=t},
    beginPath(){paths=[];part=[];arcs=[]},
    arc(u,v,r){arcs.push({center:point(u,v),r})},
    fill(){
      if(this.globalAlpha<=0||arcs.length!==1)return
      if(this.fillStyle==='#ffc184')dots.push(arcs[0].center)
      if(this.fillStyle==='#fff4d6')primaryDots.push(arcs[0].center)
    },
    moveTo(u,v){part=[point(u,v)];paths.push(part)},
    lineTo(u,v){part.push(point(u,v))},
    stroke(){
      if(this.globalAlpha<=0)return
      if(this.strokeStyle==='#ffd17d'&&paths.length===4)lead=true
      if(arcs.length===4&&arcs.every(({center:[cx,cy],r})=>
        r>5&&Math.hypot(cx-target.x,cy-target.y)<.1))ring=true
      for(const path of paths){
        if(path.length!==3)continue
        const [[ax,ay],[cx,cy],[bx,by]]=path
        const rx=cx-target.x,ry=cy-target.y
        if(Math.min(Math.abs(rx),Math.abs(ry))<13||Math.max(Math.abs(rx),Math.abs(ry))>50)continue
        if(Math.abs(Math.abs(rx)-Math.abs(ry))>.1)continue
        if(Math.min(Math.hypot(ax-cx,ay-cy),Math.hypot(bx-cx,by-cy))<2)continue
        if(Math.abs((ax-cx)*(bx-cx)+(ay-cy)*(by-cy))>.1)continue
        corners.add(Math.sign(rx)+','+Math.sign(ry))
      }
    }
  },{get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>ctx},legends(defaults()))
  hud.review.frame=frame
  hud.draw(s,view,0,0,['隼影','逐电'],watch,replay,hidden,[],0,false)
  return {corners:corners.size,lead,ring,dots,primaryDots}
}
const draw=options=>paint(options).corners

test('E8 · 鼠标咬尾时，对准、微偏及锁定都保留敌机四角框',()=>{
  for(const assist of [true,false])for(const lock of [0,12,missiles.standard.lock]){
    for(const [dx,dy] of [[0,0],[6,-3],[-8,4],[58,24]]){
      const options={dx,dy,lock,assist}
      assert.equal(draw(options),4,JSON.stringify(options))
    }
  }
})

test('E8 · 打开预瞄时提前量与机头重合也保留预瞄框',()=>{
  for(const assist of [false,true])for(const visible of [false,true]){
    const result=paint({centerLead:true,assist,visible,lock:missiles.standard.lock})
    assert.equal(result.lead,assist&&visible)
  }
})

test('E8 · 星弦无需主武器预瞄框或提前点，敌机四角与鼠标指向圈保留',()=>{
  for(const centerLead of [false,true])for(const dx of [0,58]){
    const options={centerLead,dx,lock:missiles.standard.lock}
    const laser=paint({...options,gun:'laser'})
    assert.equal(laser.corners,4)
    assert.ok(laser.ring)
    assert.equal(laser.lead,false)
    assert.deepEqual(laser.primaryDots,[])
    assert.deepEqual(laser.dots,[])
    const cannon=paint({...options,gun:'classic'})
    assert.ok(cannon.lead&&cannon.ring)
    assert.equal(cannon.primaryDots.length,1)
  }
})

test('E8 · 星弦联动双岚只显示吊舱两枚独立提前点，装填、失去目视和关闭预瞄时不残留',()=>{
  const options={gun:'laser',pods:true,dx:7}
  const laser=paint(options)
  assert.equal(laser.lead,false)
  assert.deepEqual(laser.primaryDots,[])
  assert.equal(laser.corners,4)
  assert.ok(laser.ring)
  assert.equal(laser.dots.length,2)
  assert.notDeepEqual(laser.dots[0],laser.dots[1])
  // Changing the centre gun does not alter the two wing solutions.
  const cannon=paint({...options,gun:'classic'})
  assert.ok(cannon.lead)
  assert.deepEqual(laser.dots,cannon.dots)
  for(const change of [{assist:false},{reloading:true},{visible:false},{hidden:true}]){
    const result=paint({...options,...change})
    assert.deepEqual(result.dots,[])
    assert.equal(result.lead,false)
    assert.deepEqual(result.primaryDots,[])
  }
})

test('E8 · 隐藏界面、失去目视或关闭观战目标框后，不残留四角',()=>{
  for(const dx of [0,7,58]){
    const options={dx,lock:missiles.standard.lock}
    assert.equal(draw({...options,hidden:true}),0)
    assert.equal(draw({...options,visible:false}),0)
    for(const replay of [false,true]){
      const review={...options,watch:true,replay}
      assert.equal(draw({...review,frame:false}),0)
      assert.equal(draw({...review,visible:false}),0)
      assert.equal(draw({...review,hidden:true}),0)
      assert.equal(draw({...review,dx:58}),4)
    }
  }
})

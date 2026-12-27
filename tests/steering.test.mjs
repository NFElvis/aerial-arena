import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {ahead,angle,clone,create,position,step} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {chase} from '../src/chase.ts'
import {SkyCursor,steeringCue,pointerBank} from '../src/steering.ts'
import {FlightControls} from '../src/controls.ts'
import {actions,bindingFor,defaults,saveBindings,fromSaved,ids,legends,rebind} from '../src/bindings.ts'

const near=(x,y,epsilon=1e-7)=>assert.ok(Math.abs(x-y)<epsilon,x+' ≠ '+y)

function sight(a,mode,w,h,steady=false){
  const camera=new PerspectiveCamera(56,w/h,.35,48000)
  chase(camera,a,0,Math.max(1,1.34/camera.aspect),steady,mode!==0,mode===6)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const p=position(a).addScaledVector(ahead(a),2000).project(camera)
  return {x:(1+p.x)*w/2,y:(1-p.y)*h/2}
}

test('追尾和机首连续水平大幅甩鼠，五机的横线始终与机头同高，机身不会被带向上或下',()=>{
  for(const jet of jetIds)for(const direction of [-1,1])for(const count of [4,16,32]){
    const s=create(true,0,{blue:{jet}}),a=s.p[0],ctl=new FlightControls()
    a.yaw=direction*-3.11
    let peakBank=0
    for(let i=0;i<182;i++){
      if(i<count)ctl.pointer(a,direction*1200/count,0,900,1,a.cameraBank,false,true,1600)
      step(s,[ctl.steer(a,false,[0,0]),{}])
      peakBank=Math.max(peakBank,Math.abs(a.cameraBank))
      near(a.pitch,0)
      for(const mode of [0,3]){
        const nose=sight(a,mode,1600,900)
        for(const target of [ctl.cursor,undefined]){
          const cue=steeringCue(a,1600,900,mode,false,nose,target)
          near(cue.y,nose.y)
          assert.ok(cue.x>33&&cue.x<1567)
          if(i<count)assert.ok(direction*(cue.x-nose.x)>0)
        }
      }
    }
    assert.ok(peakBank>.17)
    near(angle(a.yaw-ctl.cursor.yaw),0,.002)
  }
})

test('不同宽高、俯角、变焦和灵敏度下指向圈不越界，到边缘后反向一像素立刻响应',()=>{
  for(const [w,h] of [[1600,900],[3440,1440],[1024,768],[450,800],[900,380]]){
    for(const zoom of [0,1])for(const pitch of [-1.02,0,.94])for(const sign of [-1,1]){
      const a=create(true).p[0],d=new SkyCursor()
      Object.assign(a,{pitch,yaw:3.12,zoom,cameraBank:-.3})
      const nose=sight(a,0,w,h),point=()=>steeringCue(a,w,h,0,false,nose,d)
      for(let j=0;j<5;j++)d.move(a,sign*w*3,0,h,2,0,w)
      const edge=point()
      assert.ok(edge.x>24&&edge.x<w-24)
      near(edge.y,nose.y)
      const before=d.yaw
      d.move(a,-sign,0,h,1,0,w)
      const turnPerPixel=Math.min(1.4,1.21*(w*.5)/Math.max(h,340))*(1-.58*zoom)/(w*.5-38)
      assert.ok((edge.x-point().x)*sign>0,'the cue responds to the first pixel')
      if(!pitch)near(angle(d.yaw-before),sign*turnPerPixel)
      if(Math.abs(pitch)>.9)near(point().x,edge.x-sign)
      d.move(a,0,h*10,h,1,0,w)
      assert.ok(point().y<h-22)
      d.move(a,0,-h*10,h,1,0,w)
      assert.ok(point().y>22)
    }
  }
})

test('相同宽高比下，右侧极限指向在 720p 至 4K 保持相同，变焦只缩小可用转角',()=>{
  for(const zoom of [0,.55,1]){
    const a=create(true).p[0]
    a.zoom=zoom
    const angles=[720,900,1080,1440,2160].map(h=>{
      const d=new SkyCursor()
      d.move(a,5000,0,h,1,0,h*16/9)
      return -d.yaw
    })
    for(const theta of angles)near(theta,angles[0])
    near(angles[0],155*Math.PI/180*(1-.58*zoom))
    const reference=new SkyCursor()
    reference.wide=false
    reference.move(a,5000,0,900,1)
    near(-reference.yaw,1.21*8/9*(1-.58*zoom))
  }
})

test('两次模拟步之间可看到最新鼠标指向，斜线的方向和长度匹配手势，显示过程不修改模拟或回放',()=>{
  for(const mode of [0,3,6])for(const steady of [false,true])for(const bank of [0,Math.PI/2,-1.4,Math.PI]){
    const s=create(true),a=s.p[0],d=new SkyCursor()
    Object.assign(a,{pitch:.6,yaw:-3.12,bank,zoom:.45,cameraBank:.29})
    const backup=clone(s),nose=sight(a,mode,1280,720,steady)
    d.move(a,110,-32,720,1.2,pointerBank(a,mode,steady),1280,mode!==0)
    const p=steeringCue(a,1280,720,mode,steady,nose,d)
    near(p.x-nose.x,132)
    near(p.y-nose.y,-38.4)
    assert.deepEqual(s,backup)
    step(s,[d.guide(a),{}])
    const newNose=sight(a,mode,1280,720,steady)
    const live=steeringCue(a,1280,720,mode,steady,newNose,d)
    const replay=steeringCue(a,1280,720,mode,steady,newNose)
    near(live.x,replay.x);near(live.y,replay.y)
  }
})

test('追尾视角侧倾只跟随机身，减少晃动选项可固定地平线',()=>{
  const a=create(true).p[0]
  Object.assign(a,{cameraBank:-.34,bank:-1.24})
  for(const steady of [true,false]){
    const cam=new PerspectiveCamera(56,16/9,.35,48000)
    chase(cam,a,0,1,steady,false,false)
    const right=new Vector3(1,0,0).applyQuaternion(cam.quaternion)
    near(Math.asin(right.y),steady?0:-.34*.62)
  }
})

test('默认飞行按键与观战按键分开，按住两个 Shift 均可加力',()=>{
  const k=defaults()
  const role=(code,watch=false)=>bindingFor(k,code,watch)
  const pilot={KeyW:'dive',KeyS:'pull',KeyA:'bankLeft',KeyD:'bankRight',KeyQ:'yawLeft',KeyE:'yawRight',
    WheelUp:'powerUp',WheelDown:'powerDown',KeyC:'look',
    ShiftRight:'boost',ShiftLeft:'boost',Mouse0:'fire',Mouse2:'zoom'}
  for(const [code,id] of Object.entries(pilot))assert.equal(role(code),id)
  assert.equal(role('KeyC',true),'watchCamera')
  assert.equal(role('Digit2'),undefined)
  assert.equal(role('Digit2',true),'map')
  assert.equal(role('ArrowLeft'),undefined)
  assert.equal(role('ArrowRight'),undefined)
  assert.equal(role('ArrowLeft',true),'back')
  assert.equal(role('ArrowRight',true),'next')
  assert.equal(role('WheelUp',true),undefined)
  for(const id of ids)for(const watch of [false,true]){
    if(!k[id]){assert.equal(id,'rear');assert.equal(role('',watch),undefined);continue}
    const scope=actions[id][2]
    if(scope===2||(scope===3)===watch)assert.equal(role(k[id],watch),id)
  }
})

test('旧翻滚键位失效，其他自定义键保留，方向键可改绑且不影响回放逐帧',()=>{
  const custom={...defaults(),bankLeft:'KeyU',bankRight:'KeyI',look:'KeyO'}
  const keys=fromSaved(JSON.stringify({...custom,layoutVersion:4,flipLeft:'KeyA',flipRight:'KeyD'}))
  assert.deepEqual(keys,custom)
  assert.doesNotMatch(saveBindings(keys),/flipLeft|flipRight/)
  for(const code of ['KeyA','KeyD','ArrowLeft','ArrowRight'])assert.equal(bindingFor(keys,code,false),undefined)
  for(const [arrow,bank,watch] of [['ArrowLeft','bankLeft','back'],['ArrowRight','bankRight','next']]){
    const next=rebind(keys,bank,arrow).map
    assert.equal(bindingFor(next,arrow,false),bank)
    assert.equal(bindingFor(next,arrow,true),watch)
  }
})

test('默认 W/S 只改变俯仰，Q/E 是独立偏航，A/D 只滚转，均保留滚轮所选油门',()=>{
  for(const jet of jetIds)for(const expert of [false,true])for(const sign of [-1,1]){
    for(const [code,axis] of [[sign===1?'KeyS':'KeyW','pitch'],[sign===1?'KeyQ':'KeyE','yaw'],[sign===1?'KeyA':'KeyD','bank']]){
      const s=create(true,0,{blue:{jet}}),a=s.p[0],ctl=new FlightControls()
      for(let i=0;i<6;i++)ctl.wheel(-100)
      const id=bindingFor(defaults(),code,false)
      ctl.down(id,expert)
      for(let i=0;i<24;i++)step(s,[ctl.steer(a,expert,[0,0]),{}])
      near(a.lever,.6)
      assert.ok(a[axis]*sign>.17,code+' '+axis+' '+jet)
      for(const other of ['pitch','bank','yaw'])if(other!==axis)near(a[other],0)
      assert.equal(a.rollTimer,0)
      ctl.keys.delete(id)
      ctl.wheel(100)
      for(let i=0;i<50;i++)step(s,[ctl.steer(a,expert,[0,0]),{}])
      near(a.lever,.5)
    }
  }
})

test('交换键位先生成草稿，跨组冲突和无法交换的滚轮都不会产生重复绑定',()=>{
  const k=defaults(),swap=rebind(k,'dive','KeyS')
  assert.equal(swap.swap,'pull')
  assert.equal(swap.map.pull,'KeyW')
  assert.equal(k.dive,'KeyW')
  assert.equal(bindingFor(swap.map,'KeyW',false),'pull')
  assert.ok(rebind(k,'cockpit','KeyC').error)
  const overview=rebind(k,'map','KeyC')
  assert.equal(overview.swap,'watchCamera')
  assert.equal(bindingFor(overview.map,'KeyC',true),'map')
  assert.equal(bindingFor(overview.map,'KeyC',false),'look')
  assert.ok(rebind(k,'powerUp','KeyW').error)
  assert.ok(rebind(k,'lock','Mouse2').error)
  assert.ok(rebind(k,'pause','Escape').error)
  assert.ok(rebind(k,'look','WheelUp').error)
  const flip=rebind(k,'powerUp','WheelDown')
  assert.equal(flip.swap,'powerDown')
  assert.equal(bindingFor(flip.map,'WheelUp',false),'powerDown')
  const button=rebind(k,'look','Mouse1').map
  assert.equal(bindingFor(button,'Mouse1',false),'look')
  assert.equal(bindingFor(button,'KeyC',false),'centerAim')
  assert.equal(bindingFor(button,'KeyC',true),'watchCamera')
  assert.equal(legends(button).look,'中键')
})

test('保存后可恢复键位，坏数据与冲突配置安全回退，提示与实际操作一致',()=>{
  const k=defaults()
  const next=rebind(k,'dive','KeyI').map
  const saved=fromSaved(JSON.stringify(next))
  assert.deepEqual(saved,next)
  assert.equal(legends(saved).dive,'I')
  assert.equal(bindingFor(saved,'KeyW',false),undefined)
  assert.equal(bindingFor(saved,'KeyI',false),'dive')
  for(const data of ['','bad','null','{"dive":"KeyS"}','{"dive":"Escape"}','{"dive":21}','{"dive":"__proto__"}']){
    assert.deepEqual(fromSaved(data),k)
  }
})
test('旧版 W/S 默认组合迁移一次，新保存的反向布局和其他自定义键保持不变',()=>{
  const old={...defaults(),pull:'KeyW',dive:'KeyS',level:'KeyU'}
  assert.deepEqual(fromSaved(JSON.stringify(old)),{...defaults(),level:'KeyU'})
  assert.deepEqual(fromSaved(saveBindings(old)),old)
  const custom={...old,pull:'ArrowUp',dive:'ArrowDown'}
  assert.deepEqual(fromSaved(JSON.stringify(custom)),custom)
})

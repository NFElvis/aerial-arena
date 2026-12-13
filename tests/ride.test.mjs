import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DepthTexture,Group,PerspectiveCamera,Vector3} from 'three'
import {ahead,position,clone,HZ,EDGE,CEILING,step} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'
import {fleet,jetIds} from '../src/fleet.ts'
import {ground} from '../src/terrain.ts'
import {mountRest,pace,buffet} from '../src/ride.ts'
import {chase,escort} from '../src/chase.ts'
import {interpolate} from '../src/interpolate.ts'
import {speedTour,flightRoute,flyTour} from '../src/tour.ts'
import {Weather} from '../src/weather.ts'
import {WingCloud,cloudStrength} from '../src/wingCloud.ts'
import {Wake} from '../src/airflow.ts'
import {Atmosphere} from '../src/atmosphere.ts'

const {frames}=speedTour({map:'coast',blue:{jet:'volt'}})
const weather=new Weather()
const camera=()=>new PerspectiveCamera(56,16/9,.35,48000)
const plane=i=>frames[i].p[0]
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)

test('航线链接和章节对应，未知参数仍进入常规低空试飞',()=>{
  for(const [name,expected] of [['speed','pull'],['cloud','cloud'],['skim','sea'],['other','sea'],[null,'sea']]){
    const route=flightRoute(name),flight=flyTour(route,{map:'coast'})
    assert.equal(flight.route,name==='other'||!name?'tour':name)
    assert.equal(flight.keys[1],expected)
    assert.equal(flight.keys.length,flight.labels.length)
    assert.equal(flight.labels.length,flight.chapters.length)
  }
})

test('接管时保留油门，镜头和气流状态不会改变实际飞行轨迹',()=>{
  const a=clone(frames[297]),b=clone(a),lever=a.p[0].lever
  Object.assign(b.p[0],mountRest)
  for(let i=0;i<120;i++){
    const input={lever,bodyAxes:true,up:i<50?.84:-.24,bankKey:i<25?1:0}
    step(a,[input,{}]);step(b,[input,{}])
    assert.equal(a.p[0].lever,lever)
    const neutral=f=>({...f.p[0],...mountRest})
    assert.deepEqual(neutral(a),neutral(b))
  }
})

test('高速航线的 30 种组合均可连续完成加速、急转、反向、翻滚和跃升',()=>{
  for(const map of arenaIds)for(const jet of jetIds){
    const tour=speedTour({map,blue:{jet}})
    assert.equal(tour.frames.length,HZ*30+1)
    assert.equal(tour.route,'speed')
    assert.deepEqual(tour.labels,['冲刺','拉起','反向','翻滚','跃升'])
    assert.deepEqual(tour.keys,['run','pull','reverse','roll','climb'])
    assert.deepEqual(tour.chapters,[0,4*HZ,7*HZ,12*HZ,16*HZ])
    let top=0,peak=0,left=0,right=0,spin=0,climb=0,last
    for(const [i,f] of tour.frames.entries()){
      const a=f.p[0]
      assert.ok(f.tick===i&&f.free&&a.jet===jet&&a.map===map&&!a.crashed&&a.life>0)
      assert.ok(a.y<CEILING&&a.y-ground(a.x,a.z,map)>100&&Math.hypot(a.x,a.z)<EDGE)
      if(last)assert.ok(position(last).distanceTo(position(a))<7)
      if(i<4*HZ){
        top=Math.max(top,a.speed)
        peak=Math.max(peak,cloudStrength(a,.81).pulse)
      }else if(i<7*HZ)right=Math.max(right,a.camSlide)
      else if(i<12*HZ)left=Math.min(left,a.camSlide)
      else if(i<16*HZ)spin=Math.max(spin,Math.abs(a.spin))
      else climb=Math.max(climb,a.vy)
      last=a
    }
    close(top,fleet[jet].top)
    assert.ok(peak>.04&&right>.6&&left<-.6&&spin>6&&climb>50,map+' '+jet)
  }
})

test('加速时视野渐开、镜头后移，速度封顶后回落，反打和松杆有惯性',()=>{
  const lens=(i,zoom=0)=>{
    const a={...plane(i),zoom},cam=camera()
    chase(cam,a,i/HZ,1,false,false)
    return {angle:cam.fov,distance:cam.position.distanceTo(position(a))}
  }
  const slow=lens(0),kick=lens(104),fast=lens(176)
  assert.equal(plane(104).speed,plane(176).speed)
  assert.ok(kick.angle>fast.angle&&fast.angle>slow.angle+10&&kick.angle<75)
  assert.ok(kick.distance>fast.distance+1&&fast.distance>slow.distance+1)
  assert.ok(Math.abs(lens(104,1).angle-lens(0,1).angle)<.8)
  assert.ok(plane(304).camSlide>1&&plane(304).camLift>.4&&plane(473).camSlide< -1)
  assert.ok(Math.abs(plane(612).camSlide)<.05&&Math.abs(plane(612).camLift)<.05)
  assert.equal(pace(91),0)
  assert.equal(pace(480),1)
  assert.equal(buffet(6,1.2,90,1,1,1),0)
  assert.equal(buffet(4,0,359,0,0,0),0)
})

test('增益不改变机头水平方向，稳定模式消除气流振动，伴飞视角连续',()=>{
  const cam=camera(),baseline=camera(),stable=camera()
  let last
  for(let i=0;i<frames.length;i+=3){
    const a=plane(i),t=i/HZ
    chase(cam,a,t,1,false,false,false,1.35,1)
    const right=new Vector3(1,0,0).applyQuaternion(cam.quaternion)
    close(right.dot(ahead(a)),0)
    chase(baseline,a,t,1,true,false,false,1.35,1)
    chase(stable,a,t+2,1,false,false,false,0,0)
    close(stable.fov,56)
    close(stable.position.distanceTo(baseline.position),0)
    close(stable.quaternion.angleTo(baseline.quaternion),0)
    escort(cam,a,t,1,false)
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    const c=position(a).project(cam)
    assert.ok(Math.hypot(c.x,c.y)<.07&&c.z>0&&c.z<1)
    if(last)assert.ok(last.angleTo(cam.quaternion)<.14)
    last=cam.quaternion.clone()
  }
})

test('中间帧平滑插值镜头和气流位移，跳转回放不更改原记录',()=>{
  const a=frames[298],b=frames[299],source=clone(b)
  for(const frac of [0,.2,.5,.82,1]){
    const {p:[sample]}=interpolate(a,b,frac)
    for(const key in mountRest)close(sample[key],a.p[0][key]*(1-frac)+b.p[0][key]*frac)
  }
  assert.equal(interpolate(frames[266],b,.5),b)
  assert.deepEqual(b,source)
})

test('加速凝结与翼根雾化可独立出现，湿度、速度、滚转方向和负载分别起作用',()=>{
  const a=plane(74),wet=cloudStrength(a,.92),dry=cloudStrength(a,.25)
  assert.ok(wet.pulse>.8&&dry.pulse<.1&&wet.left<.26)
  assert.equal(cloudStrength({...a,camImpulse:0},1).pulse,0)
  assert.equal(cloudStrength({...a,speed:220},1).pulse,0)
  assert.equal(cloudStrength({...a,speed:395},1).pulse,0)
  const turn={...a,speed:245,load:.87,rollInput:.9,lift:1}
  const b=cloudStrength(turn,.85),c=cloudStrength({...turn,rollInput:-.9,lift:-1},.85)
  assert.ok(b.right>b.left&&b.left>.1&&b.pulse===0&&b.lift===1&&c.lift===-1)
  close(b.right,c.left)
  const damage=cloudStrength({...turn,port:.98},.85)
  assert.equal(damage.left,0)
  close(damage.right,b.right)
})

test('近景雾化读取深度，随距离与简化效果交接，关特效或切低画质后跳过',()=>{
  const cloud=new WingCloud(weather),cam=camera(),depth=new DepthTexture(1280,720)
  const prep=(a,d,q=2,scale=1,enabled=true)=>{
    weather.update(a.map,2)
    cam.position.copy(position(a));cam.position.z+=d
    return cloud.prepare(a,2,cam,weather,depth,q,scale,enabled)
  }
  const u=cloud.material.uniforms,a=plane(74)
  assert.equal(prep(a,24),1)
  assert.ok(cloud.visible&&u.strength.value.z>.6)
  assert.equal(u.sceneDepth.value,depth)
  assert.equal(u.steps.value,16)
  const fade=prep(a,85,1)
  assert.ok(fade>0&&fade<1&&cloud.visible)
  assert.equal(u.steps.value,11)
  prep(a,24,1,.67)
  assert.equal(u.steps.value,8)
  for(const args of [[a,111],[a,20,0],[a,30,2,1,false],[{...a,life:0},20]]){
    assert.equal(prep(...args),0)
    assert.equal(cloud.visible,false)
  }
  prep(plane(180),30)
  assert.equal(cloud.visible,false)
})

test('涡流跟随渲染时刻平滑移动，回放跳转后可重建相同位置和浓度',()=>{
  const wake=new Wake(),cam=camera()
  const {position:p,flow}=wake.geometry.attributes
  const at=(tick,part)=>{
    const s=interpolate(frames[tick-1],frames[tick],part),t=tick-1+part
    chase(cam,s.p[0],t/HZ,1,false,false)
    weather.update('coast',t/HZ)
    wake.trace(frames,s,0,1,cam,weather,t)
    return new Vector3().fromBufferAttribute(p,16).lerp(new Vector3().fromBufferAttribute(p,17),.5)
  }
  const start=at(300,0),mid=at(300,.5),end=at(300,1)
  assert.ok(end.distanceTo(start)>5&&start.lerp(end,.5).distanceTo(mid)<.01)
  assert.ok(end.distanceTo(at(301,0))<.003)
  const read=()=>[...p.array,...flow.array,wake.material.uniforms.twist.value]
  at(300,.5)
  const saved=read()
  at(1000,.8);at(300,.5)
  assert.deepEqual(read(),saved)
})

test('左右扰动各自连接同一侧的翼尖与尾迹，缩放、远景和隐藏状态均关闭',()=>{
  const sky=new Atmosphere(weather),jet=new Group(),s=frames[304],a=s.p[0],cam=camera()
  const wakes=[new Wake(),new Wake()]
  weather.update(a.map,s.tick/HZ)
  sky.resize({getDrawingBufferSize:r=>r.set(1280,720),capabilities:{maxSamples:4}},1)
  chase(cam,a,s.tick/HZ,1,false,false)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  jet.position.copy(position(a));jet.rotation.set(a.pitch,a.yaw,a.bank+a.spin,'YXZ');jet.updateMatrixWorld()
  for(const [i,wake] of wakes.entries())wake.trace(frames,s,0,i?-1:1,cam,weather)
  assert.equal(sky.turbulence(cam,jet,s,0,wakes),4)
  for(const [i,wake] of wakes.entries()){
    const p=wake.geometry.attributes.position
    const pixel=k=>new Vector3().fromBufferAttribute(p,k).lerp(new Vector3().fromBufferAttribute(p,k+1),.5).project(cam)
    const line=sky.streams[i*2+1],start=pixel(0),finish=pixel(4)
    close(line.x,(1+start.x)*640,.05);close(line.y,(1+start.y)*360,.05)
    // The chase lens can clip the far end of the wake where it passes
    // close to the camera. Its projection must stay on the same ray.
    const dx=(1+finish.x)*640-line.x,dy=(1+finish.y)*360-line.y
    const u=line.z-line.x,v=line.w-line.y
    close((u*dy-v*dx)/Math.hypot(dx,dy),0,.05)
    assert.ok(u*dx+v*dy>0&&Math.hypot(u,v)<=Math.hypot(dx,dy)+.05)
  }
  const zoom=clone(s);zoom.p[0].zoom=.9
  assert.equal(sky.turbulence(cam,jet,zoom,0,wakes),0)
  jet.visible=false
  assert.equal(sky.turbulence(cam,jet,s,0,wakes),0)
  jet.visible=true;jet.position.y+=500
  assert.equal(sky.turbulence(cam,jet,s,0,wakes),0)
})

test('即使没有尾焰，近处涡流和凝结云也在天空之后绘制，远机留在云层之后',()=>{
  const air=new Atmosphere(weather),cam=camera(),scene={},f=frames[304]
  const near={visible:true,position:new Vector3(0,0,-23),plumes:[]}
  const far={visible:true,position:new Vector3(0,0,-432),plumes:[]}
  const wakes=[new Wake(),new Wake(),new Wake(),new Wake()],passes=[]
  const renderer={autoClear:true,setRenderTarget(){},render(obj,lens){
    if(obj===scene)passes.push([lens.layers.mask,this.autoClear,...wakes.map(w=>w.layers.mask)])
  }}
  const draw=mist=>air.draw(renderer,scene,cam,[near,far],f,0,false,undefined,mist,wakes)
  draw(false)
  assert.deepEqual(passes,[[1,true,2,2,1,1],[2,false,2,2,1,1]])
  assert.ok(renderer.autoClear&&wakes.every(w=>w.layers.mask===1)&&cam.layers.mask===1)
  wakes.forEach(w=>w.visible=false)
  passes.length=0;draw(true)
  assert.deepEqual(passes,[[1,true,1,1,1,1],[2,false,1,1,1,1]])
  passes.length=0;draw(false)
  assert.equal(passes.length,1)
  assert.equal(air.mix.depthWrite,false)
})

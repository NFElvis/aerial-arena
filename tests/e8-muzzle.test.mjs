import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera,Scene,Vector3 as V} from 'three'
import {Jet,haloMap} from '../src/jet.ts'
import {jetIds} from '../src/fleet.ts'
import {primaryIds,packed} from '../src/payload.ts'
import {clone,orientation,ahead,position,create,step,HZ} from '../src/core.ts'
import {gunPort,muzzle} from '../src/gunMount.ts'
import {outlet} from '../src/projectiles.ts'
import {Effects} from '../src/effects.ts'
import {interpolate,replayBetween} from '../src/interpolate.ts'
import {previewFrame} from '../src/lead.ts'
import {BurstPreview} from '../src/gunPreview.ts'
import {e8Step as fly,e7Step,e6Step,e5Step} from '../tools/envelope/physical.mjs'

globalThis.Path2D=class{moveTo(){} lineTo(){}}
globalThis.document={createElement(){
  const canvas={},noop=()=>{},gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(obj,k)=>obj[k]??noop})
  canvas.getContext=()=>ctx
  return canvas
}}
const halo=haloMap(),fx=new Effects(new Scene())
const xyz=p=>new V(p.x,p.y,p.z)
const same=(a,b,epsilon=1e-6)=>assert.ok(a.distanceTo(b)<epsilon,a.toArray()+' vs '+b.toArray())
const matrix=new Matrix4()
function point(mesh,z,index=0){
  mesh.getMatrixAt(index,matrix)
  return new V(0,0,z).applyMatrix4(matrix)
}
function record(jet,gun,sign=1,run=fly,pods=false,steps=3){
  const blue=packed({jet,gun,missile:'standard'},pods?'PPMMMSSB':'MMMMMSSB')
  const s=(run.create??create)(true,15,{physics:'realistic',blue}),a=s.p[0]
  Object.assign(a,{x:40,y:1790,z:55,yaw:2.13*sign,pitch:-.46*sign,bank:1.91*sign,
    manual:true,speed:210,rollVelocity:.8*sign,pitchVelocity:.21*sign})
  const v=new V(0,-Math.sin(a.alpha),-Math.cos(a.alpha)).applyQuaternion(orientation(a)).multiplyScalar(a.speed)
  Object.assign(a,{vx:v.x,vy:v.y,vz:v.z})
  const frames=[clone(s)]
  for(let i=0;i<steps;i++){
    run(s,[{manual:true,right:.71*sign,up:.3*sign,pod:pods,fire:true},{}])
    frames.push(clone(s))
  }
  return frames
}

// Recover the actual centres of the open metal rings (or the laser
// window) from the vertex buffer. Apply the same pivot and recoil as the
// vertex shader. Testing the parent transform alone misses an off-axis tube.
function aperture(mount,gun){
  const {position:p,uv}=mount.geometry.attributes
  const rotor=gun==='stream',tag=rotor?1:gun==='heavy'?2:gun==='laser'?4:0
  const count=rotor?(mount.detailed?14:6):(mount.detailed?32:12)
  const ports=[],m=mount.motion
  for(let i=0;i<p.count;i++){
    if(uv.getX(i)!==tag||p.getZ(i)!==0)continue
    const centre=new V()
    for(let k=0;k<count;k++)centre.add(new V().fromBufferAttribute(p,i+k))
    centre.divideScalar(count)
    if(rotor){
      const x=centre.x+.024,y=centre.y
      centre.set(x*m.x-y*m.y-.024,x*m.y+y*m.x,0)
    }
    if(tag===2)centre.z+=m.z
    ports.push(centre)
    i+=count-1
  }
  assert.ok(ports.length,gun)
  const active=ports.sort((a,b)=>a.lengthSq()-b.lengthSq())[0]
  same(active,new V(),1e-7)
  return mount.localToWorld(active)
}

test('E8 · 五机四种主武器在正反坡度和俯仰下，真实枪管、弹头、枪焰与预瞄同源',()=>{
  const cam=new PerspectiveCamera(55,16/9,.2,12000)
  for(const jet of jetIds){
    const model=new Jet(0,halo,jet)
    for(const gun of primaryIds)for(const side of [-1,1]){
      const frames=record(jet,gun,side),s=frames[1],a=s.p[0]
      model.update(a,1/HZ)
      const port=aperture(model.primary,gun)
      same(port,muzzle(a))
      if(gun==='laser'){
        assert.equal(s.projectiles.length,0)
        same(xyz(a.laserBeam),port.clone().addScaledVector(ahead(a),1050))
      }else same(xyz(s.projectiles[0]),port)
      const b={...s.p[1],...port.clone().addScaledVector(ahead(a),175),vx:0,vy:0,vz:0}
      same(previewFrame(a,b),position(a).addScaledVector(ahead(a),2000))
      for(const offset of [new V(0,6,28),new V(15,1,-8),new V(-8,-5,-12)]){
        cam.position.copy(offset).applyQuaternion(orientation(a)).add(position(a))
        cam.lookAt(port);cam.updateMatrixWorld()
        fx.draw(s,frames,cam,720,0)
        const light=gun==='laser'?fx.beams:fx.muzzles
        assert.equal(light.count,1)
        const root=point(light,0)
        same(root,port,.0003)
        same(root.project(cam),port.clone().project(cam),.00005)
      }
    }
    model.retire()
  }
})

test('E8 · 离膛首段连接活动炮口与记录弹头，插帧、回拨和变焦不拉断或提前显示',()=>{
  const cam=new PerspectiveCamera(52,16/9,.1,12000)
  for(const jet of jetIds)for(const gun of primaryIds){
    const frames=record(jet,gun),[prior,launch,next,later]=frames
    const frozen=structuredClone(frames)
    const before=replayBetween(prior,launch,.999)
    assert.equal(before.projectiles.length,0);assert.equal(before.p[0].laserBeam,undefined)
    const release=interpolate(prior,launch,.43)
    if(gun!=='laser')same(xyz(release.projectiles[0]),muzzle(release.p[0]))
    for(const fraction of [.21,.92,.51,1,.07])for(const sample of [interpolate,replayBetween]){
      const s=sample(launch,next,fraction),a=s.p[0]
      cam.position.copy(position(a)).add(new V(7,5,22))
      cam.fov=14+fraction*55;cam.updateProjectionMatrix()
      fx.draw(s,frames,cam,900,0,0,0,undefined,undefined,.8)
      if(gun==='laser'){
        same(point(fx.beams,0),muzzle(a),.0003)
        same(point(fx.beams,1),xyz(a.laserBeam),.0003)
      }else{
        assert.equal(fx.traces.count,1)
        const head=xyz(launch.projectiles[0]).lerp(xyz(next.projectiles[0]),fraction)
        same(point(fx.traces,-.5),muzzle(a),.0003)
        same(point(fx.traces,.5),head,.0003)
        assert.equal(fx.traces.geometry.attributes.attached.getX(0),1)
      }
    }
    if(gun!=='laser'){
      fx.draw(later,frames,cam,720,0)
      assert.equal(fx.traces.geometry.attributes.attached.getX(0),0)
      same(point(fx.traces,.5),xyz(later.projectiles[0]),.0003)
    }
    assert.deepEqual(frames,frozen)
  }
})

test('E8 · 六管从起转到全速每次发射对准同一炮位，左右吊舱仍从各自挂点出弹',()=>{
  const jet=new Jet(0,halo,'volt')
  const frames=record('volt','stream',1,fly,true,45)
  let shots=0,pairs=0
  for(const s of frames){
    for(const p of s.projectiles.filter(p=>p.born===s.tick)){
      if(p.gun==='pod'){
        same(xyz(p),outlet(s.p[0],p.lane,'pod'));pairs++
      }else{
        shots++
        for(const part of [0,.37,.86]){
          jet.update(s.p[0],(s.tick+part)/HZ)
          same(xyz(p),aperture(jet.primary,'stream'))
        }
      }
    }
  }
  assert.ok(shots>12&&pairs>=6)
  jet.retire()
})

test('E8 · 首个模拟步内碰到目标，慢放仍从实录枪口发出，未提前显示命中',()=>{
  const cam=new PerspectiveCamera(52,16/9,.1,12000)
  for(const gun of ['classic','laser']){
    const blue=packed({jet:'raven',gun,missile:'standard'},'MMMMMSSB')
    const s=fly.create(false,102,{blue,red:blue,physics:'realistic'}),[a,b]=s.p
    Object.assign(a,{x:0,y:1600,z:0,yaw:0,speed:210});fly.trim(a)
    Object.assign(b,muzzle(a).addScaledVector(ahead(a),20),{yaw:0,speed:a.speed});fly.trim(b)
    const frames=[clone(s)]
    for(let i=0;i<2;i++){
      fly(s,[{lever:1,fire:true},{lever:1}])
      frames.push(clone(s))
    }
    const [start,fired,hit]=frames
    const t=gun==='laser'?fired:hit
    assert.equal(t.contacts[0].gun,gun)
    assert.ok(t.contacts[0].part)
    const contact=t.contacts[0]
    same(new V(contact.fromX,contact.fromY,contact.fromZ),muzzle(fired.p[0]))
    const first=replayBetween(start,fired,.91)
    assert.equal(first.contacts.length,0)
    assert.equal(first.p[0].beamHits,undefined)
    const mid=replayBetween(fired,hit,.15)
    cam.position.copy(position(mid.p[0])).add(new V(7,4,21))
    fx.draw(mid,frames,cam,720,0,0,0,undefined,undefined,0,false,1.15)
    if(gun==='laser'){
      assert.equal(mid.p[0].beamHits,1)
      assert.equal(mid.p[0].laserDose,fired.p[0].laserDose)
      same(point(fx.beams,0),muzzle(mid.p[0]),.0003)
    }else{
      assert.equal(fx.muzzles.geometry.attributes.shot.getX(0),1)
      assert.equal(fx.traces.count,1)
      same(point(fx.traces,-.5),muzzle(mid.p[0]),.0003)
      same(point(fx.traces,.5),xyz(mid.projectiles[0]),.0003)
      assert.equal(mid.contacts.length,0)
    }
  }
})

test('E8 · 机库慢放与实机发射口一致，旧战局仍保留原弹道',()=>{
  const scene=new Scene(),preview=new BurstPreview(scene)
  assert.equal(preview.flash.material.premultipliedAlpha,true)
  assert.match(preview.flash.material.fragmentShader,/vec4\(light,max\(light\.r,max\(light\.g,light\.b\)\)\)/)
  for(const id of jetIds){
    const jet=new Jet(0,halo,id,undefined,'studio')
    for(const gun of primaryIds){
      preview.play(id,gun,fly)
      let sample
      for(let i=0;i<5;i++)sample=preview.advance(1/12)
      jet.animate(sample.a,sample.time)
      const port=aperture(jet.primary,gun)
      same(port,gunPort(id))
      same(point(gun==='laser'?preview.beam:preview.flash,0),port,.00001)
      preview.stop()
      if(gun==='laser')continue
      for(const run of [step,e5Step,e6Step,e7Step]){
        const s=record(id,gun,-1,run)[1]
        same(xyz(s.projectiles[0]),outlet(s.p[0]))
      }
    }
    jet.retire()
  }
})

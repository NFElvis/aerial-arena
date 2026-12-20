import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera,Scene,Vector3} from 'three'
import {comparison} from '../tools/decoy-fixture.ts'
import {secondBeat,specials} from '../src/payload.ts'
import {storeLength,storeSize} from '../src/airframe.ts'
import {contactPoint} from '../src/contactArt.ts'
import {position} from '../src/core.ts'
import {Effects} from '../src/effects.ts'
import {replayBetween} from '../src/interpolate.ts'
import {motorLight} from '../src/missileExhaust.ts'
import {trailCamera} from '../src/trailView.ts'

function tracking(fx,frames,t,aspect=16/9,follow){
  const s=frames[t],cam=new PerspectiveCamera(55,aspect,.3,28000)
  assert.ok(trailCamera(cam,s,frames,1,Math.max(1,1.34/aspect),follow))
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  fx.draw(s,frames,cam,720,0,1)
  return cam
}

test('六种挂载的尾焰从可见喷口向后延伸，追弹横屏和竖屏都保留弹头、翼面与喷口',()=>{
  const fx=new Effects(new Scene())
  assert.ok(fx.combatMaterials().includes(fx.exhaust))
  for(const id of specials){
    const frames=comparison(id).turn
    // Allow 24 ticks for the underwing camera to settle on either
    // departure. The second round is still leaving the rack at tick 23.
    const tick=1+secondBeat+24
    const pieces=frames[tick].projectiles.filter(p=>p.kind==='chaser')
    assert.equal(pieces.length,id==='twin'?2:1)
    for(const tracked of pieces)for(const ratio of [16/9,4/3,9/16,390/844]){
      const leaving=tracking(fx,frames,tracked.born+7,ratio,tracked.id)
      const early=frames[tracked.born+7].projectiles.find(p=>p.id===tracked.id)
      const screen=new Vector3(early.x,early.y,early.z).project(leaving)
      assert.ok(Math.abs(screen.x)<.8&&Math.abs(screen.y)<.73&&screen.z<1)
      const cam=tracking(fx,frames,tick,ratio,tracked.id)
      assert.equal(fx.exhaust.count,id==='twin'?2:1)
      assert.equal(fx.exhaust.count,pieces.length)
      assert.equal(fx.streaks.filter(m=>m.visible).length,pieces.length)
      for(const [i,piece] of pieces.entries()){
        const body=fx.streaks[piece.owner*2+piece.lane%2]
        body.updateMatrixWorld()
        assert.equal(body.scale.z,storeLength(id))
        const pose=new Matrix4()
        fx.exhaust.getMatrixAt(i,pose)
        const tip=new Vector3(0,0,-1.62).applyMatrix4(body.matrixWorld)
        const nozzle=new Vector3(0,0,1.48).applyMatrix4(body.matrixWorld)
        const fire=new Vector3().applyMatrix4(pose)
        assert.ok(nozzle.distanceTo(fire)<.001)
        const tail=new Vector3(0,0,1).applyMatrix4(pose).sub(fire)
        assert.ok(tail.length()>.6&&tail.length()<4)
        assert.ok(tail.normalize().dot(tip.clone().sub(nozzle).normalize())<-.9999)
        if(piece.id!==tracked.id)continue
        assert.deepEqual(body.scale,storeSize(id))
        const a=tip.project(cam),b=nozzle.project(cam)
        for(const v of [a,b])assert.ok(v.z<1&&Math.abs(v.x)<.94&&Math.abs(v.y)<.85)
        // The entire missile must not collapse to a tail-on point.
        assert.ok(Math.hypot((a.x-b.x)*ratio,a.y-b.y)*360>(ratio>=1?94:50),id)
        const target=position(frames[tick].p[0]).project(cam)
        assert.ok(Math.abs(target.x)<.8&&Math.abs(target.y)<.73)
      }
    }
  }
})

test('长焦同框时迎面双弹没有前置光球，后视亮芯受视角限制且不改变弹长',()=>{
  const frames=comparison('twin').turn,s=frames[41],m=s.projectiles[0],fx=new Effects(new Scene())
  const direction=new Vector3(m.dx,m.dy,m.dz)
  const middle=new Vector3(m.x,m.y,m.z)
  const saved=structuredClone(s)
  for(const fov of [10,32,65]){
    const camera=new PerspectiveCamera(fov,16/9,.3,28000)
    for(const side of [1,-1]){
      camera.position.copy(middle).addScaledVector(direction,side*1720)
      camera.lookAt(middle);camera.updateMatrixWorld()
      fx.draw(s,frames,camera,900,0,1)
      const n=fx.light.geom.drawRange.count
      if(side===1)assert.equal(n,0)
      else assert.ok(n>0)
      for(let i=0;i<n;i++){
        const glow=new Vector3().fromArray(fx.light.xyz,i*3)
        const diameter=fx.light.diam[i]*450*camera.projectionMatrix.elements[5]/glow.distanceTo(camera.position)
        assert.ok(diameter<=5.5)
        assert.ok(s.projectiles.some(p=>glow.distanceTo(new Vector3(p.x,p.y,p.z)
          .addScaledVector(new Vector3(p.dx,p.dy,p.dz),-1.48*storeLength(p.card)))<.001))
      }
      for(const body of fx.streaks.filter(m=>m.visible)){
        assert.equal(body.scale.z,storeLength('twin'))
        assert.ok(body.scale.x<=storeSize('twin').x*2.65+.0001)
      }
    }
  }
  assert.deepEqual(s,saved)
})

test('离架、点火、熄火和倒带使用各自的弹龄，第二枚不会继承第一枚的尾焰',()=>{
  const frames=comparison('twin').turn,fx=new Effects(new Scene())
  function draw(t){
    tracking(fx,frames,t)
    const flame=fx.exhaust
    return [flame.count,flame.visible,flame.instanceMatrix.array.slice(0,flame.count*16),
      flame.geometry.attributes.motor.array.slice(0,flame.count*3)]
  }
  assert.deepEqual(draw(1).slice(0,2),[0,false])
  assert.equal(draw(23)[0],1)
  const live=draw(41)
  assert.equal(live[0],2)
  assert.deepEqual(draw(145).slice(0,2),[0,false])
  assert.deepEqual(draw(41),live)
  assert.ok(motorLight('horizon',36)<motorLight('horizon',55))
  for(const id of specials){
    assert.equal(motorLight(id,0),0)
    assert.ok(motorLight(id,7)>.8)
    assert.equal(motorLight(id,210),0)
  }
})

test('直击和近炸接上最后一段烟迹，保留实体弹长，拖回接触前不会预画爆点',()=>{
  const fx=new Effects(new Scene()),cam=new PerspectiveCamera(54,16/9,.3,30000)
  for(const [kind,branch] of [['comet','turn'],['nova','firstPulse']]){
    const frames=comparison(kind)[branch]
    const s=frames.find(s=>s.contacts.some(c=>c.kind==='chaser'))
    const hit=s.contacts.find(c=>c.kind==='chaser'),prev=frames[s.tick-1]
    assert.equal(!!hit.splash,kind==='nova')
    const almost=replayBetween(prev,s,.999999)
    const smoke=frame=>{
      fx.draw(frame,frames,cam,720,0,1)
      assert.ok(fx.vapour.visible)
      return new Vector3().fromBufferAttribute(fx.vapour.geometry.attributes.position,1)
    }
    const before=smoke(almost),after=smoke(s)
    assert.ok(before.distanceTo(after)<.001)
    assert.ok(after.distanceTo(contactPoint(hit,s.p[0]))>storeLength(kind)*1.5)
    assert.deepEqual(smoke(almost),before)
    assert.ok(smoke(prev).distanceTo(after)>.1)
  }
})

test('长焦下的诱饵散为独立光点，后退到发射前不会留下亮线',()=>{
  const frames=comparison('standard','head').slight
  const frame=frames.find(s=>s.p[0].flareAge>.36&&s.p[0].flareAge<.41)
  const fx=new Effects(new Scene()),cam=new PerspectiveCamera(12,16/9,.3,30000)
  const a=frame.p[0]
  cam.position.set(a.x,a.y,a.z-2250)
  cam.lookAt(a.x,a.y,a.z);cam.updateMatrixWorld()
  fx.draw(frame,frames,cam,900,0)
  assert.equal(fx.embers.count,14)
  assert.equal(fx.light.geom.drawRange.count,28)
  for(let i=0;i<fx.light.geom.drawRange.count;i++){
    const distance=cam.position.distanceTo(new Vector3().fromArray(fx.light.xyz,i*3))
    const diameter=fx.light.diam[i]*450*cam.projectionMatrix.elements[5]/distance
    assert.ok(diameter<18)
  }
  fx.draw(frames[1],frames,cam,900,0)
  assert.equal(fx.embers.visible,false)
  assert.equal(fx.embers.count,0)
})

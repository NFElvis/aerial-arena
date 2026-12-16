import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3 as V} from 'three'
import {configure} from '../src/catalog.ts'
import {fleet} from '../src/fleet.ts'
import {create,orientation,position} from '../src/core.ts'
import {crossingClip,exhibition} from '../src/exhibition.ts'
import {screenMatch} from '../src/aftermath.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'
import {placeClose} from '../src/finaleCamera.ts'
import {director,storyCamera} from '../src/finishStory.ts'
import {onClearLine,visibleFuselage} from '../src/finaleLens.ts'
import {ground,obstacle} from '../src/terrain.ts'
import {crossing} from '../src/terrain.ts'

function raster(frames,plan,t,aspect,calm=false,choice=10){
  const camera=new PerspectiveCamera(50,aspect,.35,48000),narrow=Math.max(1,1.34/aspect)
  const shot=endingShot(plan,frames,t),scene=director(plan,t,choice)
  const {id,film}=scene
  const s=shot.effect?screenMatch(shot.image,plan.paths,shot.effect):shot.image
  if(!storyCamera(camera,s,id,narrow,film,calm))placeClose(camera,s.p[id],s.p[1-id],narrow,shot.close,calm)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const a=s.p[id]
  const primary=film.cut==='ride'&&!film.airframe?s.projectiles.find(p=>p.id===film.follow)??a:a
  const actor=position(primary).project(camera)
  const other=position(s.p[1-id]).project(camera)
  return {camera,actor,other,primary:{...a,...primary},film,shot}
}

test('导播使用同一条可回拨的轨道：全景与窄屏保留主体，切镜之间无瞬移',()=>{
  const fixtures=[crossingClip(false)]
  for(const [map,seed] of [['coast',1],['city',7],['canyon',9],['fjord',0],['caldera',1],['pillars',9]]){
    const frames=exhibition(seed,configure({map,physics:'realistic'}))
    assert.notEqual(frames.at(-1).reason,'时间结束',map)
    fixtures.push(frames)
  }
  for(const frames of fixtures){
    const last=frames.at(-1),before=structuredClone(last),plan=endingPlan(last,0,null,frames)
    for(const aspect of [16/9,390/844,320/840])for(const calm of [false,true]){
      let prior
      for(let t=0;t<=plan.duration;t+=1/60){
        const cur=raster(frames,plan,t,aspect,calm)
        const {camera,actor,primary,film}=cur
        const label=[primary.map,last.seed,aspect,calm,film.cut,t.toFixed(3)].join(' ')
        assert.ok(Math.abs(actor.x)<.91&&Math.abs(actor.y)<.86&&Math.abs(actor.z)<1,label+' actor '+actor.toArray())
        assert.ok(camera.position.y>=ground(camera.position.x,camera.position.z,primary.map),label+' ground')
        assert.equal(obstacle(camera.position.x,camera.position.y,camera.position.z,primary.map),'',label+' volume')
        assert.ok(onClearLine(visibleFuselage(primary),camera.position),label+' sightline')
        if(film.cut==='pair'||film.cut==='detail'&&plan.pair&&!cur.shot.close.falling){
          const p=cur.other
          assert.ok(Math.abs(p.x)<.96&&Math.abs(p.y)<.91&&Math.abs(p.z)<1,label+' pair '+p.toArray())
        }
        if(prior?.film.cut===film.cut){
          assert.ok(camera.position.distanceTo(prior.camera.position)<33,label+' camera movement')
          assert.ok(camera.quaternion.angleTo(prior.camera.quaternion)<.24,label+' camera turn')
          assert.ok(Math.abs(camera.fov-prior.camera.fov)<7,label+' lens jump')
        }
        prior=cur
      }
      const at=Math.min(plan.duration-.01,plan.burst+.3),first=raster(frames,plan,at,aspect,calm).camera
      raster(frames,plan,0,aspect,calm)
      const rewind=raster(frames,plan,at,aspect,calm).camera
      assert.deepEqual(rewind.position.toArray(),first.position.toArray())
      assert.deepEqual(rewind.quaternion.toArray(),first.quaternion.toArray())
      assert.equal(rewind.fov,first.fov)
    }
    assert.deepEqual(last,before)
  }
})

test('经过海桥时视线可以穿过桥面下方，但不能穿过实体桥面',()=>{
  const a=create(false,0,{map:'coast'}).p[0]
  Object.assign(a,{x:0,z:crossing.z-40,y:crossing.deck-28})
  assert.ok(onClearLine(a,new V(0,a.y,crossing.z+50)))
  a.y=crossing.deck-10
  assert.equal(onClearLine(a,new V(0,a.y,crossing.z+50)),false)
})

test('主体向固定轨道的反方向飞行时，航向跨 ±π 不会触发相机甩头',()=>{
  const s=create()
  const a=s.p[0],other=s.p[1]
  Object.assign(a,{x:0,y:4700,z:0,vx:-.03,vz:-145})
  Object.assign(other,{x:10,y:4700,z:-45})
  const camera=new PerspectiveCamera(50,16/9)
  const film={cut:'shoulder',progress:.4,heading:0,side:1}
  storyCamera(camera,s,0,1,film)
  const eye=camera.position.clone(),attitude=camera.quaternion.clone()
  a.vx=.03
  storyCamera(camera,s,0,1,film)
  assert.ok(camera.position.distanceTo(eye)<.1)
  assert.ok(camera.quaternion.angleTo(attitude)<.01)
})

test('胜者飞越不再从三组片段的机腹看，而是看到有层次的上机身',()=>{
  for(const [map,seed] of [['coast',1],['city',7],['canyon',9]]){
    const frames=exhibition(seed,configure({map,physics:'realistic'}))
    const plan=endingPlan(frames.at(-1),0,null,frames)
    for(const calm of [false,true]){
      const shot=raster(frames,plan,plan.hero+.65,16/9,calm)
      assert.equal(shot.film.cut,'hero')
      const top=new V(0,1,0).applyQuaternion(orientation(shot.primary))
      const lens=shot.camera.position.clone().sub(position(shot.primary)).normalize()
      assert.ok(lens.dot(top)>.44,map+' '+calm)
    }
  }
})

test('自动航迹段开镜保持主角整架进画，手动随行仍使用原角度',()=>{
  const frames=exhibition(1,configure({map:'coast',physics:'realistic'}))
  const plan=endingPlan(frames.at(-1),0,null,frames)
  const t=plan.route.first
  for(const aspect of [16/9,390/844])for(const calm of [false,true]){
    const before=raster(frames,plan,t-.001,aspect,calm)
    const match=raster(frames,plan,t,aspect,calm)
    assert.equal(before.film.cut,'shoulder')
    assert.equal(match.film.cut,'ride')
    assert.equal(match.film.airframe,true)
    assert.ok(match.camera.position.distanceTo(before.camera.position)<1)
    assert.ok(match.camera.quaternion.angleTo(before.camera.quaternion)<.014)
    assert.ok(Math.abs(match.camera.fov-before.camera.fov)<.35)
    const manual=raster(frames,plan,t,aspect,calm,13)
    assert.equal(manual.film.cut,'ride')
    assert.equal(manual.film.airframe,false)
    assert.equal(match.shot.renderTick,manual.shot.renderTick)
    assert.deepEqual(match.shot.image,manual.shot.image)
    assert.ok(manual.camera.position.distanceTo(match.camera.position)>20)
    for(const offset of [0,.07,.18]){
      const {camera,primary:a}=raster(frames,plan,t+offset,aspect,calm)
      const spec=fleet[a.jet],u=orientation(a)
      const points=[new V(0,0,-9.2*spec.distance),new V(0,0,8.9*spec.distance),
        new V(-spec.tip,0,3.39),new V(spec.tip,0,3.39),new V(0,3.7*spec.distance,5.8*spec.distance)]
      for(const p of points){
        const v=p.applyQuaternion(u).add(position(a)).project(camera)
        assert.ok(Math.abs(v.x)<.91&&Math.abs(v.y)<.75,aspect+' '+calm+' '+offset+' '+v.toArray())
      }
    }
  }
})

test('窄竖屏按真实前后位置错开双机，回放原帧和横屏手动机位不变',()=>{
  const frames=exhibition(7,configure({map:'city',physics:'realistic'}))
  const plan=endingPlan(frames.at(-1),0,null,frames)
  const image=endingShot(plan,frames,plan.pre).image
  const {id,film}=director(plan,plan.pre,10)
  function lens(f,aspect,focus=id){
    const cam=new PerspectiveCamera(45,aspect,.35,48000)
    storyCamera(cam,image,focus,Math.max(1,1.34/aspect),f)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    return cam
  }
  const desktop=lens(film,16/9),legacy={...film,portraitLane:undefined}
  const same=(x,y)=>{
    assert.deepEqual(x.position.toArray(),y.position.toArray())
    assert.deepEqual(x.quaternion.toArray(),y.quaternion.toArray())
    assert.equal(x.fov,y.fov)
  }
  same(desktop,lens(legacy,16/9))
  same(lens(film,.72),lens(legacy,.72))
  const manual=director(plan,plan.pre,12)
  assert.equal(manual.film.portraitLane,undefined)
  const old=lens(legacy,390/844),next=lens(film,390/844)
  const box=(cam,a)=>{
    const spec=fleet[a.jet],q=orientation(a)
    const outline=[new V(0,0,-9.2*spec.distance),new V(0,0,8.9*spec.distance),
      new V(-spec.tip,0,3.39),new V(spec.tip,0,3.39),new V(0,3.7*spec.distance,5.8*spec.distance)]
       .map(v=>v.applyQuaternion(q).add(position(a)).project(cam))
    const xs=outline.map(v=>v.x),ys=outline.map(v=>v.y)
    return {width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys),xs,ys}
  }
  for(const [slot,ratio] of [[id,1.65],[1-id,1.85]]){
    const a=box(old,image.p[slot]),b=box(next,image.p[slot])
    assert.ok(b.width*b.height>a.width*a.height*ratio)
    assert.ok(b.xs.every(x=>Math.abs(x)<.9)&&b.ys.every(y=>Math.abs(y)<.7))
  }
  assert.ok(next.fov<old.fov-7)
  // The alternate moves the lens, not the recorded action or horizon.
  const sameFrame=endingShot(plan,frames,plan.pre).image
  assert.equal(image,sameFrame)
})

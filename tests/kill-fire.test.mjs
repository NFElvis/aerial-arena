import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh,Matrix4,PerspectiveCamera,Quaternion,Vector3 as V} from 'three'
import {orientation,position} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {exhibition} from '../src/exhibition.ts'
import {finishingHit} from '../src/hitFeedback.ts'
import {contactPoint} from '../src/contactArt.ts'
import {confirmedLoss,screenMatch,tailPosition,aftPivot,wingRelease} from '../src/aftermath.ts'
import {advanceEnding,endingPlan,endingShot} from '../src/duelEnd.ts'
import {director,endingCaption} from '../src/finishStory.ts'
import {endPortrait,placePortrait} from '../src/endPortrait.ts'
import {endContact} from '../src/endGlow.ts'
import {paintKillFire,fireLight} from '../src/killFire.ts'
import {Radiance} from '../src/radiance.ts'
import {exterior} from '../src/outerShape.ts'
import {jetIds,fleet} from '../src/fleet.ts'
import {Wreckage} from '../src/wreckage.ts'
import {Jet,haloMap} from '../src/jet.ts'

function filmed(frames,player=null){
  const last=frames.at(-1),plan=endingPlan(last,0,player,frames)
  const id=plan.subject,track=plan.paths?.[id]
  function shot(time,quiet=false,choice=10){
    const {film}=director(plan,time,choice)
    const pose=endingShot(plan,frames,time)
    return {...pose,film,ex:endPortrait(pose.image,film,time-plan.pre,choice===10,quiet)}
  }
  return {last,frames,plan,id,track,shot}
}
// Live short-range engine hit. Keep the camera assertions tied to a real kill.
const original=filmed(exhibition(18,matchSetup(new URLSearchParams('map=coast'))))
function variation(update){
  const frames=original.frames.slice(),s=structuredClone(frames.at(-1))
  frames[s.tick]=s
  update(s,s.p[original.id],s.contacts[0])
  return filmed(frames)
}

test('群岛 18 · 追击者看到击中，最热一拍已经切入特写；掉帧也保留火球和断件',()=>{
  const {last,plan,track,frames,shot}=original
  const before=JSON.stringify(frames.slice(-2))
  assert.equal(track.kind,'glide')
  assert.equal(plan.near,true)
  assert.ok(plan.pre>2&&plan.pre<2.5&&plan.tear<plan.hero)
  assert.equal(shot(plan.pre).film.cut,'shoulder')
  assert.equal(shot(plan.burst).film.cut,'detail')
  assert.equal(endingCaption(plan,plan.flare,'detail'),'命中起火')
  assert.equal(endingCaption(plan,plan.tear+.04,'detail'),'尾段断裂')
  assert(!shot(plan.pre-.0001).ex)
  assert.equal(shot(plan.pre).image,last)
  assert(!shot(plan.flare).reveal)
  assert(shot(plan.tear+.31).reveal)
  let t=plan.pre
  for(const target of [plan.burst,plan.flare,plan.tear+.155,plan.hero]){
    t=advanceEnding(plan,t,10)
    assert.equal(t,target)
  }
  const defend=filmed(frames,original.id)
  assert.equal(defend.plan.hero,Infinity)
  assert.equal(defend.shot(defend.plan.pre).film.cut,'detail')
  assert.equal(JSON.stringify(frames.slice(-2)),before)
})

function sample(film,time,quiet=false){
  const {shot,track,id}=film,{ex,image,effect}=shot(time,quiet)
  const [loss]=endContact(image,ex)
  const lamp=new Radiance().uniforms.fireSource.value,out=[]
  const camera=new PerspectiveCamera(43,16/9,.3,20000)
  const centre=position(track.origin)
  camera.position.copy(centre).add(new V(19,14,23))
  camera.lookAt(centre);camera.updateMatrixWorld()
  const add=type=>(p,...data)=>out.push([type,...p.toArray(),...data])
  if(loss){
    assert.equal(loss.id,id)
    fireLight(lamp,track,loss.hit,ex,effect)
    paintKillFire(track,loss.hit,ex,effect,{camera,px:810,height:720,light:add('light'),smoke:add('ink')})
  }
  for(const mark of out){
    assert(mark.slice(1).every(Number.isFinite))
    assert(mark[4]>=0&&mark[8]>=0&&mark[8]<=1)
  }
  return {lamp:lamp.toArray(),out}
}

test('燃烧、机身反光和火星可回拨，安稳视角没有附加强光，只有真实失事才生效',()=>{
  const {last,plan,track}=original
  const state=JSON.stringify([last,track])
  const cold=sample(original,plan.pre-.01)
  assert.deepEqual(cold,{lamp:[0,0,0,0],out:[]})
  const flame=sample(original,plan.flare)
  assert(flame.lamp[3]>.3)
  assert(flame.out.filter(v=>v[9]>=9).length>=10)
  assert(flame.out.some(v=>v[0]==='light'))
  const reduced=sample(original,plan.flare,true)
  assert.equal(reduced.lamp[3],0)
  assert(reduced.out.length&&reduced.out.every(v=>v[0]==='ink'))
  const late=sample(original,plan.pre+1.35)
  assert(late.out.some(v=>v[9]>=9&&v[5]>.50))
  assert(late.out.some(v=>v[9]>=5&&v[9]<6&&v[5]<.1))
  assert.deepEqual(sample(original,plan.flare),flame)
  assert.equal(JSON.stringify([last,track]),state)
  for(const change of [s=>s.strikes=undefined,s=>s.reason='空中相撞',s=>s.reason='时间结束',
    s=>s.contacts=[],s=>s.strikes={[s.winner]:{...s.strikes[s.winner],tick:s.tick-1}}]){
    const f=variation(change)
    assert(!f.plan.ignition)
    assert(!f.track?.sever)
    assert.equal(confirmedLoss(f.last,f.id),undefined)
  }
})

test('断尾第一帧连续，破口和尾段各自带火；断翼和损伤较轻的机体不复用断尾',()=>{
  const {last,track,id,plan,shot}=original
  const t=track.sever
  assert(t>0&&t<.35)
  const p=new V(),q=new Quaternion(),screen=screenMatch(last,plan.paths,t).p[id]
  tailPosition(p,q,track,t)
  assert(p.distanceTo(aftPivot.clone().multiplyScalar(fleet[screen.jet].distance)
    .applyQuaternion(orientation(screen)).add(position(screen)))<1e-6)
  assert(q.angleTo(orientation(screen))<1e-6)
  const later=shot(plan.tear+.32).effect
  tailPosition(p,q,track,later)
  const hull=screenMatch(last,plan.paths,later).p[id]
  assert(p.distanceTo(position(hull))>8)
  const late=sample(original,plan.tear+.32)
  const sources=late.out.filter(v=>v[9]>=9&&v[5]>.4).map(v=>new V(v[1],v[2],v[3]))
  assert(sources.some(v=>v.distanceTo(p)<3))
  assert(sources.some(v=>v.distanceTo(position(hull))<6))
  const wing=variation((_,a)=>a.port=1)
  assert.equal(wing.track.kind,'wing')
  assert(!wing.track.sever)
  assert.ok(Math.abs(wing.shot(wing.plan.tear).effect-wingRelease)<1e-8)
  const intact=variation((_,a)=>a.hull=.4)
  assert(!intact.track.sever)
  assert.equal(intact.plan.tear,Infinity)
})

test('近炸保持机外爆点，互相击毁保留双方火迹，同归于尽不拼胜者掠过',()=>{
  const air=variation((s,a,h)=>{
    Object.assign(h,{kind:'chaser',card:'nova',splash:true,x:a.x+14,y:a.y,z:a.z})
    s.strikes={[s.winner]:{...s.strikes[s.winner],graze:true,gun:false}}
  })
  assert(air.plan.airburst&&air.plan.ignition&&!air.track.sever)
  assert.equal(endingCaption(air.plan,air.plan.flare,'detail'),'近炸')
  const at=sample(air,air.plan.pre)
  assert.equal(at.lamp[3],0)
  const mark=contactPoint(air.last.contacts[0],air.track.origin)
  assert(at.out.some(d=>d[0]==='light'&&new V(...d.slice(1,4)).distanceTo(mark)<.5))
  const both=variation((s,a,h)=>{
    s.p[s.winner].life=0
    s.strikes={0:s.strikes[s.winner],1:s.strikes[s.winner]}
    s.contacts.push({...h,owner:original.id,id:h.id+1})
    s.winner=2
  })
  assert.equal(finishingHit(both.last),undefined)
  assert.equal(both.plan.hero,Infinity)
  const scene=both.shot(both.plan.burst+1.4)
  assert.equal(scene.film.cut,'pair')
  assert.equal(endingCaption(both.plan,both.plan.burst+1.4,'pair'),'同时击毁')
  assert.deepEqual(endContact(scene.image,scene.ex).map(t=>t.id),[0,1])
})

test('竖直拉升与陡降按真实机鼻、尾段留空，导播回弹在稳定或手动观察时关闭',()=>{
  const cam=new PerspectiveCamera(50,16/9,.3,30000)
  for(const jet of jetIds)for(const pitch of [-1.34,1.34]){
    const f=variation((s,a,h)=>{
      Object.assign(a,{jet,pitch,y:2145,vy:pitch*122,bank:.52})
      Object.assign(h,{x:a.x,y:a.y-Math.sign(pitch)*5,z:a.z,part:'engine'})
    })
    const {plan,id}=f,time=plan.flare
    const {effect,close}=f.shot(time),s=screenMatch(f.last,plan.paths,effect)
    const a=s.p[id],b=s.p[1-id]
    for(const ratio of [16/9,4/3,390/844]){
      cam.aspect=ratio
      const frame=(quiet,view)=>{
        const {ex}=f.shot(time,quiet,view)
        placePortrait(cam,a,b,id,Math.max(1,1.34/ratio),close,ex,effect)
        cam.updateProjectionMatrix();cam.updateMatrixWorld()
        for(const z of [exterior[jet].nose,exterior[jet].tail]){
          const pt=new V(0,0,z).applyQuaternion(orientation(a)).add(position(a)).project(cam)
          assert(Math.abs(pt.x)<.89&&Math.abs(pt.y)<.81&&Math.abs(pt.z)<1,jet+' '+pt.toArray())
        }
        return [...cam.position.toArray(),...cam.quaternion.toArray(),cam.fov]
      }
      assert.deepEqual(frame(true,10),frame(false,11))
      assert.notDeepEqual(frame(false,10),frame(true,10))
    }
  }
})

test('分离后剩余的挂载跟随相应翼片，重新装配和回拨时不串用',t=>{
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  globalThis.Path2D=class{moveTo(){}lineTo(){}}
  globalThis.document={createElement(){
    const canvas={},ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
      {get:(obj,k)=>obj[k]??noop})
    canvas.getContext=()=>ctx
    return canvas
  }}
  t.after(()=>{delete globalThis.Path2D;delete globalThis.document})
  const flight=variation((_,a)=>a.port=1)
  const jet=new Jet(0,haloMap(),'falcon'),wreck=new Wreckage(jet)
  const counts=wreck.parts.map(p=>p.children.length)
  const torn=()=>wreck.parts.map((p,i)=>p.children.slice(counts[i]).some(m=>m.visible))
  wreck.prepare(flight.track)
  assert.deepEqual(torn(),[false,false,false,false])
  const stores=wreck.children.filter(x=>x instanceof InstancedMesh)
  const getAt=(age,stock)=>{
    const a=screenMatch(flight.last,flight.plan.paths,age).p[flight.id]
    jet.update({...a,stock},age)
    wreck.peel(a,flight.track,age,true)
    assert(torn()[0]&&torn()[1]&&!torn()[2])
    const matrix=new Matrix4(),first=new Matrix4()
    jet.stores.getMatrixAt(0,first)
    stores[0].getMatrixAt(0,matrix)
    const mount=new V().setFromMatrixPosition(first)
    const piece=mount.x<0?1:2
    const anchor=new V(piece===1?-4.1:4.1,0,1.6)
    const expected=mount.sub(anchor).applyMatrix4(wreck.parts[piece].matrix)
    const actual=new V().setFromMatrixPosition(matrix)
    assert(actual.distanceTo(expected)<.001)
    assert.deepEqual(stores.map(m=>m.visible?m.count:0),jet.mountedStores.rows.map(m=>m.visible?m.count:0))
    assert.equal(wreck.children.at(-1).visible,jet.pods.visible)
    return matrix.toArray()
  }
  const p=getAt(.46,'MMMMSSFB')
  assert.notDeepEqual(getAt(.62,'PPMMSSSS'),p)
  assert.deepEqual(getAt(.46,'MMMMSSFB'),p)
  wreck.prepare(original.track)
  wreck.peel(original.track.origin,original.track,.46,true)
  assert(torn()[0]&&torn()[3])
  wreck.peel(original.track.origin,original.track,.46,false)
  assert.deepEqual(torn(),[false,false,false,false])
  assert.deepEqual(getAt(.46,'MMMMSSFB'),p)
})

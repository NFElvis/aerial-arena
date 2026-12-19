import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera,Raycaster,Scene,Vector3 as V,Vector4} from 'three'
import {create,clone,step,orientation,position} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {primaryIds,packed} from '../src/payload.ts'
import {Jet,haloMap} from '../src/jet.ts'
import {Effects} from '../src/effects.ts'
import {Wreckage,splitAt} from '../src/wreckage.ts'
import {gunPort,muzzle,clearBarrel} from '../src/gunMount.ts'
import {sampleBurst,BurstPreview} from '../src/gunPreview.ts'
import {interpolate} from '../src/interpolate.ts'
import {outlet} from '../src/projectiles.ts'
import {wingSkin} from '../src/surfaces.ts'
import {pylons} from '../src/pylons.ts'
import {sectionAt} from '../src/planform.ts'
import {anchors} from '../src/stage.ts'

globalThis.Path2D=class{moveTo(){} lineTo(){}}
globalThis.document={createElement(){
  const canvas={}
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(obj,k)=>obj[k]??noop})
  canvas.getContext=()=>ctx
  return canvas
}}
const halo=haloMap()
const game=(jet,gun,pack='--------')=>create(true,1301,{
  blue:packed({jet,gun,missile:'standard'},pack),physics:'realistic'
})
const xyz=o=>new V(o.x,o.y,o.z)
const same=(a,b,e=1e-6)=>assert.ok(a.distanceTo(b)<e,a.toArray()+' vs '+b.toArray())

test('五机四炮从各自机肩或机腹出火，满舵时前翼不封住射线，近景和远景保留原预算',()=>{
  const sites=new Set()
  for(const id of jetIds){
    const jet=new Jet(0,halo,id),port=gunPort(id),cast=new Raycaster()
    sites.add(port.toArray().join(','))
    jet.updateMatrixWorld(true)
    const skin=jet.skinPanels.map(p=>p.mesh)
    const down=new V(0,-Math.sign(port.y),0)
    cast.set(port,down)
    const hit=cast.intersectObjects(skin,false)[0]
    assert.ok(hit&&hit.distance>.035&&hit.distance<.16,id+' should seat just above the shoulder')
    for(const pitch of [-1,0,1])for(const roll of [-1,0,1]){
      jet.controls.pose({realistic:true,lift:pitch,turn:roll,surfacePitch:pitch,surfaceRoll:roll},220,new Vector4(),1)
      jet.controls.geometry.boundingSphere=null
      for(const dy of [-.032,0,.032]){
        cast.set(port.clone().setY(port.y+dy),new V(0,0,-1))
        assert.equal(cast.intersectObjects(skin,false).length,0,[id,pitch,roll,dy].join('/'))
      }
    }
    for(const gun of primaryIds){
      const a=game(id,gun,'MMMMMMMM').p[0]
      Object.assign(a,{pitch:.67,yaw:2.56,bank:-2.71,flash:2})
      jet.detail(510);jet.update(a,1)
      const mount=jet.primary,g=mount.geometry
      assert.ok(mount.visible&&g.index.count>0&&g.groups.length===0)
      same(mount.localToWorld(new V()),muzzle(a))
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
      let draws=0,vertices=0,faces=0
      jet.traverseVisible(o=>{
        if(!o.geometry)return
        draws++;vertices+=o.geometry.attributes.position.count
        faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.count??1)
      })
      assert.ok(draws<=17&&vertices<21000&&faces<26000,[id,gun,draws,vertices,faces].join('/'))
      jet.update(a,2);assert.equal(mount.geometry,g)
      jet.detail(10);assert.ok(!jet.airframe.visible)
    }
  }
  assert.equal(sites.size,jetIds.length)
})

test('隼影两翼的收边落在进气道上方，挂架贴合五种机翼的固定段',()=>{
  for(const side of [-1,1]){
    const sheets=[],trim=[],edge={}
    wingSkin('falcon',side,{add:g=>sheets.push(g),flap(){},edge,surface:(p,m)=>{if(m===edge)trim.push(...p)}})
    const top=sheets[0].attributes.position
    assert.ok(top.getY(0)<.18&&top.getZ(0)>-4.1)
    assert.ok(trim.length&&trim.every(([x])=>Math.abs(x)>2.4))
  }
  for(const id of jetIds){
    const shapes=[],silver={}
    pylons(id,{add:g=>shapes.push(g),surface(){},silver})
    for(const [i,{x,z}] of anchors(id).entries()){
      const p=shapes[2*i].attributes.position
      const [,front,rear,level]=sectionAt(id,Math.abs(x))
      assert.ok(front<z&&z<rear)
      for(let k=p.count-8;k<p.count;k++){
        assert.ok(Math.abs(p.getY(k)-level)<.001)
        const [,a,b]=sectionAt(id,Math.abs(p.getX(k)))
        const t=(p.getZ(k)-a)/(b-a)
        assert.ok(t>0&&t<.742,[id,i,t].join('/'))
      }
    }
  }
})

test('主炮和两侧双岚各自亮起，插帧的三个起点独立，首段末端和下一步仍是实录',()=>{
  const s=game('falcon','stream','PPMM----'),frames=[clone(s)]
  const fx=new Effects(new Scene()),cam=new PerspectiveCamera(58,1,.1,5000)
  step(s,[{fire:true},{}]);frames.push(clone(s))
  const a=s.p[0],initial=clone(s)
  cam.position.copy(position(a)).add(new V(0,7,-9));cam.lookAt(position(a))
  cam.updateMatrixWorld()
  fx.draw(s,frames,cam,720,0)
  assert.equal(fx.muzzles.count,3)
  const part=interpolate(frames[0],s,.38),matrix=new Matrix4()
  for(const [i,[lane,gun]] of [[-1,'stream'],[-1,'pod'],[-2,'pod']].entries()){
    fx.muzzles.getMatrixAt(i,matrix)
    same(new V().setFromMatrixPosition(matrix),muzzle(a,lane,gun),.001)
    const p=part.projectiles.find(b=>b.lane===lane&&b.gun===gun)
    same(xyz(p),muzzle(part.p[0],lane,gun))
    same(xyz(s.projectiles.find(b=>b.lane===lane&&b.gun===gun)),outlet(a,lane,gun))
  }
  assert.deepEqual(s,initial)
  step(s,[{},{}]);frames.push(clone(s))
  const before=frames[1].projectiles.find(o=>o.gun==='stream')
  const current=s.projectiles.find(o=>o.id===before.id)
  for(const f of [.05,.47,1]){
    const frame=interpolate(frames[1],s,f),now=frame.projectiles.find(o=>o.id===before.id)
    const from=xyz(before),to=xyz(now)
    same(to,xyz(before).lerp(xyz(current),f))
    assert.ok(clearBarrel(from,to,frame.p[0],'stream',frames[1].p[0],before.pace))
    same(from,muzzle(frame.p[0]));same(to,muzzle(frames[1].p[0]).lerp(xyz(current),f))
  }
  assert.deepEqual(frames[1],initial)
  assert.deepEqual(s,frames[2])
})

test('机库慢放读取独立试射，切枪和回拨能关闭炮门，残骸继续挂在原机肩',()=>{
  const jet=new Jet(0,halo,'falcon'),scene=new Scene(),preview=new BurstPreview(scene)
  const wreck=new Wreckage(jet)
  for(const gun of primaryIds){
    const frames=sampleBurst('falcon',gun),shot=frames.find(p=>p.power)
    assert.ok(shot&&frames[0].a.shots===0)
    assert.equal(frames.filter(p=>p.power).length,frames.at(-1).a.shots)
    assert.deepEqual(sampleBurst('falcon',gun),frames)
    preview.play('falcon',gun)
    for(let i=0;i<10;i++)preview.advance(1/24)
    assert.ok(preview.playing&&scene.children.some(p=>p.visible))
    preview.stop()
    assert.ok(!preview.playing&&scene.children.every(p=>!p.visible))
    const a={...shot.a,bank:.81,pitch:.4,life:0}
    jet.update(a,1);wreck.pose(a,splitAt);wreck.updateMatrixWorld()
    const panel=wreck.children.find(o=>o.geometry===jet.primary.geometry)
    assert.ok(panel?.visible)
    same(panel.localToWorld(new V()),gunPort('falcon').applyQuaternion(orientation(a)).add(position(a)))
    const g=jet.primary.geometry
    assert.ok(jet.primary.visible&&jet.primary.gate.value===1)
    jet.update(frames[0].a,0)
    assert.equal(jet.primary.visible,false);assert.equal(jet.primary.gate.value,0)
    assert.equal(g,jet.primary.geometry)
  }
})

test('五机炮门隐藏整个外壳，飞萤与逆翎采用下置炮位，切回未开火的录像帧不留黑洞',()=>{
  for(const jet of jetIds){
    const port=gunPort(jet),model=new Jet(0,halo,jet)
    assert.equal(port.y<0,jet==='raven'||jet==='wisp')
    const main=model.primary
    for(const gun of primaryIds){
      const frames=sampleBurst(jet,gun),first=frames[0].a,shot=frames.find(f=>f.power).a
      for(const [p,on] of [[first,false],[shot,true],[first,false]]){
        model.update(p,.5)
        assert.equal(main.visible,on,jet+'/'+gun)
        assert.equal(main.gate.value,+on)
      }
      main.inspect=true;model.update(first,1)
      assert.ok(main.visible)
      const a=main.geometry.attributes.position
      for(let i=0;i<a.count;i++){
        assert.ok(Math.abs(a.getX(i))<.123&&Math.abs(a.getY(i))<.24&&Math.abs(a.getZ(i))<.39,jet+'/'+gun+' floating hardware')
      }
      main.inspect=false;model.fromSeat(true);model.update(shot,1)
      assert.equal(main.visible,false)
      assert.equal(main.gate.value,0)
      model.fromSeat(false)
    }
  }
})

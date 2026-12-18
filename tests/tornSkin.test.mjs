import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Vector3 as V} from 'three'
import {create,orientation,position} from '../src/core.ts'
import {Jet,haloMap} from '../src/jet.ts'
import {jetIds} from '../src/fleet.ts'
import {fragmentPosition,splitAt,Wreckage} from '../src/wreckage.ts'
import {tornSkin} from '../src/tornSkin.ts'

test('断边只跟随两片共同的实际边，不给本来就敞开的边或只碰顶点的面加碎屑',()=>{
  function section(part,values){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(values,3))
    geometry.setIndex([0,1,2])
    return {part,geometry}
  }
  const anchors=[new V(),new V(),new V()]
  const x=2.34
  const a=section(0,[x,0,-1, x,0,1, x-1,0,0])
  const b=section(1,[x,0,1, x,0,-1, x+1,0,0])
  const c=section(2,[x,0,1, x+1,0,1, x+1,0,2])
  assert.deepEqual(tornSkin([a,c],anchors,1),[undefined,undefined,undefined])
  const out=tornSkin([a,b,c],anchors,1)
  assert.ok(out[0]&&out[1]&&!out[2])
  assert.deepEqual(tornSkin([a,b,c],anchors,1,2),[undefined,undefined,undefined])
  assert.deepEqual(tornSkin([a,b,c],anchors,1,1).map(Boolean),[true,true,false])
  for(const mesh of out.slice(0,2)){
    assert.equal(mesh.visible,false)
    assert.ok(mesh.geometry.boundingSphere.radius<1.1)
    const pos=mesh.geometry.attributes.position
    assert.ok([...pos.array].every(Number.isFinite))
    assert.ok([...mesh.geometry.attributes.normal.array].every(Number.isFinite))
    assert.equal(pos.count,mesh.geometry.attributes.color.count)
    // Every triangle is attached to the known border (x=2.34, y=0).
    for(let j=0;j<pos.count;j+=3){
      assert.ok([j,j+1,j+2].some(i=>Math.abs(pos.getX(i)-x)<1e-6&&pos.getY(i)===0))
    }
  }
})

test('五机均为原四片；中心不变、附加翻转可见且回拨、关闭或仅折翼恢复',t=>{
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  globalThis.Path2D=class{moveTo(){}lineTo(){}}
  globalThis.document={createElement(){
    const canvas={},ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
      {get:(obj,k)=>obj[k]??noop})
    canvas.getContext=()=>ctx
    return canvas
  }}
  const glow=haloMap(),at=splitAt+.72
  for(const id of jetIds){
    const a=create().p[0],jet=new Jet(0,glow,id)
    Object.assign(a,{jet:id,bank:.81,pitch:.4,life:0,vz:-170})
    jet.update(a,1)
    const w=new Wreckage(jet),base=new Wreckage(jet)
    const snap=obj=>obj.parts.map(p=>[p.position.toArray(),p.quaternion.toArray()])
    const original=base.parts.map(p=>p.children.length)
    const added=obj=>obj.parts.flatMap((p,i)=>p.children.slice(original[i]))
    const rims=obj=>added(obj).filter(m=>!m.material.transparent)
    const heat=obj=>added(obj).filter(m=>m.material.transparent)
    const path={kind:'wing',side:1,origin:a,samples:[{p:position(a),q:orientation(a)}],limit:Infinity}
    w.pose(a,0,true)
    assert.equal(w.visible,false)
    assert.equal(rims(w).length,0)
    w.pose(a,splitAt,true);base.pose(a,splitAt)
    assert.deepEqual(snap(w),snap(base))
    assert.equal(rims(w).length,0)
    const timer=performance.now()
    w.pose(a,at,true)
    t.diagnostic(id+' '+(performance.now()-timer).toFixed(1)+' ms '+rims(w).map(x=>x.geometry.attributes.position.count/3).join('/')+' rim triangles')
    assert.equal(w.parts.length,4)
    assert.equal(rims(w).length,4)
    assert.deepEqual(w.seams.map(s=>s.part),[0,3])
    assert.equal(heat(w).length,2)
    assert(heat(w).every(x=>x.visible&&x.geometry.attributes.position.count<=18))
    assert.ok(rims(w).every(x=>x.visible&&x.geometry.attributes.position.count<7200))
    base.pose(a,at)
    for(const [i,p] of w.parts.entries()){
      assert.deepEqual(p.position.toArray(),fragmentPosition(new V(),a,orientation(a),i,at).toArray())
      const angle=p.quaternion.angleTo(base.parts[i].quaternion)
      assert.ok(angle>(i===0?.24:.7)&&angle<1.6,id+' '+i+' '+angle)
    }
    const first=snap(w)
    w.pose(a,1.3,true);w.pose(a,at,true)
    assert.deepEqual(snap(w),first)
    w.pose(a,at,false)
    assert.deepEqual(snap(w),snap(base))
    assert.ok(added(w).every(x=>!x.visible))
    w.pose(a,at,true);w.peel(a,path,at);base.peel(a,path,at)
    assert.deepEqual(snap(w),snap(base))
    assert.ok(added(w).every(x=>!x.visible))
  }
})

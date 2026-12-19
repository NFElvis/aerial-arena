import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {jetIds} from '../src/fleet.ts'
import {Jet,haloMap} from '../src/jet.ts'
import {fuselage,tailStation} from '../src/hulls.ts'
import {nozzles} from '../src/nozzles.ts'
import {canopy,wingSkin} from '../src/sculpt.ts'
import {exterior} from '../src/outerShape.ts'
import {noses,sectionAt,tails,wings} from '../src/planform.ts'

// Only stub 2D texture painting. Bounds below come from actual 3D vertices,
// not the declared length or the framing used to present the model.
globalThis.Path2D=class{moveTo(){} lineTo(){}}
globalThis.document={createElement(){
  const canvas={}
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(obj,k)=>obj[k]??noop})
  canvas.getContext=()=>ctx
  return canvas
}}

const close=(x,y,tol=.001)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
test('五机中立外形按实际网格核对长度、翼展和座舱占比，远近景保持轮廓',()=>{
  // Original span & simulation nose; target ranges for the separate artwork.
  const spec={
    falcon:[13.70,-10,1.38,1.40],wisp:[12.36,-8.76,1.36,1.42],volt:[14.22,-12.65,1.47,1.49],
    orca:[17.76,-9.65,.99,1.01],raven:[15.16,-10.15,1.26,1.31]
  }
  const glow=haloMap()
  for(const id of jetIds){
    const jet=new Jet(0,glow,id),bounds=new Box3()
    const [original,reference,min,max]=spec[id]
    jet.updateMatrixWorld(true)
    let glass
    // Direct meshes are the batched skin, glazing and moving parts; exclude
    // transient trails, lighting and the non-airframe child groups.
    for(const m of jet.airframe.children){
      if(!m.isMesh||!m.visible||jet.mist.includes(m))continue
      const box=new Box3().setFromObject(m,true)
      bounds.union(box)
      if(m.material.isMeshPhysicalMaterial)glass=box
    }
    const {x:span,z:length}=bounds.getSize(new Vector3())
    close(noses[id],reference);close(span,original)
    close(bounds.min.z,exterior[id].nose);close(bounds.max.z,exterior[id].tail)
    assert.ok(length/span>=min&&length/span<=max,id+' length/span '+length/span)
    assert.ok(glass&&!glass.isEmpty())
    const fraction=(glass.max.z-glass.min.z)/length
    assert.ok(fraction>.19&&fraction<(id==='orca'?.235:.22),id+' canopy '+fraction)
    assert.ok((glass.min.z-bounds.min.z)/length>(id==='orca'?.19:.20))
    jet.detail(30)
    assert.ok(jet.distant.visible&&!jet.airframe.visible)
    const far=new Box3().setFromObject(jet.distant,true)
    close(far.min.z,bounds.min.z);close(far.max.z,bounds.max.z,.075)
    close(far.min.x,bounds.min.x);close(far.max.x,bounds.max.x)
    close(far.max.y,bounds.max.y)
  }
})

test('五机喷口安装环整圈都收在尾段之内，尾焰与金属口同心且保留喷管长度',()=>{
  const glow=haloMap()
  for(const id of jetIds){
    const parts=[]
    fuselage(id,{add:g=>parts.push(g),outline(){}})
    const cap=parts.at(-1).attributes.position
    // Test the actual collar against the projected, non-elliptical contour.
    // Half-width alone misses a rectangular exhaust protruding at the corners.
    const inside=(x,y)=>{
      let odd=false
      for(let i=0,j=cap.count-1;i<cap.count;j=i++){
        const u=cap.getY(i),v=cap.getY(j)
        if((u>y)!==(v>y)&&x<cap.getX(i)+(y-u)*(cap.getX(j)-cap.getX(i))/(v-u))odd=!odd
      }
      return odd
    }
    const jet=new Jet(0,glow,id),spec=nozzles[id]
    const far=jet.distant.geometry.attributes.position
    const rimPoints=new Set()
    for(let i=0;i<far.count;i++)rimPoints.add(new Vector3().fromBufferAttribute(far,i).toArray().join(','))
    for(let i=0;i<cap.count;i++){
      const v=new Vector3().fromBufferAttribute(cap,i)
      assert.ok(rimPoints.has(v.toArray().join(',')),id+' lost the fairing in the far mesh')
    }
    const metal=jet.skinPanels.find(({mesh:{material:m}})=>m.isMeshStandardMaterial&&m.vertexColors&&!m.map)
    const p=metal.full.attributes.position,seat=tailStation(id)
    assert.equal(jet.plumes.length,id==='wisp'?1:2)
    for(const plume of jet.plumes){
      const {x,y,z}=plume.position
      const ring=new Box3(),point=new Vector3()
      let samples=0,aft=-Infinity
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i)
        if(x&&Math.sign(point.x)!==Math.sign(x))continue
        if(Math.abs(point.z-(seat+.017*spec.length))<1e-5){
          assert.ok(inside(point.x,point.y),id+' collar outside the rear skin')
          ring.expandByPoint(point);samples++
        }
        if(Math.abs(point.x-x)<spec.width&&Math.abs(point.y-y)<spec.height)aft=Math.max(aft,point.z)
      }
      assert.ok(samples>=32)
      const center=ring.getCenter(new Vector3()),size=ring.getSize(new Vector3())
      close(center.x,x);close(center.y,y)
      close(size.x,2*.958*plume.scale.x);close(size.y,2*.958*plume.scale.y)
      close(aft-z,.116*spec.length)
    }
  }
})

test('飞萤从翼根到单发喷管逐渐收窄，机腹不再二次鼓起',()=>{
  const parts=[]
  fuselage('wisp',{add:g=>parts.push(g),outline(){}})
  const p=parts[0].attributes.position,rows=new Map()
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)
    if(z<.27)continue
    const q=rows.get(z)??{width:0,depth:0}
    q.width=Math.max(q.width,Math.abs(p.getX(i)));q.depth=Math.max(q.depth,-p.getY(i))
    rows.set(z,q)
  }
  const sections=[...rows.values()]
  assert.ok(sections.length>=10)
  for(let i=1;i<sections.length;i++){
    assert.ok(sections[i].width<sections[i-1].width)
    assert.ok(sections[i].depth<=sections[i-1].depth+.002)
  }
  close(sections[0].width,1.537,.02);close(sections.at(-1).width,.913,.015)
})

test('前段收腰、背脊分离和前翼间距来自局部曲面，不依赖整体缩放',()=>{
  const waist={falcon:[-5.62,1.14],wisp:[-3.11,1.05],volt:[-5.17,1.43],
    orca:[-1.19,2.69],raven:[-3.19,1.35]}
  for(const id of jetIds){
    const parts=[],[z,width]=waist[id]
    const {top}=fuselage(id,{add:g=>parts.push(g),outline(){}})
    const p=parts[0].getAttribute('position')
    let half=0
    for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-z)<.001)half=Math.max(half,p.getX(i))
    close(half,width,.055)
    if(id==='volt'||id==='raven')assert.ok(top(1.23,2.8)-top(0,2.8)>(id==='volt'?.32:.55))
  }
  const x=1.88,[,leading,trailing]=sectionAt('wisp',x)
  assert.equal(wings.wisp.length,4);close(leading,-1.73);close(trailing,4.26)
  const sheets=[]
  wingSkin('wisp',1,{add:g=>sheets.push(g),surface(){},flap(){}})
  const p=sheets[0].getAttribute('position'),row=[]
  for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i)-x)<.001)row.push(p.getZ(i))
  const [,a,b,c]=tails.wisp,rear=c[1]+(b[1]-c[1])*(x-c[0])/(b[0]-c[0])
  assert.ok(Math.min(...row)-rear>1)
  close(Math.max(...row),trailing)
})

test('五个收小的舱盖均贴合机背，座舱头盔与面罩不穿出玻璃',()=>{
  const eye=new Vector3(),up=new Vector3(0,1,0),ray=new Raycaster()
  for(const id of jetIds){
    const {top}=fuselage(id,{add(){},outline(){}})
    const head=[],glass=new MeshBasicMaterial({side:DoubleSide})
    let dome
    canopy(id,{glass,add(g,m){
      if(m===glass)dome=new Mesh(g,glass)
      if([0x86877c,0x20252c].includes(m?.color?.getHex()))head.push(g)
    },surface(){}},top)
    const p=dome.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      eye.fromBufferAttribute(p,i)
      assert.ok(eye.y>top(eye.x,eye.z),id+' sill under skin')
    }
    assert.equal(head.length,2)
    for(const part of head){
      const pos=part.getAttribute('position')
      for(let j=0;j<pos.count;j++){
        ray.set(eye.fromBufferAttribute(pos,j),up)
        assert.ok(ray.intersectObject(dome,false)[0]?.distance>.06,id+' pilot through canopy')
      }
    }
  }
})

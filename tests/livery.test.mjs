import assert from 'node:assert/strict'
import test from 'node:test'
import {jetIds} from '../src/fleet.ts'
import {fuselage,keelSheets} from '../src/hulls.ts'
import {paintExtent} from '../src/outerShape.ts'
import {livery,serial,wingFlash} from '../src/livery.ts'
import {DistantHull} from '../src/distant.ts'
import {fins} from '../src/planform.ts'
import {tailBadges} from '../src/airframe.ts'
import {placards} from '../src/sculpt.ts'

test('五机各有翼面图形，两方各有机号和色带，但不改变图形位置或表面材质',()=>{
  const shapes=new Set(),registrations=new Set()
  for(const id of jetIds){
    const draw=team=>{
      const paint=livery(id,team),mask=[]
      wingFlash(id,paint,(x,y)=>[x,y],(points,colour,roughness)=>{
        assert.ok(points.length>=3&&points.flat().every(n=>n>=0&&n<=1))
        mask.push({points,roughness,accent:colour===paint.signal})
      })
      assert.ok(mask.some(c=>c.accent))
      registrations.add(serial(id,team))
      return mask
    }
    const blue=draw(0),red=draw(1)
    assert.deepEqual(blue,red)
    assert.notEqual(livery(id,0).band,livery(id,1).band)
    shapes.add(JSON.stringify(blue.map(m=>m.points)))
  }
  assert.equal(shapes.size,jetIds.length)
  assert.equal(registrations.size,jetIds.length*2)
})

test('机腹两段展开图不覆盖机背，不跨图取样，接缝两侧的法线连续',()=>{
  for(const id of jetIds){
    const parts=[]
    fuselage(id,{add:g=>parts.push(g),outline(){}})
    const {attributes:{position:p,normal:n,uv},index}=parts[0]
    assert.equal(p.count,n.count);assert.equal(p.count,uv.count)
    const patches=keelSheets(id),seen=new Map(),regions=[],used=[0,0,0]
    const {width,length,start}=paintExtent(id)
    let splits=0
    for(let j=0;j<p.count;j++){
      const u=uv.getX(j),v=uv.getY(j)
      assert.ok(0<=u&&u<=1&&0<=v&&v<=1)
      const x=u*1024,y=(1-v)*1280
      const region=1+patches.findIndex(q=>x>=q.left-.001&&x<=q.left+q.width+.001&&
        y>=q.top-.001&&y<=q.top+q.height+.001)
      used[region]++;regions.push(region)
      const point=[p.getX(j),p.getY(j),p.getZ(j)]
      if(!region){
        assert.ok(Math.abs(u-(.5+point[0]/width))<1e-6)
        assert.ok(Math.abs(v-(1-(point[2]-start-point[1]*.09)/length))<1e-6)
      }
      const key=point.join(','),normal=[n.getX(j),n.getY(j),n.getZ(j)]
      if(seen.has(key)){
        assert.deepEqual(normal,seen.get(key))
        splits++
      }else seen.set(key,normal)
    }
    assert.ok(splits>15&&used.every(count=>count>100),id+' missing island or seam')
    for(let i=0;i<index.count;i+=3){
      const r=regions[index.getX(i)]
      assert.equal(r,regions[index.getX(i+1)]);assert.equal(r,regions[index.getX(i+2)])
    }
  }
})

test('双色远景保留翼尖和垂尾标识，不增加材质或改变轮廓',()=>{
  for(const id of jetIds){
    const create=team=>{
      const proxy=new DistantHull()
      fuselage(id,{add(){},outline:(rows,rim)=>proxy.outline(rows,rim)})
      return proxy.build(id,team)
    }
    const a=create(0),b=create(1)
    assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array)
    for(const m of [a,b]){
      const rgb=m.geometry.attributes.color.array
      assert.ok(rgb.every(Number.isFinite)&&rgb.some((n,i)=>i%3===0&&n!==rgb[i+1]))
      assert.ok(!Array.isArray(m.material)&&!m.material.map&&m.material.vertexColors)
      assert.ok(m.geometry.index.count<950*3)
    }
    assert.notDeepEqual(a.geometry.attributes.color.array,b.geometry.attributes.color.array)
  }
})

test('机鼻和垂尾印字各一批，左右独立绕面且与所属飞机编号一致',()=>{
  const original=globalThis.document,printed=[]
  try{
    globalThis.document={createElement(){
      const ctx=new Proxy({fillText:s=>printed.push(s)},{get:(o,k)=>o[k]??(()=>{})})
      return {getContext:()=>ctx}
    }}
    for(const id of jetIds)for(const team of [0,1]){
      const {cheek}=fuselage(id,{add(){},outline(){}})
      printed.length=0
      const objects=[placards(id,team,cheek),tailBadges(team,fins[id],id)]
      assert.equal(printed.filter(s=>s.endsWith(serial(id,team))).length,2)
      for(const m of objects){
        assert.ok(m.isMesh&&m.material.forceSinglePass&&!m.material.depthWrite)
        const {attributes:{position:p},index}=m.geometry
        assert.ok(index.array.every(i=>i<p.count))
        for(let i=0;i<index.count;i+=3){
          const sides=[0,1,2].map(j=>index.getX(i+j)<p.count/2)
          assert.equal(sides[0],sides[1]);assert.equal(sides[0],sides[2])
        }
      }
    }
  }finally{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
})

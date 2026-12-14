import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {jetIds} from '../src/fleet.ts'
import {exterior} from '../src/outerShape.ts'
import {fuselage} from '../src/hulls.ts'

// Inspect the actual skin, before it is batched with wing and fin panels.
// Weld by position for this test only: metal end pieces have split normals.
function capture(id){
  const parts=[],profiles=[]
  const {top,cheek}=fuselage(id,{
    add:geometry=>parts.push(geometry),
    outline:rows=>profiles.push(...rows)
  })
  return {parts,profiles,top,cheek}
}

test('五款连续外壳的两端闭合，镜像一致，无漏边、反向面和退化面',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const id of jetIds){
    const {parts}=capture(id),edges=new Map(),points=new Set()
    assert.equal(parts.length,3)
    for(const g of parts){
      const attr=g.attributes.position
      assert.ok(attr.array.every(Number.isFinite))
      const keys=Array.from({length:attr.count},(_,i)=>a.fromBufferAttribute(attr,i).toArray().join(','))
      for(const k of keys)points.add(k)
      const idx=g.index.array
      for(let i=0;i<idx.length;i+=3){
        a.fromBufferAttribute(attr,idx[i]);b.fromBufferAttribute(attr,idx[i+1]);c.fromBufferAttribute(attr,idx[i+2])
        assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18,id+' collapsed triangle')
        for(let j=0;j<3;j++){
          const x=keys[idx[i+j]],y=keys[idx[i+(j+1)%3]]
          const key=x<y?x+'|'+y:y+'|'+x
          const tally=edges.get(key)??{count:0,balance:0}
          tally.count++;tally.balance+=x<y?1:-1;edges.set(key,tally)
        }
      }
    }
    for(const [edge,t] of edges){
      assert.equal(t.count,2,id+' '+edge)
      assert.equal(t.balance,0,id+' '+edge)
    }
    for(const point of points){
      const [x,y,z]=point.split(',').map(Number)
      assert.ok(points.has([-x,y,z].join(',')),id+' asymmetric '+point)
      assert.ok(z>=exterior[id].nose-.001&&z<=exterior[id].tail+.001,id+' outside silhouette')
    }
  }
})

test('机盖和标识依据同一曲面定位，远景只取简化断面',()=>{
  const signatures=new Set()
  for(const id of jetIds){
    const {parts,profiles,top,cheek}=capture(id)
    assert.ok(profiles.length>=6&&profiles.length<=14)
    assert.equal(profiles[0][0],exterior[id].nose)
    assert.ok(profiles.every(([z,w,h],i)=>w>0&&h>0&&(!i||z>profiles[i-1][0])))
    assert.ok(parts[0].index.count/3<4600)
    const profile=[]
    for(let z=-5.9;z<3.8;z+=.125){
      const crown=top(0,z),side=top(.43,z)
      assert.ok(Number.isFinite(crown+side))
      assert.ok(crown>.16&&crown<1.75)
      assert.equal(side,top(-.43,z))
      if(profile.length)assert.ok(Math.abs(crown-profile.at(-1))<.1,id+' crease at '+z)
      profile.push(crown)
    }
    signatures.add(JSON.stringify(profile))
    assert.ok(cheek.length>=4&&cheek.every(row=>row.length===cheek[0].length))
    for(let i=1;i<cheek.length;i++)assert.ok(cheek[i][0][2]>cheek[i-1][0][2])
  }
  assert.equal(signatures.size,jetIds.length)
})

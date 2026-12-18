import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {frontage} from '../src/harbourCrown.ts'
import {berths,harbourFront} from '../src/harbourFront.ts'
import {buildings,roof,quay} from '../src/regions.ts'
import {settlement} from '../src/realismSettlement.ts'
import {CoastReflection} from '../src/littoral.ts'
import {sun} from '../src/weather.ts'

test('暮湾的会展、沿海码头与渡轮不占用主航道、相邻建筑或低空净空',()=>{
  const geo=harbourFront(),copy=harbourFront()
  const {position,tint,light}=geo.attributes
  assert.equal(berths.length,9)
  assert.equal(tint.count,position.count)
  assert.equal(light.count,position.count)
  assert.ok(position.count/3<16000)
  assert.deepEqual(copy.attributes.position.array,position.array)
  const nearBank=buildings.filter(b=>Math.abs(b.x)<940)
  for(let i=0;i<position.count;i+=3){
    let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
    for(let j=i;j<i+3;j++){
      const x=position.getX(j),y=position.getY(j),z=position.getZ(j)
      assert.ok(x< -510||x>370)
      assert.ok(y<=quay(x,z)+8)
      assert.equal(roof(x,z),0)
      left=Math.min(left,x);right=Math.max(right,x)
      back=Math.min(back,z);front=Math.max(front,z)
    }
    for(const b of nearBank){
      if(right<b.x-b.w/2||left>b.x+b.w/2||front<b.z-b.d/2||back>b.z+b.d/2)continue
      assert.fail('近岸构造与碰撞地块发生重叠 '+b.x+','+b.z)
    }
  }
  geo.dispose();copy.dispose()
})

test('暮湾的河岸和倒影共用塔冠身份，切换地图时释放岸线批次',()=>{
  const mirror=new CoastReflection()
  mirror.change('city',[])
  const initial=new T.Texture(),u={cliffTex:{value:initial},groundTex:{value:initial},
    sky:{value:initial},noiseTex:{value:initial},sun:{value:sun},tm:{value:0},
    overhead:{value:0},shelf:{value:initial}}
  const scene=new T.Scene(),city=settlement('city',scene,u,1)
  const frustum=new T.Frustum(...Array.from({length:6},()=>new T.Plane(new T.Vector3(1,0,0),1e5)))
  city.update(0,false,new T.PerspectiveCamera(),2,frustum)
  const front=scene.getObjectByName('Harbour public waterfront')
  assert.ok(front.isInstancedMesh&&front.count===1)
  const names=new Set()
  for(const [i,b] of buildings.entries()){
    const profile=frontage(b)
    if(profile>=7)names.add(profile)
    assert.equal(mirror.city.instanceColor.getX(i),profile)
  }
  assert.equal(names.size,5)
  const cityMesh=scene.children[0].children.find(mesh=>mesh.count===buildings.length)
  const matrix=new T.Matrix4(),local=new T.Vector3()
  let beacons=0
  for(let i=0;i<cityMesh.count;i++){
    cityMesh.getMatrixAt(i,matrix)
    for(const y of [-.5,.5]){
      local.set(0,y,0).applyMatrix4(matrix)
      assert.equal(local.y,y<0?0:roof(local.x,local.z))
    }
    if(cityMesh.instanceColor.getX(i)>=7)beacons++
  }
  assert.equal(beacons,buildings.filter(b=>frontage(b)>=7).length)
  let released=0
  for(const item of [front,front.material,front.geometry])item.addEventListener('dispose',()=>released++)
  city.dispose()
  mirror.change('coast',[])
  assert.equal(released,3)
  assert.equal(mirror.city,undefined)
  initial.dispose()
})

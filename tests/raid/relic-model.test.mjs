import assert from 'node:assert/strict'
import test from 'node:test'
import {Quaternion,Vector3 as V} from 'three'
import {x01Index,x01Point,x01Pose,X01_Tiles,X01_Nozzle} from '../../src/raid/aceModel01Layout.ts'
import {trace} from '../../src/raid/hitProfile.ts'

const origin={x:0,y:0,z:0,inverse:new Quaternion()}
const through=(sweep,x,z)=>trace({relic:true,sweep},new V(x,11,z),new V(x,-11,z),origin,origin,0)

test('R4 · 余烬两翼在全部 49 个碰撞姿态都能命中，收翼后原翼尖位置能穿过',()=>{
  for(let i=0;i<=48;i++){
    const u=x01Pose(i,48)
    assert.equal(x01Index(u,48),i)
    if(i%6===0)assert.equal(x01Index(u,X01_Tiles-1),i/6)
    for(const side of [-1,1]){
      const [x,,z]=x01Point(u,side,16.84,.57,3.2)
      const hit=through(u,x,z)
      assert.equal(hit.hit,'wing')
      assert.equal(hit.side,side)
      assert.equal(through(u,side*X01_Nozzle[0],15.2).powerBay,true)
    }
    assert.equal(through(u,0,15.2).hit,undefined)
  }
  const [x,,z]=x01Point(.55,1,16.84,.57,3.2)
  for(const u of [0,1])assert.equal(through(u,x,z).hit,undefined)
})

// node --test tests/raid/ally-contract.test.mjs
// Load the same classic script as the offline preview, without a DOM or GPU.
// Do not compare against a fixed mesh, material palette or box count.
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import * as THREE from 'three'

const file=new URL('../../examples/boss-lab/行岳.js',import.meta.url)
const browser={}
browser.window=browser
runInNewContext(readFileSync(file,'utf8'),browser,{filename:'examples/boss-lab/行岳.js'})
const parts=['hull','shell','trackL','trackR','radar','turretL','turretR','engine','mainGun','breech']
const anchors=[...parts,'muzzle','pivot']
const point=node=>node.getWorldPosition(new THREE.Vector3())
const eps=1e-6

function move(model,values={}){
  model.pose({time:0,yaw:0,pitch:0,recoil:0,broken:{},...values})
  model.root.updateMatrixWorld(true)
}
function create(){
  assert.equal(typeof browser.createXingYue,'function','需要暴露 window.createXingYue(THREE)')
  const model=browser.createXingYue(THREE)
  assert.ok(model?.root?.isObject3D,'root 必须是场景节点')
  assert.equal(typeof model.pose,'function','缺少 pose(state)')
  move(model)
  return model
}

test('行岳 · 十个独立部件、十二个锚点均接在整机上，左右与约定坐标一致',()=>{
  const m=create(),tree=new Set()
  m.root.traverse(o=>tree.add(o))
  for(const id of parts)assert.ok(m.parts[id]?.isGroup&&tree.has(m.parts[id]),'缺少部件组 '+id)
  assert.equal(new Set(parts.map(id=>m.parts[id])).size,parts.length,'不同部件共用了同一组')
  for(const id of anchors){
    const node=m.anchors[id]
    assert.ok(node?.isObject3D&&tree.has(node),'缺少锚点 '+id)
    assert.ok(node.matrixWorld.elements.every(Number.isFinite),'锚点变换异常 '+id)
  }
  for(const base of ['track','turret']){
    assert.ok(point(m.anchors[base+'L']).x<0,base+'L 应在左侧')
    assert.ok(point(m.anchors[base+'R']).x>0,base+'R 应在右侧')
  }
})

test('行岳 · 每一部件有有效覆盖盒，整组位移时盒中心与朝向跟随',()=>{
  const m=create()
  assert.ok(Array.isArray(m.boxes),'boxes 应为数组')
  for(const [i,{id,node,size}] of m.boxes.entries()){
    const label='盒 '+i+' / '+id
    assert.ok(parts.includes(id),label+' 的部件编号无效')
    assert.ok(Array.isArray(size)&&size.length===3&&Array.from(size).every(n=>Number.isFinite(n)&&n>0),label+' 需要正数宽高长')
    assert.ok(node?.isObject3D&&node.matrixWorld.elements.every(Number.isFinite)&&node.matrixWorld.determinant()!==0,label+' 的变换不可用')
  }
  for(const id of parts){
    const group=m.parts[id],own=m.boxes.filter(b=>b.id===id)
    assert.ok(own.length,'缺少 '+id+' 的碰撞盒')
    // Move the exported part as a whole. No assumptions about nested actuators.
    const local=()=>own.map(({node})=>group.matrixWorld.clone().invert().multiply(node.matrixWorld))
    const before=local()
    group.position.x+=2
    group.rotateY(.31)
    m.root.updateMatrixWorld(true)
    local().forEach((mat,j)=>assert.ok(mat.elements.every((n,k)=>Math.abs(n-before[j].elements[k])<eps),
      id+' 第 '+(j+1)+' 个碰撞盒没有随部件移动'))
  }
})

test('行岳 · 正偏航向左，正俯仰抬头，炮口、尾闩与滑动盒沿局部炮轴后坐',()=>{
  const m=create()
  function sample(yaw,pitch,recoil){
    move(m,{yaw,pitch,recoil})
    const position=id=>point(m.anchors[id])
    return {pivot:position('pivot'),muzzle:position('muzzle'),breech:position('breech'),
      boxes:m.boxes.map(({node})=>point(node))}
  }
  const rest=sample(0,0,0),yaw=.46,pitch=.24
  const left=sample(yaw,0,0),raised=sample(yaw,pitch,0),back=sample(yaw,pitch,1)
  const barrel=p=>p.muzzle.clone().sub(p.pivot)
  assert.ok(barrel(rest).z<0,'零角时炮口应位于俯仰轴前方')
  assert.ok(barrel(left).x<barrel(rest).x-eps,'正偏航时炮口应向左')
  assert.ok(barrel(raised).y>barrel(left).y+eps,'正俯仰时炮口应抬高')
  assert.ok(raised.pivot.distanceTo(back.pivot)<eps,'俯仰轴不应跟着炮管滑退')
  const axis=new THREE.Vector3(0,0,1).applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ'))
  const slides=(a,b)=>a.distanceTo(b)>eps&&b.clone().sub(a).normalize().dot(axis)>.999
  for(const name of ['muzzle','breech'])assert.ok(slides(raised[name],back[name]),name+' 后坐方向或行程错误')
  for(const id of ['mainGun','breech']){
    assert.ok(m.boxes.some((b,i)=>b.id===id&&slides(raised.boxes[i],back.boxes[i])),id+' 没有随动的后坐碰撞盒')
  }
})

// Compare the same model with itself. UUIDs, tessellation and artistic
// placement can change freely between revisions.
function snapshot(m){
  m.root.updateMatrixWorld(true)
  const values=[]
  m.root.traverse(o=>{
    values.push(Number(o.visible),...o.matrixWorld.elements)
    if(o.isInstancedMesh){
      values.push(o.count)
      for(const attribute of [o.instanceMatrix,o.instanceColor])if(attribute)
        for(let i=0;i<o.count*attribute.itemSize;i++)values.push(attribute.array[i])
    }
    for(const mat of Array.isArray(o.material)?o.material:[o.material])if(mat){
      values.push(mat.opacity)
      if(mat.color)values.push(...mat.color.toArray())
      if(mat.emissive)values.push(...mat.emissive.toArray())
    }
  })
  for(const b of m.boxes)values.push(...b.size)
  assert.ok(values.every(Number.isFinite),'姿态含无效数值')
  return values
}
function same(before,after,label){
  assert.equal(after.length,before.length,label+' · 节点或实例数量改变')
  const i=after.findIndex((n,i)=>Math.abs(n-before[i])>eps)
  assert.equal(i,-1,label+' · 第 '+i+' 个姿态数值改变')
}
const earlier={time:1.48,yaw:-.38,pitch:.17,recoil:.41,broken:{trackL:true,radar:true}}
const later={time:9.24,yaw:.59,pitch:.35,recoil:.96,broken:{mainGun:true,breech:true,engine:true,trackR:true}}

test('行岳 · 跨过多次损毁后倒带，姿态和完好状态均可复现',()=>{
  const m=create(),rest=snapshot(m)
  move(m,earlier)
  const first=snapshot(m)
  move(m,later)
  for(const id of parts)move(m,{time:11,broken:{[id]:true}})
  move(m,earlier)
  same(first,snapshot(m),'同一时刻倒带')
  move(m)
  same(rest,snapshot(m),'恢复完好状态')
})

test('行岳 · 两个实例可并排放置，调整和损毁互不影响',()=>{
  const a=create(),b=create()
  const objects=new Set()
  a.root.traverse(n=>objects.add(n))
  b.root.traverse(n=>assert.ok(!objects.has(n),'两台模型共享了场景节点'))
  move(a,earlier)
  const first=snapshot(a)
  b.root.position.set(31,17,-43)
  move(b,later)
  same(first,snapshot(a),'乙机移动或损毁影响甲机')
  const second=snapshot(b)
  move(a)
  same(second,snapshot(b),'甲机复位影响乙机')
})

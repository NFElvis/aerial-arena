import test from 'node:test'
import assert from 'node:assert/strict'
import {HZ,clone} from '../src/core.ts'
import {sense} from '../src/e6/observe.ts'
import {chooseStores} from '../src/e8/storesPilot.ts'
import {e8Step as fly} from '../tools/envelope/physical.mjs'
import {missiles} from '../src/e8/weapons.ts'

function stage(pack,missile,d,head=false){
  const kit={jet:'falcon',gun:'classic',pack,missile}
  const s=fly.create(false,2812,{physics:'realistic',blue:kit,red:kit,map:'coast'})
  for(const [i,p] of s.p.entries()){
    Object.assign(p,{x:0,y:1700,z:1600-i*d,yaw:i&&head?Math.PI:0,speed:205})
    fly.trim(p)
  }
  assert.equal(s.p[0].pack,pack)
  const o=sense(s,0)
  assert.ok(o.visible)
  return {s,o}
}
test('E8 · 叠羽和岩鹰放过满距迎头，保留给同向追击，机头对准但航迹偏离仍留弹',()=>{
  for(const [pack,card,d] of [['DD------','twin',2480],['RR------','comet',3060]]){
    const front=stage(pack,card,d,true).o,tail=stage(pack,card,820).o
    for(const skill of ['hunter','ace']){
      assert.equal(fly.bot(front,skill).missile,false)
      assert.equal(fly.bot(tail,skill).missile,true)
    }
    const held=structuredClone(tail)
    Object.assign(tail.self,{vx:160,vz:-125})
    assert.equal(chooseStores(tail).missile,false)
    assert.equal(chooseStores(held).missile,true)
  }
})
test('E8 · 优先保留可用锁，放弃不合适的长空近距锁，挂架未恢复不发射',()=>{
  const {o}=stage('MMMMSSLB','horizon',680)
  o.self.lock=missiles.horizon.lock
  assert.deepEqual(chooseStores(o),{missile:true,select:'swift'})
  o.self.missile='swift'
  assert.equal(chooseStores(o).select,undefined)
  o.self.recycle=60
  assert.equal(chooseStores(o).missile,false)
  assert.equal(chooseStores(o).select,undefined)
  o.self.rockets=0
  assert.equal(chooseStores(o).missile,false)
})
test('E8 · 两格武器使用真实锁定，快照重放保留齐射和挂架时钟',()=>{
  for(const [pack,id,count] of [['DD------','twin',2],['RR------','comet',1]]){
    const {s}=stage(pack,id,820)
    const snapshot=clone(s)
    for(let t=0;t<missiles[id].lock;t++){
      const cmd=fly.bot(sense(s,0),'ace')
      assert.equal(cmd.missile,true)
      assert.equal(s.p[0].rocketHits,0)
      assert.equal(s.projectiles.filter(p=>p.card).length,0)
      for(const m of [s,snapshot])fly(m,[{lever:.26,missile:cmd.missile,select:cmd.select},{lever:.26}])
    }
    assert.deepEqual(s,snapshot)
    assert.equal(s.projectiles.filter(p=>p.card===id).length,count)
    assert.equal(s.p[0].recycle,3*HZ)
  }
})
test('E8 · 飞行员不读取对方诱饵或隐蔽目标的私有状态',()=>{
  const {o}=stage('RR------','comet',910)
  const decision=fly.bot(o,'ace')
  for(const key of ['flareCD','flares','flareAge','boostWait','turn','engine'])
    Object.defineProperty(o.other,key,{get(){throw Error(key)}})
  assert.deepEqual(fly.bot(o,'ace'),decision)
  const masked={...o,visible:false,lastSeen:null}
  const search=fly.bot(masked,'ace')
  assert.ok(!search.missile&&!search.fire&&!search.pod)
})

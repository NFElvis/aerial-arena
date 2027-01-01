import test from 'node:test'
import assert from 'node:assert/strict'
import {arm141,match141,recommendation141,training141} from '../../src/raid/armament141.ts'
import {assigned,opponents} from '../../src/challengers.ts'
import {recipes} from '../../src/payload.ts'
import {jetIds} from '../../src/fleet.ts'

test('九位特邀驾驶员沿用名册武备，五种玩家机型均保持原样',()=>{
  for(const battle of [true,false])for(const id of opponents){
    const weapons=recommendation141(id,battle)
    assert.ok(weapons)
    for(const jet of jetIds){
      const old={jet,gun:'laser',missile:'standard',pack:'MMMMSSLB'}
      const next=arm141(old,weapons)
      assert.deepEqual(next,{...assigned(id),jet})
      assert.equal(old.pack,'MMMMSSLB')
    }
  }
  assert.equal(recommendation141('voyager',true).missile,'horizon')
})

test('雁阵按模式选取已测武备，训练机与自编程序不写入无依据的推荐',()=>{
  assert.deepEqual(recommendation141('wing14',true),{gun:'classic',pack:'MMMMSSLB',missile:'standard'})
  assert.deepEqual(recommendation141('wing14',false),{gun:'classic',pack:'PPDDRRBB',missile:'comet'})
  for(const id of ['rookie','benchmark','evade','guns','armed','custom','unknown'])
    assert.equal(recommendation141(id,true),undefined)
  assert.equal(training141('evade'),'仅规避')
  assert.equal(training141('guns'),'仅主炮')
  assert.equal(training141('armed'),undefined)
})

test('逐个核对九个预设，手改挂点与只改首选弹种可分别辨认',()=>{
  const plans=[...recipes,{name:'纯炮',pack:'FFBB----',first:'standard'}]
  for(const [i,p] of plans.entries()){
    const k={jet:'volt',gun:'classic',pack:p.pack,missile:p.first}
    assert.deepEqual(match141(k,plans),{index:i,variant:undefined})
  }
  const altered=pack=>match141({jet:'volt',gun:'stream',pack,missile:'standard'},plans)
  assert.deepEqual(altered('DDDDMSNB'),{index:plans.length,variant:'双发'})
  assert.deepEqual(altered('MMMSSLB-'),{index:plans.length,variant:undefined})
  assert.deepEqual(altered('MMMSSSLB'),{index:plans.length,variant:undefined})
})

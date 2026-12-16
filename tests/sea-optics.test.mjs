import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arenaIds} from '../src/catalog.ts'
import {dielectricReflectance,seaReflectance,seaOptics} from '../src/seaOptics.ts'

test('水面对正视角近 2% 反射，接近掠射角时连续增强',()=>{
  assert.ok(Math.abs(seaReflectance-((1.333-1)/(1.333+1))**2)<1e-5)
  assert.equal(dielectricReflectance(1),seaReflectance)
  assert.equal(dielectricReflectance(0),1)
  assert.equal(dielectricReflectance(-.1),1)
  assert.equal(dielectricReflectance(1.1),seaReflectance)
  let reflected=0
  for(let i=100;i>=0;i--){
    const F=dielectricReflectance(i/100)
    assert.ok(F>reflected&&F<=1)
    reflected=F
  }
})
test('六个环境均有独立的连续水面粗糙度和色温设置',()=>{
  const presets=[...seaOptics.matchAll(/if\(biome==(\d)\)\{ micro=vec3\((.*?)\); sunTint=vec3\((.*?)\); \}/g)]
  assert.equal(presets.length,arenaIds.length)
  assert.equal(new Set(presets.map(p=>p[2])).size,arenaIds.length)
  for(const [i,[,index,settings,color]] of presets.entries()){
    assert.equal(Number(index),i)
    const [calm,wind,sun]=settings.split(',').map(Number)
    assert.ok(calm>0&&wind>0&&calm+wind<.25&&sun>0&&sun<2)
    assert(color.split(',').map(Number).every(component=>component>0&&component<=1))
  }
})

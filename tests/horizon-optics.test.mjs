import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {arenaIds} from '../src/catalog.ts'
import {Atmosphere} from '../src/atmosphere.ts'
import {Weather} from '../src/weather.ts'
import {create,clone} from '../src/core.ts'

test('六图远雾和云光随场景同步，寻帧不重烘焙或修改比赛帧',()=>{
  const weather=new Weather(),air=new Atmosphere(weather)
  const cam=new PerspectiveCamera(),scene=new Scene()
  const state=create(true,4),original=clone(state)
  let bakes=0,composites=0
  const renderer={
    autoClear:true, setRenderTarget(target){if(target===air.deck)bakes++},
    render(mesh){if(mesh===air.quad&&mesh.material===air.mix)composites++}
  }
  for(const [index,map] of arenaIds.entries()){
    weather.update(map,29)
    air.draw(renderer,scene,cam,[],state,29,false)
    assert.equal(air.u.biome.value,index)
    assert.equal(bakes,32*(index+1))
    weather.update(map,3)
    air.draw(renderer,scene,cam,[],state,3,false)
    assert.equal(air.u.biome.value,index)
    assert.equal(bakes,32*(index+1))
  }
  assert.equal(composites,2*arenaIds.length)
  assert.deepEqual(state,original)
})

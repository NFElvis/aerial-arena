import test from 'node:test'
import assert from 'node:assert/strict'
import {create} from '../src/core.ts'
import {applyWear} from '../src/damage.ts'
import {defaults,legends} from '../src/bindings.ts'
import {Hud} from '../src/hud.ts'

test('大过载时宽屏和窄屏去掉急转耗速建议，保留过载和受损读数',t=>{
  const previous=globalThis.Path2D
  globalThis.Path2D=class {moveTo(){} lineTo(){}}
  t.after(()=>{if(previous===undefined)delete globalThis.Path2D;else globalThis.Path2D=previous})
  const texts=[],gradient=()=>({addColorStop(){}})
  const g=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,fillText:v=>texts.push(v)},
    {get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>g},legends(defaults()))
  for(const [width,height] of [[1280,720],[780,480]]){
    const s=create(false,0,{map:'coast',physics:'realistic'}),a=s.p[0]
    Object.assign(a,{speed:165,normalG:8.3,load:.91,sustained:.65,speedRate:-8,rollInput:.6})
    const view={width,height,glance:false,project:()=>({x:width/2,y:height*.42,back:false})}
    const draw=()=>{
      texts.length=0
      hud.draw(s,view,0,0,['你','雏燕'],false,false,false,[],false,0,false)
      return texts.join('|')
    }
    const clean=draw()
    assert.doesNotMatch(clean,/急转耗速|减小转向/)
    assert.match(clean,/8\.3 G/)
    applyWear(a,{port:44})
    assert.match(draw(),/左翼受损/)
  }
})

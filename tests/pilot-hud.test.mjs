import test from 'node:test'
import assert from 'node:assert/strict'
import {create,EDGE} from '../src/core.ts'
import {applyWear} from '../src/damage.ts'
import {defaults,legends} from '../src/bindings.ts'
import {Hud} from '../src/hud.ts'
import {amber} from '../src/hudCanvas.ts'

function instrumentPanel(t){
  const previous=globalThis.Path2D
  globalThis.Path2D=class {moveTo(){} lineTo(){}}
  t.after(()=>{if(previous===undefined)delete globalThis.Path2D;else globalThis.Path2D=previous})
  const texts=[],gradient=()=>({addColorStop(){}})
  const g=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,fillText:v=>texts.push([v,g.fillStyle])},
    {get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>g},legends(defaults()))
  return (s,{width=1280,height=720,watch=false,camera=0}={})=>{
    const view={width,height,glance:false,project:()=>({x:width/2,y:height*.42,back:false})}
    texts.length=0
    hud.draw(s,view,0,camera,['你','雏燕'],watch,watch,false,[],0,false)
    return new Map(texts)
  }
}

test('大过载时宽屏和窄屏去掉急转耗速建议，保留过载和受损读数',t=>{
  const panel=instrumentPanel(t)
  for(const [width,height] of [[1280,720],[780,480]]){
    const s=create(false,0,{map:'coast',physics:'realistic'}),a=s.p[0]
    Object.assign(a,{speed:165,normalG:8.3,load:.91,sustained:.65,speedRate:-8,rollInput:.6})
    const draw=()=>[...panel(s,{width,height}).keys()].join('|')
    const clean=draw()
    assert.doesNotMatch(clean,/急转耗速|减小转向/)
    assert.match(clean,/8\.3 G/)
    applyWear(a,{port:44})
    assert.match(draw(),/左翼受损/)
  }
})

test('俯冲、失速、迎角和三个越界方向都只显示状态，仍按危险程度排序',t=>{
  const panel=instrumentPanel(t)
  const s=create(false,0,{map:'coast',physics:'realistic'}),a=s.p[0]
  for(const view of [{},{width:780,height:480,camera:3},{watch:true}]){
    const check=(patch,expected)=>{
      Object.assign(a,patch)
      const words=[...panel(s,view).keys()]
      assert.deepEqual(words.filter(x=>/^(下降过快|失速|迎角过大|即将越界)/.test(x)),[expected])
    }
    check({x:0,y:130,z:0,vx:0,vy:-95,vz:-135,speed:165,stall:.5,alpha:.33,speedRate:-7},'下降过快')
    check({y:1500,vy:0,mouseAim:true},'失速')
    check({mouseAim:false},'失速')
    check({stall:0,alpha:-.30},'迎角过大')
    for(const vx of [-45,0,45])check({vx,z:135-EDGE,alpha:0},'即将越界')
  }
})

test('低速仅在速度表变色，隼影没有额外文字，也不挡住越界和锁定告警',t=>{
  const panel=instrumentPanel(t)
  const s=create(false,0,{map:'coast',physics:'realistic'}),a=s.p[0]
  for(const patch of [{speed:124,alpha:.21,speedRate:-7,lowEnergy:true},
    {speed:62,alpha:0,speedRate:6},{speedRate:-4,load:.8},{load:.2}]){
    Object.assign(a,patch)
    const lines=panel(s)
    assert.doesNotMatch([...lines.keys()].join('|'),/低速|正在恢复|放缓转向|放缓转弯|加油门/)
    if(a.speed===62)assert.equal(lines.get('223'),amber)
  }
  s.p[1].lock=100
  assert.ok(panel(s).has('本机已被锁定'))
  Object.assign(a,{z:100-EDGE,vz:-62})
  const lines=panel(s)
  assert.ok(lines.has('即将越界')&&!lines.has('本机已被锁定'))
  assert.ok([...lines.keys()].some(s=>s.startsWith('前方边界')))
})

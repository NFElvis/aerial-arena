import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {MeshStandardMaterial,ShaderLib} from 'three'
import {Jet,haloMap} from '../src/jet.ts'
import {create,clone} from '../src/core.ts'
import {jetIds,jetName} from '../src/fleet.ts'
import {flightRevision} from '../src/airdata.ts'
import {exterior} from '../src/outerShape.ts'
import {Hud} from '../src/hud.ts'
import {defaults,legends} from '../src/bindings.ts'
import {handlingChecks} from '../tools/envelope/profile.mjs'
import {reverse,manualRoll,mouseTurn} from '../tools/envelope/measure.mjs'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const context=(canvas,text=[])=>new Proxy({
  canvas,createLinearGradient:gradient,createRadialGradient:gradient,fillText:t=>text.push(t)
},{get:(obj,k)=>obj[k]??noop})

test('战损覆盖漆面与舵面，透明座舱和内饰独立，回拨后能消除损伤',t=>{
  const path=globalThis.Path2D,doc=globalThis.document
  t.after(()=>{globalThis.Path2D=path;globalThis.document=doc})
  globalThis.Path2D=class{moveTo(){}lineTo(){}}
  globalThis.document={createElement(){
    const canvas={},g=context(canvas)
    canvas.getContext=()=>g
    return canvas
  }}
  const glow=haloMap()
  for(const id of jetIds){
    const jet=new Jet(0,glow,id),a=create(true,0,{physics:'realistic',blue:{jet:id}}).p[0]
    const painted=[]
    let canopy=false,hardware=false
    for(const {mesh:{material:m}} of jet.skinPanels){
      if(!(m instanceof MeshStandardMaterial))continue
      const {vertexShader,fragmentShader}=ShaderLib.physical
      const shader={vertexShader,fragmentShader,uniforms:{}}
      m.onBeforeCompile(shader)
      if(!m.map){
        canopy||=m.transparent
        hardware||=m.vertexColors
        assert.ok(!shader.uniforms.wear&&!shader.uniforms.shellDamage)
      }else{
        const u=shader.uniforms
        assert.equal(u.wearBounds.value.x,exterior[id].glass[0])
        assert.ok(u.wearBounds.value.z>=2.68*exterior[id].glass[2])
        assert.ok(shader.fragmentShader.includes('wearBounds')&&shader.fragmentShader.includes('soot'))
        painted.push(u)
      }
    }
    assert.ok(canopy&&hardware)
    assert.equal(painted.length,3)
    assert.equal(jet.controls.material.defines.CONTROL_SKIN,1)
    const rest=jet.controls.geometry.getAttribute('restPoint').array
    const neutral=rest.slice()
    jet.update({...a,port:.8,engine:.4,hull:1},9)
    jet.controls.pose({...a,manual:true,surfaceRoll:.86,turn:.86},210,painted[0].wear.value,1)
    assert.deepEqual(rest,neutral)
    assert.notDeepEqual(jet.controls.geometry.getAttribute('position').array,neutral)
    for(const u of painted){
      assert.equal(u.shellDamage.value,1)
      assert.deepEqual(u.wear.value.toArray(),[.8,0,.4,0])
    }
    jet.update(a,0)
    for(const u of painted){
      assert.equal(u.shellDamage.value,0)
      assert.deepEqual(u.wear.value.toArray(),[0,0,0,0])
    }
  }
})

test('盲飞统一显示试飞机，保留读数，不泄露机型或开局计时',()=>{
  const text=[],g=context({},text)
  const hud=new Hud({getContext:()=>g},legends(defaults()))
  hud.blind=true
  for(const jet of jetIds)for(const camera of [0,3]){
    const s=create(true,0,{physics:'realistic',blue:{jet}}),copy=clone(s)
    const view={width:1280,height:720,glance:false,project:()=>({x:640,y:310,back:false})}
    text.length=0
    hud.draw(s,view,0,camera,['你',''],false,false,false,[],false,0,false)
    assert.ok(text.includes('试飞机')&&text.includes('100%'))
    assert.ok(!text.some(t=>/\d\d:\d\d/.test(t)||jetIds.some(j=>String(t).includes(jetName(j)))))
    assert.deepEqual(s,copy)
  }
})

test('五机档案与正常游戏逐帧实飞一致，发动机与左翼损伤有各自可测的代价',async()=>{
  const record=JSON.parse(await readFile(new URL('../docs/reports/flight-v350.json',import.meta.url),'utf8'))
  assert.equal(record.revision,flightRevision)
  assert.equal(record.samples.length,jetIds.length*3)
  for(const jet of jetIds)for(const y of [1000,2250,3000]){
    const r=record.samples.find(s=>s.jet===jet&&s.heightM===y)
    const current=handlingChecks(jet,y)
    for(const [key,n] of Object.entries(current))assert.equal(n,r[key],jet+' '+y+' '+key)
    assert.ok(r.rollAt1DegPerSec>r.leftWingHalfRollAt1DegPerSec&&r.gain3Kmh>r.engineHalfGain3Kmh)
    assert.ok(r.stallTicks>0&&Number.isInteger(r.clearAfter)&&r.clearAfter<60)
    assert.equal(reverse(jet,y,666,1,true),r.mouseReverseTicks)
    assert.equal(manualRoll(jet,y,666).seconds,r.roll90Sec)
    assert.equal(mouseTurn(jet,y,450,180).seconds,r.slow180Sec)
  }
})

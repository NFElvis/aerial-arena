import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshPhysicalMaterial,MeshStandardMaterial,ShaderLib} from 'three'
import {Jet,haloMap} from '../src/jet.ts'
import {jetIds} from '../src/fleet.ts'
import {shoulders} from '../src/hulls.ts'

test('all flight liveries share sky-aware paint lighting without tinting the hardware or the glass as paint',t=>{
  const oldPath=globalThis.Path2D,oldDoc=globalThis.document
  t.after(()=>{globalThis.Path2D=oldPath;globalThis.document=oldDoc})
  globalThis.Path2D=class{moveTo(){}lineTo(){}}
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  globalThis.document={createElement(){
    const canvas={},context=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
      {get:(o,k)=>o[k]??noop})
    canvas.getContext=()=>context
    return canvas
  }}
  const glow=haloMap()
  for(const id of jetIds){
    const jets=[new Jet(0,glow,id),new Jet(1,glow,id)]
    for(const jet of jets){
      const painted=[],hardware=[],glass=[]
      for(const {mesh:{material:m}} of jet.skinPanels){
        if(!(m instanceof MeshStandardMaterial))continue
        const {vertexShader,fragmentShader}=ShaderLib.physical
        const shader={vertexShader,fragmentShader,uniforms:{}}
        m.onBeforeCompile(shader)
        if(m instanceof MeshPhysicalMaterial)glass.push(shader)
        else if(m.map)painted.push(shader)
        else if(m.vertexColors)hardware.push(shader)
      }
      assert.equal(painted.length,3)
      assert.equal(glass.length,1)
      assert.equal(hardware.length,1)
      for(const s of painted){
        assert.match(s.fragmentShader,/reflectedLight\.indirectDiffuse.*recess/)
        assert.doesNotMatch(s.fragmentShader,/reflectedLight\.directDiffuse.*recess/)
        assert.match(s.vertexShader,/panelPoint=restPoint/)
        assert.ok(s.uniforms.skyline&&s.uniforms.wear)
        const rail=shoulders[id]
        assert.deepEqual(s.uniforms.shoulderStations.value.toArray(),[rail[1][0],rail[4][0],rail[1][1],rail[4][1]])
        assert.match(s.fragmentShader,/1\.-smoothstep\(\.11,\.51,panelFoot\)/)
        assert.match(s.fragmentShader,/smoothstep\(\.12,\.49,facing\)/)
      }
      for(const s of [...hardware,...glass]){
        assert.doesNotMatch(s.fragmentShader,/bellyLength|shoulderStations/)
        assert.ok(!s.uniforms.shoulderStations)
      }
      assert.match(glass[0].fragmentShader,/float height=bounce\.y-ridge;/)
      assert.match(glass[0].fragmentShader,/clearSky\*crossDome/)
      assert.ok(glass[0].uniforms.skyline&&!glass[0].uniforms.wear)
    }
  }
})

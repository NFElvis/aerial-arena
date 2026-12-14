import test from 'node:test'
import assert from 'node:assert/strict'
import {glazing,makeCanopyGlass} from '../src/realismGlass.ts'

test('canopy appearance is deterministic, cloud-only and optional',()=>{
  const dry={inside:0,humidity:.94,shade:.2}
  const entry={inside:.34,humidity:.77,shade:.55}
  const cloud={inside:.97,humidity:.98,shade:.86}
  assert.equal(glazing(dry).wet,0)
  assert.ok(glazing(entry).wet>0)
  assert.ok(glazing(cloud).wet>glazing(entry).wet)
  assert.deepEqual(glazing(cloud,false),{wet:0,shade:.86})
  assert.deepEqual(glazing(entry),glazing(entry))
})
test('cockpit glass is a transparent overlay and never writes world depth',()=>{
  const glass=makeCanopyGlass()
  assert.equal(glass.transparent,true)
  assert.equal(glass.depthWrite,false)
  assert.equal(glass.uniforms.wet.value,0)
  glass.dispose()
})

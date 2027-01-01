import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import * as legacy from '../../src/bindings.ts'

const {outputFiles}=await build({entryPoints:['src/bindings.ts'],write:false,format:'esm',bundle:true,define:{R14_EDITION:'true'}})
const live=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
test('R14 键位 · 旧版保持 4，新版 O 双岚与 L 锁鼠分离',()=>{
 assert.equal(legacy.defaults().swapPod,'Digit4')
 const migrated=live.fromSaved(legacy.saveBindings(legacy.defaults()))
 assert.deepEqual(migrated,live.defaults())
 assert.equal(migrated.swapPod,'KeyO')
 assert.equal(live.bindingFor(migrated,'KeyL',false),'lock')
 assert.equal(live.bindingFor(migrated,'Digit4',false),undefined)
})
test('R14 键位 · 原有 O 暂停和其他自定义联动键在迁移、保存、重载后不丢失',()=>{
 const older={...legacy.defaults(),pause:'KeyO',camera:'KeyJ',recent:'KeyV'}
 const migrated=live.fromSaved(legacy.saveBindings(older))
 assert.equal(migrated.pause,'KeyO')
 assert.equal(migrated.camera,'KeyJ')
 assert.equal(migrated.recent,'KeyV')
 assert.ok(!['Digit4','KeyO','KeyL'].includes(migrated.swapPod))
 assert.deepEqual(live.fromSaved(live.saveBindings(migrated)),migrated)
 const custom={...older,swapPod:'Mouse4'}
 assert.deepEqual(live.fromSaved(legacy.saveBindings(custom)),custom)
})

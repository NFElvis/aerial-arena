import test from 'node:test'
import assert from 'node:assert/strict'
import {readdir,readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {windowedPage} from './browser/windowed.mjs'

test('浏览器验收只在测试页面禁用指针锁，不触碰真实鼠标',async()=>{
  const setup=[],options={viewport:{width:1366,height:768}}
  const page={async addInitScript(init){setup.push(init)}}
  const browser={async newPage(opts){assert.equal(opts,options);return page}}
  assert.equal(await windowedPage(browser,options),page)
  assert.equal(setup.length,1)
  const player=class {requestPointerLock(){throw Error('原生指针锁不能在验收中调用')}}
  const context={Element:class extends player{}}
  runInNewContext('('+setup[0].toString()+')()',context)
  assert.equal(typeof new context.Element().requestPointerLock,'undefined')
  assert.equal(typeof new player().requestPointerLock,'function')
})

test('桌面、接管、手柄和触控验收统一从窗口模式启动',async()=>{
  const dir=new URL('./browser/',import.meta.url)
  for(const name of await readdir(dir)){
    if(!name.endsWith('.mjs')||name==='windowed.mjs')continue
    const script=await readFile(new URL(name,dir),'utf8')
    assert.doesNotMatch(script,/\b(?:browser|context)\.newPage\s*\(/,name)
  }
})

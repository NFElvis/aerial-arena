import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {format,parse,preview} from '../src/pilotFile.ts'

const meta={callsign:'白鹞',author:'A: B',jet:'raven',gun:'classic',pack:'MMSSFF--',engine:'0.31.1'}
const source='function pilot(view){return {thrust:view.time}}\n'
const text=`/* @aerial-pilot
callsign: 白鹞
author: A: B
jet: raven
gun: classic
pack: MMSSFF--
engine: 0.31.1
*/
${source}`

test('六字段提案可往返，预览复用游戏名称和八格计数，不执行正文',async()=>{
  const file=await parse(text)
  assert.deepEqual(file.errors,[])
  assert.deepEqual(file.meta,meta)
  assert.equal(file.source,source)
  assert.match(file.warnings[0],/id/)
  assert.equal(format(file.meta,file.source),text)
  assert.deepEqual(await parse(format({...meta,pack:'sFmFms'},source)),file)
  assert.deepEqual(preview(file),{identity:file.identity,shortHash:file.sha256.slice(0,12),
    callsign:'白鹞',author:'A: B',engine:'0.31.1',jet:'X-09 逆翎',gun:'猎隼',
    pack:'青隼×2 · 雨燕×2 · 诱饵舱×2',warnings:file.warnings,errors:[]})
  const inert=await parse(format({...meta,pack:'-'},'throw Error("尚未确认")'))
  assert.equal(preview(inert).pack,'空载')
  assert.ok(!Object.hasOwn(preview(inert),'source'))
})

test('旧源码原样保留，不从文件名或正文猜测身份与装备',async()=>{
  const old='/* 旧程序 */\r\n'+source
  const file=await parse(old)
  assert.deepEqual(file.errors,[])
  assert.equal(file.meta,null)
  assert.equal(file.identity,null)
  assert.equal(file.source,old)
  assert.equal(format(file.meta,file.source),old)
  assert.match(preview(file).warnings[0],/沿用/)
})

test('指纹覆盖原始 UTF-8 全文，BOM、换行和尾空格均参与计算',async()=>{
  const variants=[text,'\uFEFF'+text,text.replaceAll('\n','\r\n'),text+' ']
  const hashes=new Set()
  for(const input of variants){
    const file=await parse(input)
    assert.deepEqual(file.meta,meta)
    assert.equal(file.source,input.split('*/').at(-1).replace(/^\r?\n/,''))
    assert.equal(file.sha256,createHash('sha256').update(input).digest('hex'))
    hashes.add(file.sha256)
  }
  assert.equal(hashes.size,variants.length)
})

test('固定 id 时改代码、改呼号只换指纹，回滚恢复原指纹',async()=>{
  const original=format({...meta,id:'team.01'},source)
  const file=await parse(original)
  assert.equal(file.identity,'id:team.01')
  assert.deepEqual(file.warnings,[])
  const update=original.replace('view.time','0'),rename=update.replace('白鹞','白鹭')
  for(const input of [update,rename]){
    const next=await parse(input)
    assert.equal(next.identity,file.identity)
    assert.notEqual(next.sha256,file.sha256)
  }
  const renamed=await parse(rename)
  assert.notEqual(renamed.sha256,(await parse(update)).sha256)
  assert.deepEqual(await parse(format({...renamed.meta,callsign:'白鹞'},source)),file)
  assert.notEqual((await parse(original.replace('team.01','team.02'))).identity,file.identity)
})

test('缺 id 时按作者和呼号的 NFC 组合识别，同名不同作者不合并',async()=>{
  const file=await parse(text)
  assert.ok(file.identity)
  assert.equal((await parse(text+'// v2')).identity,file.identity)
  assert.notEqual((await parse(text.replace('白鹞','白鹭'))).identity,file.identity)
  assert.notEqual((await parse(text.replace('A: B','A'))).identity,file.identity)
  assert.equal((await parse(text.replace('A: B','é'))).identity,(await parse(text.replace('A: B','e\u0301'))).identity)
})

test('导入导出都拒绝非法值、隐藏选项和注释注入',async()=>{
  for(const [key,value] of [['jet','prototype'],['gun','pod'],['gun','burst'],['pack','PF'],['pack','BBB'],
    ['engine','x'],['author',''],['callsign','  '],['author','a*/'],['author','a/*'],['author','a\ngun: laser'],
    ['author','a\u2028b'],['author','\u2029a'],['author','a\0b'],['id',''],['id','a b']]){
    assert.throws(()=>format({...meta,[key]:value},source))
    const input=key==='id'?text.replace('callsign:',`id: ${value}\ncallsign:`):text.replace(meta[key],value)
    assert.ok((await parse(input)).errors.length,key+' '+value)
  }
})

test('损坏的注释头不能降级为旧程序，错误预览不交出可运行正文',async()=>{
  for(const input of ['',text.replace('*/',''),text.replace('*/','*/ injected()'),text.replace(source,''),
    text.replace('jet:', 'jet: volt\njet:'),text.replace('jet:','type:'),text.replace(source,text),
    text.replace('author: A: B',''),text.replace('0.31.1','0.31.1 */ injected() /*')]){
    const file=await parse(input)
    assert.ok(preview(file).errors.length)
    assert.equal(file.source,'')
    assert.equal(file.meta,null)
  }
  assert.throws(()=>format(meta,text))
})

test('原文和规范化后的文件都须能交给现有脚本环境',async()=>{
  const full=text.padEnd(32768)
  const file=await parse(full)
  assert.equal(format(file.meta,file.source),full)
  assert.throws(()=>format(meta,file.source+' '),/32768/)
  assert.match((await parse(full+' ')).errors[0],/32768/)
  assert.match((await parse(full.replace(meta.pack,'m').padEnd(32768))).errors[0],/32768/)
})

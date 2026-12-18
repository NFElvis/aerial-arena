import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {stampShell,webRevision} from '../tools/web-version.mjs'

const [template,config]=await Promise.all(['index.html','package.json'].map(file=>
  readFile(new URL('../'+file,import.meta.url),'utf8')))
const version=JSON.parse(config).version
const head='0123456789abcdef0123456789abcdef01234567'
const render=(commit,js='demo')=>stampShell(template,version,commit,['style',js,'audio'])
const label=page=>page.match(/id="gameVersion"[^>]*>v[^<]*<span>([^<]+)<\/span>/)?.[1]

test('大厅和浏览器标题共用包版本，干净构建显示真实短提交号',()=>{
  const page=render(head)
  assert.ok(page.includes(version+'</title>'))
  assert.ok(page.includes('>v'+version+' <span>0123456</span>'))
  assert.ok(page.includes('提交 '+head))
  assert.equal(label(page),'0123456')
  assert.doesNotMatch(page,/\{\{(VERSION|BUILD_LABEL|BUILD_DETAIL)\}\}/)
})
test('同版未提交改动有独立编号，改代码、样式或素材后随之改变',()=>{
  const dirty=head+'-dirty',a=render(dirty)
  assert.match(label(a),/^本地 [a-f0-9]{7}$/)
  assert.ok(a.includes('基于 0123456'))
  assert.equal(render(dirty),a)
  for(const parts of [['style','edit','audio'],['changed','demo','audio'],['style','demo','music']])
    assert.notEqual(label(stampShell(template,version,dirty,parts)),label(a))
})
test('无 Git 的源码包也能显示版本，用户数据与当前时间不参与编号',()=>{
  assert.equal(webRevision('unversioned'),'')
  const page=render('')
  assert.match(label(page),/^构建 [a-f0-9]{7}$/)
  assert.ok(page.includes('>v'+version+' <span>'))
  assert.equal(render('unversioned'),page)
  assert.throws(()=>stampShell(template,'<invalid>',head,[]),/版本号/)
})

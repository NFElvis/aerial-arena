import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {configure} from '../src/catalog.ts'
import {assemble,assigned,opponents,roster} from '../src/challengers.ts'
import {edition,rulesId} from '../src/contestRules.ts'
import {format,parse} from '../src/pilotFile.ts'
import {fixed,kitOf,liveLine,entries,programPilot,pilotText,native,titleOf} from '../src/watchRoster.ts'

const source='function pilot(view){return {}}'
const meta={id:'player.storm',callsign:'风暴',author:'蓝组',jet:'volt',gun:'laser',pack:'MMSSLLBB',first:'horizon',engine:edition,rules:rulesId}
const base=configure({blue:{jet:'raven',gun:'heavy',pack:'MMMMSSLB'},red:{jet:'falcon',gun:'classic',pack:'SSSSSLFB',missile:'swift'}})
const guests={
  yaozi:await readFile('examples/challengers/yaozi.pilot.js','utf8'),
  voyager:await readFile('examples/challengers/voyager.pilot.js','utf8')
}
const template=await readFile('examples/challenge/flight.template.js','utf8')
const asset=id=>guests[id]??assemble(id,template)

test('观战与裁判使用同一份现役名单和各自的固定整备，包括特邀选手',async()=>{
  assert.deepEqual(opponents,[...roster,'yaozi','voyager'])
  for(const id of opponents){
    assert.ok(!native(id)&&fixed(id))
    const [entry]=await entries([id,'gull'],base,asset)
    assert.equal(entry.card.callsign,titleOf(id))
    assert.deepEqual(entry.card.kit,assigned(id))
    assert.deepEqual(kitOf(id,base.red),entry.card.kit)
  }
})

test('普通 AI 可和任意程序自由交手，试赛拒绝未参赛的普通 AI 并指出座次',async()=>{
  const p=await programPilot(source,'白羽.js')
  for(const id of ['rookie','hunter','ace']){
    assert.ok(native(id)&&!fixed(id))
    assert.deepEqual(liveLine([id,p]).pilots,[id,'customB'])
    assert.deepEqual(liveLine([p,id]).pilots,['custom',id])
    await assert.rejects(entries([p,id],base,asset),/红方.*普通 AI/)
  }
})

test('双程序换边按实际座次装入程序和呼号，不改动已开局的副本',async()=>{
  const a=await programPilot(source,'',0)
  const b=await programPilot(source+' // blue','夜雨.js')
  const picks=[a,b],first=liveLine(picks)
  picks.reverse()
  const next=liveLine(picks)
  assert.deepEqual(first.line,{names:['程序 A','夜雨'],source:[a.text,b.text]})
  assert.deepEqual(next.line,{names:['夜雨','程序 A'],source:[b.text,a.text]})
  assert.deepEqual(next.pilots,['custom','customB'])
  const pair=await entries(picks,base,asset)
  assert.deepEqual(pair.map(p=>p.card.kit),[base.blue,base.red])
  assert.equal(pair[1].card.identity,'id:local.A')
  assert.equal(pair[0].source,b.text)
  assert.deepEqual(liveLine([b,b]).line.source,[b.text,b.text])
})

test('完整文件保留开头字节、换行、身份与首选挂载，送入自由对局的仅有程序正文',async()=>{
  const raw='\uFEFF'+format(meta,source).replaceAll('\n','\r\n')
  const p=await programPilot(raw,'draft.pilot.js')
  assert.equal(pilotText(p,base.red,asset),raw)
  assert.ok(fixed(p))
  const [entry]=await entries([p,'yaozi'],base,asset)
  assert.deepEqual(entry.card.kit,kitOf(p,base.red))
  assert.equal(entry.card.kit.missile,'horizon')
  assert.equal(entry.card.sha256,(await parse(raw)).sha256)
  assert.equal(entry.card.identity,'id:player.storm')
  const {line}=liveLine([p,'gull'])
  assert.equal(line.names[0],'风暴')
  assert.equal(line.source[0],source)
})

test('导入只读取文本，不在页面执行代码，不给旧版文件重新签发当前版本',async()=>{
  const code='throw new Error("不能执行")'
  const old=await programPilot(format({...meta,engine:'0.0.1'},code),'old.pilot.js')
  assert.equal(liveLine(['wick',old]).line.source[1],code)
  await assert.rejects(entries([old,'wick'],base,asset),/蓝方.*版本不符/)
  await assert.rejects(programPilot(source,'x.html'),/请选择/)
  await assert.rejects(programPilot(' ','empty.js'),/缺少飞行程序/)
  await assert.rejects(programPilot('x'.repeat(32769),'long.js'),/32768/)
  await assert.rejects(programPilot('/* @aerial-pilot\ninvalid: value\n*/\n'+source,'x.js'),/未知/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {jetIds} from '../src/fleet.ts'
import {livery} from '../src/livery.ts'
import {paintNumber,ownerOf} from '../src/acePaint.ts'
import {paints,allowedPaint,installPaint,dropImage,flightKey,playerPaint,programPaint} from '../src/paint.ts'
import {paintWindow,checkPaintFile,selection,rememberPaint} from '../src/localPaint.ts'
import {register} from '../src/contest.ts'
import {programPilot,pilotText} from '../src/watchRoster.ts'
import {configure} from '../src/catalog.ts'
import {builtinPilot} from '../tools/builtin-pilot.mjs'

test('五机的预设、图片和预留王牌编号互不冲突，镜像上场使用两个独立模型',()=>{
  assert.equal(new Set(paints.map(p=>p.id)).size,4)
  for(const jet of jetIds){
    const base=livery(jet,0)
    for(const p of paints){
      assert.equal(ownerOf(jet,p.id),undefined)
      assert.equal(allowedPaint(jet,p.id),true)
      assert.notEqual(livery(jet,p.id).base,base.base)
      assert.notEqual(flightKey(jet,p.id),flightKey(jet,p.id,true))
    }
  }
  assert.ok(livery('volt',paintNumber('voyager')).lower)
  assert.equal(allowedPaint('volt',paintNumber('voyager')),false)
})
test('已锁定整备的本机程序可以换涂装，换边和导出重读后按选手取色，文件与签名不变',async()=>{
  const text=builtinPilot('gull').replace('arena.gull','sky.id-1')
  const file=await programPilot(text,'spec.pilot.js')
  const card=(await register(text)).card
  assert.equal(programPaint(file),card.identity)
  const style=paints[1].id
  rememberPaint(programPaint(file),card.kit.jet,style)
  assert.equal(selection(card.identity,card.kit.jet,1),style)
  assert.equal(selection(card.identity,'raven',1),1)
  assert.equal(selection(playerPaint('blue'),card.kit.jet),0)
  assert.equal(selection('id:not-it',card.kit.jet,1),1)
  const after=pilotText(file,configure().red,()=>{throw Error('unexpected lookup')})
  assert.equal(after,text)
  assert.deepEqual((await register(after)).card,card)
})
test('裸脚本登记后继承当前涂装，删除图片不丢失程序，旧选择自动回退到所属席位',async()=>{
  const p=await programPilot('function pilot(v){return {}}','client.js')
  const kit=configure({blue:{jet:'wisp',pack:'SSSSNNFB'}}).blue
  let closed=0
  installPaint({id:999,name:'test',jet:kit.jet,mode:'badge',ink:'#ffd1a0',image:{close(){closed++}}})
  rememberPaint(programPaint(p),kit.jet,999)
  const card=(await register(pilotText(p,kit,()=>''))).card
  assert.equal(selection(card.identity,kit.jet),999)
  assert.equal(allowedPaint('orca',999),false)
  dropImage(999)
  assert.equal(closed,1)
  assert.equal(selection(card.identity,kit.jet,1),1)
  assert.equal(selection(card.identity,kit.jet),0)
})
test('只收光栅图片，过大和伪装格式都拒绝，翼徽留白与整机铺满用不同规则',()=>{
  const png=Buffer.from('89504e470d0a1a0a','hex')
  checkPaintFile(100,png)
  checkPaintFile(900,Buffer.from('FFD8FFE0','hex'))
  checkPaintFile(120,Buffer.from('RIFFxxxxWEBP'))
  assert.throws(()=>checkPaintFile(1,Buffer.from('<svg>')))
  assert.throws(()=>checkPaintFile(13*1024**2,png))
  assert.throws(()=>paintWindow(9100,9100,'badge'))
  assert.deepEqual(paintWindow(1024,1280,'sheet'),{width:1024,height:1280,x:0,y:0,w:1024,h:1280})
  const a=paintWindow(2000,1000,'badge'),b=paintWindow(2000,1000,'sheet')
  assert.ok(a.x===0&&a.y===128&&a.h===256)
  assert.ok(b.x<0&&b.y===0&&b.h===1280)
})

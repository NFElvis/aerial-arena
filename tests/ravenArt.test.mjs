import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import {allowedPaint,customPaints,dropImage,imageCount,imagePaint,installPaint,ravenArt} from '../src/paint.ts'
import {checkPaintFile,ravenSheet,removePaint} from '../src/localPaint.ts'
import {livery} from '../src/livery.ts'
import {empennage,finPatch} from '../src/surfaces.ts'

test('逆翎插画整机图使用独立垂尾，普通贴图和翼徽保留默认布局',async()=>{
  for(const [i,art] of ravenArt.entries()){
    const sheet=await readFile(new URL('../assets/liveries/X-09/0'+(i+1)+' · '+art.name+'.png',import.meta.url))
    const head=sheet.subarray(0,80)
    checkPaintFile(sheet.length,head)
    const {width,height}=await sharp(sheet).metadata()
    assert.deepEqual([width,height],[1024,1280])
    assert.deepEqual(ravenSheet(head,'raven','sheet'),{ravenArtId:art.id,underwing:art.id===37})
    assert.equal(ravenSheet(head,'raven','badge'),undefined)
    assert.equal(ravenSheet(head,'falcon','sheet'),undefined)
    assert.equal(ravenSheet(head.subarray(0,44),'raven','sheet'),undefined)
    if(art.id===37){
      const old=Buffer.from(head)
      old.write('v1/37',old.indexOf('v2/37'))
      assert.deepEqual(ravenSheet(old,'raven','sheet'),{ravenArtId:37,underwing:false})
    }
    const plain=Buffer.from(head)
    plain.write('IDAT',37)
    assert.equal(ravenSheet(plain,'raven','sheet'),undefined)
  }
})

test('机型插画与本地图库分开计数，删除本地图不影响内置图',async()=>{
  try{
    for(const {id,name,base,signal} of ravenArt){
      installPaint({id,name,ink:base,ravenArtId:id,jet:'raven',mode:'sheet',image:{close(){}}})
      assert.equal(allowedPaint('raven',id),true)
      assert.equal(allowedPaint('volt',id),false)
      assert.equal(livery('raven',id).signal,signal)
      await removePaint(id)
      assert.ok(imagePaint(id))
    }
    assert.equal(imageCount(),0)
    assert.equal(customPaints('raven').length,3)
    installPaint({...imagePaint(ravenArt[0].id),id:256})
    assert.equal(imageCount(),1)
    await removePaint(256)
    assert.equal(customPaints('raven').length,3)
  }finally{for(const {id} of ravenArt)dropImage(id);dropImage(256)}
})

test('两个垂尾内外面分别取图，舵面与原版坐标一致',()=>{
  const fixed=Symbol('paint')
  function build(jet,side,dual){
    const xs=[],rudder=[]
    empennage(jet,side,{paint:fixed,add(){},surface(pts,m,uv){
      if(m===fixed&&uv)xs.push(uv[0][0]*1024)
    },flap(part){
      if(part.kind==='rudder')rudder.push(...part.geometry.attributes.uv.array)
    }},dual)
    return {xs,rudder}
  }
  for(const side of [-1,1]){
    const stock=build('raven',side,false),print=build('raven',side,true)
    assert.ok(stock.xs.length>0&&stock.xs.every(x=>x<=finPatch.left+finPatch.width))
    assert.ok(print.xs.some(x=>x>=260&&x<430)&&print.xs.some(x=>x>=594&&x<764))
    assert.deepEqual(print.rudder,stock.rudder)
    assert.deepEqual(build('falcon',side,true),build('falcon',side,false))
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {safePublicationAssets,siteShell} from '../tools/public-site-assets.mjs'

// Each node:test file has an isolated module graph. This one exercises the
// public gate; library.test.mjs covers the unflagged single-file edition.
globalThis.PUBLIC_SITE=true
const {builtins,featuredURL,loadFeatured,tracksFor}=await import('../src/featuredMusic.ts')
const {packIds,languagesFor,savedPack}=await import('../src/voicePacks.ts')

test('公开版按组使用新默认曲，四首单文件配乐保留原顺序，署名齐全',async()=>{
  assert.deepEqual(tracksFor(false).map(t=>t.key),['field-of-dreams','col-legno','battle-theme-a','better-future'])
  assert.equal(builtins.length,7)
  assert.equal(builtins.find(t=>t.group==='lobby').key,'horizons')
  assert.deepEqual(builtins.filter(t=>t.group==='battle').slice(0,2).map(t=>t.key),['terminus','simulacra'])
  const input=await readFile(new URL('../index.html',import.meta.url),'utf8')
  const page=siteShell(input,true),offline=siteShell(input,false)
  assert.ok(offline.includes('03 号机库')&&!offline.includes('scoreCredits'))
  assert.ok(!page.includes('03 号机库')&&page.includes('Scott Buckley')&&page.includes('CC BY 4.0'))
  for(const title of ['Horizons','Terminus','Simulacra','Kokoro','霓湾新城'])assert.ok(page.includes(title))
  assert.throws(()=>siteShell(input.replace('<!--SITE-SCORE-->',''),true),/SITE-SCORE/)
})

test('公开版只接受同源静态文件，即使本机预览也不会访问个人精选',async t=>{
  const block={dataset:{},textContent:''}
  globalThis.location={origin:'http://127.0.0.1:4189',protocol:'http:',hostname:'127.0.0.1'}
  globalThis.document={baseURI:location.origin+'/arena/index.html',getElementById:()=>block}
  t.after(()=>{delete globalThis.document;delete globalThis.location})
  const get=t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>[]}))
  assert.deepEqual(await loadFeatured(),[])
  assert.equal(get.mock.callCount(),0)
  for(const entry of tracksFor(true)){
    const {key,format,file}=entry
    block.dataset.src='./media/bgm/'+file
    assert.equal(featuredURL(key,format,true),location.origin+'/arena/media/bgm/'+file)
    for(const src of ['./media/bgm/unknown.mp3','https://other.invalid/'+file,'../music/song.mp3']){
      block.dataset.src=src
      assert.throws(()=>featuredURL(key,format,true))
    }
  }
  block.dataset.src='./media/bgm/horizons.mp3'
  document.baseURI='https://other.invalid/'
  assert.throws(()=>featuredURL('horizons','mp3',true))
  assert.throws(()=>featuredURL('local','mp3',false))
})

test('公开版内置八种双语告警，额外语音只能来自本机已导入的完整组',async()=>{
  const clips=await safePublicationAssets()
  assert.deepEqual(Object.keys(clips),['zh','en'])
  assert.deepEqual(packIds,['standard'])
  assert.equal(savedPack('yuuka'),'standard')
  for(const lang of ['zh','en']){
    assert.equal(Object.keys(clips[lang]).length,8)
    assert.ok(Object.values(clips[lang]).every(s=>s.startsWith('data:audio/mpeg;base64,')))
  }
  assert.deepEqual(languagesFor('standard'),['zh','en'])
  assert.deepEqual(languagesFor('yuuka'),[])
  assert.deepEqual(languagesFor('yuuka',id=>id==='yuuka-ja'),['yuuka-ja'])
})

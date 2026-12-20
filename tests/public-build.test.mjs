import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {safePublicationAssets,siteShell} from '../tools/public-site-assets.mjs'

// Each node:test file has an isolated module graph. This one exercises the
// public gate; library.test.mjs covers the unflagged single-file edition.
globalThis.PUBLIC_SITE=true
const {builtins,featuredURL,loadFeatured,soundtrack}=await import('../src/featuredMusic.ts')
const {packIds,languagesFor,savedPack}=await import('../src/voicePacks.ts')

test('两种打包结果的内置曲目完全一致，个人歌单读取入口只在本机版',async()=>{
  const entry=fileURLToPath(new URL('../src/featuredMusic.ts',import.meta.url))
  for(const site of [false,true]){
    const {outputFiles}=await build({entryPoints:[entry],bundle:true,write:false,platform:'browser',
      format:'esm',target:['es2022'],minify:true,define:{PUBLIC_SITE:JSON.stringify(site)}})
    const js=outputFiles[0].text
    for(const marker of ['flight-collection','/flight-music/'])assert.equal(js.includes(marker),!site,marker)
    const bundled=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
    assert.deepEqual(bundled.builtins,builtins)
    if(site)assert.deepEqual(await bundled.loadFeatured(),[])
  }
})

test('公开版与单文件版共用曲目顺序、初始选曲和完整配乐署名',async()=>{
  const keys=group=>builtins.filter(t=>t.group===group).map(t=>t.key)
  assert.deepEqual(keys('lobby'),['horizons','field-of-dreams'])
  assert.deepEqual(keys('battle'),['terminus','simulacra','col-legno','battle-theme-a','better-future'])
  assert.deepEqual(soundtrack.map(t=>t.key),[...keys('lobby'),...keys('battle')])
  assert.deepEqual(builtins.map(t=>t.key),soundtrack.map(t=>t.key))
  const input=await readFile(new URL('../index.html',import.meta.url),'utf8')
  const page=siteShell(input,true),offline=siteShell(input,false)
  assert.ok(offline.includes('03 号机库')&&!offline.includes('Kokoro'))
  assert.ok(!page.includes('03 号机库')&&page.includes('Kokoro')&&page.includes('霓湾新城'))
  for(const site of [true,false]){
    const shell=site?page:offline
    assert.equal(shell.split('id="scoreCredits"').length,2)
    const credits=shell.split('id="scoreCredits"')[1].split('</details>')[0]
    for(const title of ['Scott Buckley','CC BY 4.0','OpenGameArt','CC0',...soundtrack.map(t=>t.title.split(' · ')[1])])
      assert.ok(credits.includes(title),title)
    assert.throws(()=>siteShell(input.replace('<!--SITE-SCORE-->',''),site),/SITE-SCORE/)
  }
})

test('公开版只接受同源静态文件，即使本机预览也不会访问个人精选',async t=>{
  const block={dataset:{},textContent:''}
  globalThis.location={origin:'http://127.0.0.1:4189',protocol:'http:',hostname:'127.0.0.1'}
  globalThis.document={baseURI:location.origin+'/arena/index.html',getElementById:()=>block}
  t.after(()=>{delete globalThis.document;delete globalThis.location})
  const get=t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>[]}))
  assert.deepEqual(await loadFeatured(),[])
  assert.equal(get.mock.callCount(),0)
  for(const entry of soundtrack){
    const {key,format,file}=entry
    block.dataset.src='./media/bgm/'+file
    assert.equal(featuredURL(key,format,true),location.origin+'/arena/media/bgm/'+file)
    for(const src of ['./media/bgm/unknown.mp3','https://other.invalid/'+file,'../music/song.mp3']){
      block.dataset.src=src
      assert.throws(()=>featuredURL(key,format,true))
    }
  }
  block.dataset.src='./media/bgm/horizons.mp3'
  block.textContent='AAAA'
  assert.throws(()=>featuredURL('local','mp3',false),/No private library/)
  assert.throws(()=>featuredURL('horizons','mp3',true),/Invalid static soundtrack/)
  block.textContent=''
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

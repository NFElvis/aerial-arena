// The actual library, browser audio player and IndexedDB, without booting a match.
// Run with PLAYWRIGHT and CHROME as in tests/raid/r13-browser.mjs.
import {createRequire} from 'node:module'
import {readFileSync,mkdirSync} from 'node:fs'
import {build} from 'esbuild'
import assert from 'node:assert/strict'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const read=path=>readFileSync(path,'utf8')
const css=['style','hangar','panels','mission','flightUI','launch','arena122'].map(k=>read('src/'+k+'.css')).join('\n')
const entry=`
  import {librarySettings} from './src/librarySettings.ts'
  import {LibraryPlayer} from './src/localPlayback.ts'
  const get=id=>document.getElementById(id)
  get('audio').checked=true
  const player=new LibraryPlayer(),ctx=new AudioContext()
  player.connect(ctx,ctx.destination)
  const sound={library:player,hangar:new LibraryPlayer(),kick(){ctx.resume()},
    previewLocal(){ctx.resume();player.preview()},stopPreview(){if(player.previewing)player.stop()}}
  const ui=librarySettings(sound,(k,v)=>localStorage.getItem(k)??v,(k,v)=>{localStorage.setItem(k,v);return true})
  ui.lobby(false)
  window.ready=ui.ready
  window.lend=open=>{
    ui.collapse();ui.inFlight(open)
    for(const section of document.querySelectorAll('#panel>section'))section.hidden=true
    get('overlay').hidden=!open;get('sortieMusic').hidden=!open;get('lobby').hidden=open
    if(!open)ui.expand()
  }
  window.player=player
  window.playSong=()=>{ctx.resume();player.flight()}
  window.lend(false)
`
const buildPage=async active=>{
  const js=await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,write:false,define:{R131_EDITION:String(active)}})
  return read('index.html').replace('/*STYLES*/',()=>css).replace('/*SCRIPT*/',()=>js.outputFiles[0].text)
}
// Valid short silent tracks make real media-ended events fast enough to test.
function wav(name,duration){
  const bytes=8000*duration,buf=Buffer.alloc(44+bytes,128)
  buf.write('RIFF');buf.writeUInt32LE(36+bytes,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16)
  buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(8000,24);buf.writeUInt32LE(8000,28)
  buf.writeUInt16LE(1,32);buf.writeUInt16LE(8,34);buf.write('data',36);buf.writeUInt32LE(bytes,40)
  return {name:name+'.wav',mimeType:'audio/wav',buffer:buf}
}
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:[
  '--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  let body=await buildPage(true)
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body}))
  const open=async()=>{
    await page.goto('http://localhost/music')
    await page.evaluate(()=>window.ready)
  }
  const id=name=>page.locator('#'+name)
  const row=key=>page.locator('#battleRows13 [data-song="'+key+'"]')
  const choose=key=>row(key).locator('input').click()
  const list=()=>id('battleSong').locator('option').evaluateAll(items=>items.slice(1).map(n=>n.value))
  const shot=async(name,sel)=>{
    if(!process.env.RAID_SHOTS)return
    mkdirSync(process.env.RAID_SHOTS,{recursive:true})
    await id(sel).screenshot({path:process.env.RAID_SHOTS+'/'+name+'.png'})
  }
  await open()
  const home=await id('lobbySong').inputValue(),a='score:terminus',b='score:field-of-dreams'
  assert.equal((await list()).length,7)
  await id('musicFiles').setInputFiles([wav('试音甲',1),wav('试音乙',4)])
  await page.waitForFunction(()=>document.querySelectorAll('#battleRows13 [data-song^="local:"]').length===2)
  const [c,d]=await page.locator('#battleRows13 [data-song^="local:"]').evaluateAll(rows=>rows.map(r=>r.dataset.song))
  await id('battleList13').locator('summary').click()
  await choose(a);await choose(b);await choose(c)
  assert.deepEqual(await list(),[a,b,c])
  await row(c).locator('[data-move="-1"]').click()
  assert.deepEqual(await list(),[a,c,b])
  await id('nextPick').click()
  assert.equal(await id('battleSong').inputValue(),c)
  assert.equal(await id('lobbySong').inputValue(),home)
  await shot('hangar','hangarMusic')
  await open()
  assert.deepEqual(await list(),[a,c,b])
  assert.equal(await id('battleSong').inputValue(),c)
  await page.evaluate(()=>window.lend(true))
  await id('battleList13').locator('summary').click()
  assert.equal(await page.locator('#sortieSlot #battleList13').count(),1)
  assert.equal(await row(a).locator('input').evaluate(el=>getComputedStyle(el,':before').content),'none')
  await shot('sortie','panel')
  await id('battleUse13').click()
  assert.equal((await list()).length,9)
  await id('battleUse13').click()
  assert.deepEqual(await list(),[a,c,b])
  await choose(a);await choose(b);await choose(d)
  assert.deepEqual(await list(),[c,d])
  assert.equal(await id('battleSong').inputValue(),c)
  await page.evaluate(()=>window.playSong())
  await page.waitForFunction(next=>document.getElementById('battleSong').value===next,d)
  assert.equal(await page.evaluate(()=>window.player.playing),true)
  await page.evaluate(()=>{window.player.stop();window.lend(false)})
  await open()
  assert.deepEqual(await list(),[c,d])
  assert.equal(await id('battleSong').inputValue(),d)
  await id('localTracks').locator('summary').click()
  await id('importedSongs').locator('button').last().click()
  await id('removeCopy').click()
  await page.waitForFunction(()=>document.getElementById('battleSong').value==='')
  assert.deepEqual(await list(),[c])
  assert.equal(await id('lobbySong').inputValue(),home)
  await open()
  assert.equal(await id('battleSong').inputValue(),'')
  assert.deepEqual(await list(),[c])
  await page.setViewportSize({width:390,height:844})
  await id('battleList13').locator('summary').click()
  await shot('narrow','hangarMusic')
  for(const sel of ['battleRows13','deckSettings'])assert.ok(await id(sel).evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await id('deckReset').click()
  assert.equal(await id('battleSong').inputValue(),a)
  assert.equal((await list()).length,8)
  body=await buildPage(false)
  await open()
  assert.equal(await id('battleList13').count(),0)
  assert.deepEqual(errors,[])
  console.log('R13.1 自选战斗歌单通过 · 混排、暂停页复用、实际换曲、重载、移除、窄屏、旧版')
}finally{await browser.close()}

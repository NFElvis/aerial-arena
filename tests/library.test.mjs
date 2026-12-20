import test from 'node:test'
import assert from 'node:assert/strict'
import {audioFile,isLocal,limits,musicName,MusicLibrary} from '../src/localMusic.ts'
import {LibraryPlayer} from '../src/localPlayback.ts'
import {hangarMusic} from '../src/hangarMusic.ts'
import {Sound} from '../src/sound.ts'
import {librarySettings,resumeChoice} from '../src/librarySettings.ts'
import {builtins,featuredTracks,featuredURL,playlist} from '../src/featuredMusic.ts'
import {catalog,segment,loadSelection} from '../tools/local-selection.mjs'
import {indexPlaylist} from '../tools/import-playlist.mjs'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('曲目标签随文件而非序号移动，不把作者、分组、主题曲说明当出处',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'arena-labels-'))
  t.after(()=>rm(dir,{force:true,recursive:true}))
  const list=join(dir,'sample.m3u8')
  // Inert header fixtures only, no playable music.
  const rows=['#EXTINF:12,甲 - 甲曲 (Main Theme)\na.mp3','#EXTINF:24,乙 - 乙曲（登录界面主题曲）\nb.mp3']
  await Promise.all(['a','b'].map(name=>writeFile(join(dir,name+'.mp3'),'ID3'+name.repeat(512))))
  await writeFile(list,rows.join('\n'))
  const original=await indexPlaylist(list,'## 练习\n| 1 | 甲曲 (Main Theme) | 出处甲 |')
  assert.deepEqual(original.tracks.map(t=>[t.name,t.album]),[['甲曲','出处甲'],['乙曲','本机精选']])
  await writeFile(list,rows.reverse().join('\n'))
  const key=original.tracks[0].key
  const changed=await indexPlaylist(list,'',{[key]:{title:'甲曲 · Alpha',album:'出处甲',path:'invalid'}})
  await writeFile(join(dir,'selection.json'),JSON.stringify(changed))
  const shown=catalog(await loadSelection(dir))
  assert.equal(shown.length,2)
  assert.equal(shown[1].key,key)
  assert.equal(shown[1].title,'甲曲 · Alpha')
  assert.equal(shown[1].album,'出处甲')
  assert.ok(shown.every(t=>!('scene' in t||'path' in t||'artist' in t)))
})

test('本地曲库校验文件头、大小、后缀和本地编号，不接受远程播放列表',async()=>{
  const file=(name,data)=>new File([data],name)
  assert.equal(musicName('01 测试.样本.WAV'),'01 测试.样本')
  assert.equal(musicName('试\u202e音\x00.mp3'),'试音')
  assert.equal((await audioFile(file('a.wav','RIFFxxxxWAVEfmt '))).type,'audio/wav')
  assert.equal((await audioFile(file('b.m4a','0000ftypM4A '))).type,'audio/mp4')
  assert.equal((await audioFile(file('c.mp3','ID3___'))).type,'audio/mpeg')
  await assert.rejects(audioFile(file('empty.ogg','')),/空文件/)
  await assert.rejects(audioFile(file('stream.mp3','#EXTM3U\n#EXTINF:0,stream')),/无效音频/)
  await assert.rejects(audioFile(file('path.m3u','ID3')),/不支持/)
  await assert.rejects(audioFile({name:'long.wav',size:limits.each+1}),/32 MiB/)
  assert.equal(isLocal('local:'+'a'.repeat(24)),true)
  assert.equal(isLocal('https://example.org/path.mp3'),false)
})

// No speaker, music data or real audio service. Keep pending playback and
// the fake clock separate so late callbacks can be delivered out of order.
function rig(t){
  const pending=[],elements=[],levels=[],timers=new Map(),states=[]
  const player=new LibraryPlayer()
  t.after(()=>player.configure(undefined,false,0))
  const install=(name,value)=>{
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name])
  }
  let id=0
  install('window',{setTimeout(fn,ms){timers.set(++id,{fn,ms});return id},clearTimeout(i){timers.delete(i)}})
  install('Audio',class {
    constructor(){elements.push(this)}
    play(){
      const at=this.currentTime
      return new Promise((resolve,reject)=>pending.push({resolve,reject,at}))
    }
    pause(){this.paused=true}
    removeAttribute(){this.src=''}
    load(){}
  })
  const node={connect(dest){return dest},disconnect(){}}
  const ctx={currentTime:0,createMediaElementSource:()=>node,createGain:()=>({...node,context:ctx,gain:{
    setTargetAtTime(v){levels.push(v)},setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}
  }})}
  player.changed=status=>states.push(status)
  player.connect(ctx,{})
  const song={file:new Blob(['test']),duration:100}
  return {player,ctx,song,elements,pending,levels,states,elapse:ms=>{
    for(const [k,job] of [...timers])if(job.ms===ms){timers.delete(k);job.fn()}
  }}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve))

test('浏览器拦截自动播放时不逐帧重试，操作后续播，暂停取消待播请求',async t=>{
  const {player,song,pending,ctx,elapse}=rig(t)
  ctx.state='suspended'
  player.configure(song,true,35);player.flight()
  assert.ok(player.waiting)
  assert.equal(pending.length,0)
  ctx.state='running';player.retry()
  pending[0].reject(new DOMException('blocked','NotAllowedError'));await flush()
  for(let i=0;i<60;i++)player.flight()
  elapse(12000)
  assert.ok(player.waiting)
  assert.equal(pending.length,1)
  player.retry();player.retry()
  assert.equal(pending.length,2)
  pending[1].resolve();await flush()
  assert.ok(player.playing)
  player.stop()
  ctx.state='suspended';player.flight()
  player.configure(song,false,35)
  ctx.state='running';player.retry()
  assert.equal(player.waiting||player.playing,false)
  assert.equal(pending.length,2)
})

// Real deck / settings / media state machines with silent data stubs.
function musicPage(t,saved={},muted=false){
  const sound=new Sound(),prefs=new Map(Object.entries(saved))
  t.after(()=>sound.library.configure(undefined,false,0))
  const rigging=rig(t)
  const {player,ctx}=rigging
  sound.ctx=Object.assign(ctx,{state:'running'})
  sound.hangar=player;sound.library.connect(ctx,{})
  sound.kick=()=>{}
  sound.previewLocal=()=>sound.library.preview()
  sound.stopPreview=()=>{if(sound.library.previewing)sound.library.stop()}
  const events=new Map(),nodes=new Map()
  const get=id=>{
    if(!nodes.has(id))nodes.set(id,{
      value:'',children:[],get valueAsNumber(){return Number(this.value)},
      contains(){return false},focus(){},cloneNode(){return this},append(...els){this.children.push(...els)},
      setAttribute(){},replaceChildren(...items){this.children=items},querySelector:()=>get('icon')
    })
    return nodes.get(id)
  }
  const personal=[{key:'fixture',name:'本机',title:'Local',album:'测试',duration:90}]
  get('flight-collection').textContent=JSON.stringify(personal)
  for(const song of builtins)get('score-'+song.key).textContent='AAAA'
  get('track-fixture').textContent='AAAA'
  get('audio').checked=!muted
  const original={document:globalThis.document,Option:globalThis.Option}
  Object.assign(globalThis,{document:{hidden:false,getElementById:get,createElement:()=>get(Symbol()),
    addEventListener(name,callback){if(!events.has(name))events.set(name,callback)}},Option:class {}})
  t.after(()=>{
    for(const [k,v] of Object.entries(original))if(v===undefined)delete globalThis[k];else globalThis[k]=v
  })
  const ui=librarySettings(sound,(k,v)=>prefs.get(k)??v,(k,v)=>{prefs.set(k,v);return true})
  return {...rigging,ui,sound,get,prefs,click:()=>events.get('click')({target:get('body')})}
}

test('大厅两首与战斗五首分别连播，菜单不中断，回到机库续播',async t=>{
  const {ui,get,elements,pending,sound}=musicPage(t)
  await ui.ready
  assert.equal(get('lobbySong').value,'score:horizons')
  assert.equal(get('battleSong').value,'score:terminus')
  assert.equal(get('lobbyQueue').checked,true)
  assert.equal(get('battleQueue').checked,true)
  assert.equal(get('lobbySong').children.length,3)
  assert.equal(get('battleSong').children.length,4)
  assert.deepEqual(get('lobbySong').children.map(g=>g.children.length),[2,5,1])
  ui.lobby(true);ui.lobby(true)
  assert.equal(pending.length,1)
  const lobby=['horizons','field-of-dreams','horizons']
  for(const [i,key] of lobby.entries()){
    assert.equal(get('lobbySong').value,'score:'+key)
    assert.equal(elements.at(-1).loop,false)
    pending.at(-1).resolve();await flush()
    if(i<lobby.length-1)elements.at(-1).onended()
  }
  elements.at(-1).currentTime=42
  ui.lobby(false)
  sound.library.flight()
  const rotation=['terminus','simulacra','col-legno','battle-theme-a','better-future','terminus']
  for(const [i,key] of rotation.entries()){
    assert.equal(get('battleSong').value,'score:'+key)
    assert.equal(elements.at(-1).loop,false)
    pending.at(-1).resolve();await flush()
    if(i<rotation.length-1)elements.at(-1).onended()
  }
  sound.library.stop()
  ui.lobby(true)
  assert.equal(pending.at(-1).at,42)
  get('deckPlay').onclick();ui.lobby(false);ui.lobby(true)
  assert.equal(sound.hangar.playing,false)
})

test('更新内置曲后保留已保存的旧选曲，恢复默认配乐才切回天际线与终点',async t=>{
  const {ui,get,prefs}=musicPage(t,{
    lobbyTrack:'score:field-of-dreams',localTrack:'score:col-legno',
    lobbyVolume:'21',localVolume:'48',lobbySequence:'0',musicSequence:'0'
  })
  await ui.ready
  assert.equal(get('lobbySong').value,'score:field-of-dreams')
  assert.equal(get('battleSong').value,'score:col-legno')
  assert.equal(get('lobbyQueue').checked,false)
  assert.equal(get('battleQueue').checked,false)
  get('deckReset').onclick()
  assert.equal(prefs.get('lobbyTrack'),'score:horizons')
  assert.equal(prefs.get('localTrack'),'score:terminus')
  assert.equal(get('lobbyLevel').value,'21')
  assert.equal(get('battleLevel').value,'48')
  assert.equal(get('lobbyQueue').checked,true)
  assert.equal(get('battleQueue').checked,true)
})

test('暂停菜单借用同一组战斗音乐控件，试听不占用正片进度，返回后大厅曲不变',async t=>{
  const {ui,sound,get,pending,elements,prefs}=musicPage(t)
  await ui.ready
  const controls=get('battleDeck')
  let returned
  get('musicImports').before=el=>{returned=el}
  pending[0].resolve();await flush()
  elements[0].currentTime=29;ui.lobby(false)
  sound.library.flight();pending.at(-1).resolve();await flush()
  elements.at(-1).currentTime=13;sound.library.stop()
  ui.inFlight(true)
  assert.equal(get('sortieSlot').children[0],controls)
  get('musicPreview').onclick()
  assert.ok(sound.library.previewing)
  ui.inFlight(false)
  assert.equal(returned,controls)
  assert.ok(!sound.library.playing&&!sound.hangar.playing)
  sound.library.flight()
  assert.equal(pending.at(-1).at,13)
  sound.library.stop();ui.inFlight(true)
  get('nextPick').onclick()
  assert.equal(prefs.get('localTrack'),'score:simulacra')
  assert.equal(get('pauseSong').textContent,builtins.find(x=>x.id==='score:simulacra').name)
  ui.inFlight(false)
  sound.library.flight()
  assert.equal(pending.at(-1).at,0)
  sound.library.stop();ui.lobby(true)
  assert.equal(get('lobbySong').value,'score:horizons')
  assert.equal(pending.at(-1).at,29)
})

test('大厅和暂停菜单共用一组战斗曲库控件，设置不保留重复控件',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8')
  const drawer=html.slice(html.indexOf('id="deckSettings"'),html.indexOf('class="launchMenu"'))
  assert.match(html,/id="pauseMusic" aria-controls="sortieMusic"/)
  assert.match(html,/id="sortieSlot"/)
  for(const key of ['lobbySong','lobbyLevel','lobbyQueue','battleSong','battleLevel','battleQueue','musicPreview',
    'deckReset','addMusic','musicFiles','importedSongs','removeCopy','cancelMusic']){
    const tag='id="'+key+'"'
    assert.ok(drawer.includes(tag),key)
    assert.equal(html.split(tag).length,2,key)
  }
  assert.doesNotMatch(html,/id="(?:musicLibrary|musicOpen|musicChoice|musicSequence|musicVolume|flightMusic)"/)
})

test('试听期间切换战斗曲目、关闭战斗配乐或收起面板时恢复大厅进度',async t=>{
  const {ui,get,pending,elements,sound,prefs}=musicPage(t)
  await ui.ready;ui.expand()
  pending[0].resolve();await flush()
  elements[0].currentTime=28
  get('musicPreview').onclick()
  assert.equal(sound.library.previewing,true)
  assert.equal(sound.hangar.playing,false)
  get('battleSong').value='score:better-future';get('battleSong').onchange()
  assert.equal(sound.library.previewing,false)
  assert.equal(get('battleSong').value,'score:better-future')
  assert.equal(pending.at(-1).at,28)
  get('musicPreview').onclick();ui.collapse()
  assert.equal(sound.library.previewing,false)
  assert.equal(sound.hangar.playing,true)
  assert.equal(pending.at(-1).at,28)
  ui.expand();get('musicPreview').onclick()
  get('battleSong').value='';get('battleSong').onchange()
  assert.equal(prefs.get('localLoop'),'0')
  assert.equal(get('battleControls').hidden,true)
  assert.equal(sound.hangar.playing,true)
  assert.equal(sound.library.playing,false)
})

test('两个音量和连播互不干扰，切换连播保留当前播放头并取消旧换曲回调',async t=>{
  const {ui,get,pending,elements,prefs}=musicPage(t)
  await ui.ready
  get('lobbySong').value='score:col-legno';get('lobbySong').onchange()
  const current=elements.at(-1),stale=current.onended
  current.currentTime=17
  const count=pending.length
  get('lobbyQueue').checked=false;get('lobbyQueue').onchange()
  get('lobbyLevel').value='27';get('lobbyLevel').oninput()
  get('battleLevel').value='69';get('battleLevel').oninput()
  assert.equal(current.loop,true)
  assert.equal(get('battleQueue').checked,true)
  assert.equal(prefs.get('localVolume'),'69')
  assert.equal(prefs.get('lobbyVolume'),'27')
  assert.equal(prefs.get('lobbySequence'),'0')
  stale()
  assert.equal(current.currentTime,17)
  assert.equal(pending.length,count)
  get('lobbyQueue').checked=true;get('lobbyQueue').onchange()
  current.onended()
  assert.equal(get('lobbySong').value,'score:battle-theme-a')
  assert.equal(get('battleSong').value,'score:terminus')
})

test('导入只扩展选曲列表，手动曲目可独立连播，移除必须确认且不误开另一首',async t=>{
  const {ui,get,pending,prefs,sound}=musicPage(t)
  await ui.ready;ui.expand()
  t.mock.method(MusicLibrary.prototype,'add',async function(file){
    const song={file,name:file.name,id:'local:'+String(this.songs.size).padStart(24,'0'),added:1,duration:60,saved:false}
    this.songs.set(song.id,song)
    return song
  })
  const files=get('musicFiles')
  files.files=[new File(['a'],'甲'),new File(['b'],'乙')]
  await files.onchange()
  assert.equal(pending.length,1)
  assert.equal(get('lobbySong').value,'score:horizons')
  assert.equal(get('battleSong').value,'score:terminus')
  assert.equal(get('lobbySong').children.at(-1).children.length,2)
  assert.equal(get('battleSong').children.at(-1).children.length,2)
  for(const id of ['lobbySong','battleSong']){
    get(id).value='local:'+'0'.repeat(24);get(id).onchange()
  }
  assert.equal(get('lobbyOrder').hidden,false)
  assert.equal(get('battleOrder').hidden,false)
  const rows=get('importedSongs')
  rows.children[0].children[1].onclick()
  assert.equal(get('confirmMusic').hidden,false)
  get('cancelMusic').onclick()
  assert.equal(rows.children.length,2)
  rows.children[0].children[1].onclick()
  await get('removeCopy').onclick()
  assert.equal(rows.children.length,1)
  assert.equal(prefs.get('localLoop'),'0')
  assert.equal(prefs.get('lobbyPlay'),'0')
  assert.equal(sound.hangar.playing,false)
  assert.equal(get('battleSong').value,'')
  assert.equal(get('lobbySong').value,'score:horizons')
})

test('保留手选的本机曲目及关闭偏好，恢复默认切回独立歌单且保留音量',async t=>{
  const {ui,get,pending,sound,prefs,click}=musicPage(t,{
    lobbyTrack:'pick:fixture',lobbyPlay:'0',localTrack:'pick:fixture',localLoop:'0',localVolume:'41',musicSequence:'0'
  })
  await ui.ready;click();sound.library.flight()
  assert.equal(pending.length,0)
  assert.equal(get('lobbySong').value,'pick:fixture')
  assert.equal(get('battleSong').value,'')
  get('deckReset').onclick()
  assert.equal(get('battleSong').value,'score:terminus')
  assert.equal(get('lobbySong').value,'score:horizons')
  assert.equal(prefs.get('localVolume'),'41')
  assert.equal(prefs.get('musicSequence'),'1')
  assert.equal(pending.length,1)
})

test('静音页不触发音乐，操作和菜单切换均不解除静音',async t=>{
  const {ui,get,pending,click,sound}=musicPage(t,{},true)
  sound.kick=()=>assert.fail('静音页打开了音频')
  await ui.ready;click();ui.lobby(false);ui.lobby(true)
  assert.equal(get('deckPlay').disabled,true)
  assert.equal(pending.length,0)
})

test('本机标签不能冒充内置战斗曲目，缺失内置录音时不能请求同名个人文件',t=>{
  const battle=builtins.find(song=>song.group==='battle')
  const local=featuredTracks([{...battle,group:'battle'}])
  assert.equal(playlist([...builtins,...local],battle).length,5)
  assert.deepEqual(playlist([...builtins,...local],local[0]),local)
  const old=globalThis.document
  globalThis.document={getElementById:()=>null}
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old})
  assert.throws(()=>featuredURL('col-legno','flac',true),/Missing built-in/)
})

test('主界面和战斗即使选了同一曲目也各自暂停、续播、调音量和换曲',async t=>{
  const {player:battle,ctx,song,elements,pending,levels}=rig(t)
  const home=new LibraryPlayer()
  home.connect(ctx,{})
  home.configure(song,false,25)
  battle.configure(song,true,51)
  assert.equal(elements.length,0)
  home.configure(song,true,25)
  home.flight();pending[0].resolve();await flush()
  elements[0].currentTime=74
  home.configure(song,false,25)
  battle.flight();pending[1].resolve();await flush()
  assert.equal(pending[1].at,0)
  elements[1].currentTime=13
  battle.stop();home.configure(song,true,27);home.flight()
  assert.equal(pending[2].at,74)
  assert.equal(levels.at(-1),.27)
  home.configure({...song},true,26);home.flight()
  assert.equal(pending[3].at,0)
  home.configure(undefined,false,0);battle.flight()
  assert.equal(pending[4].at,13)
  assert.equal(home.playing,false)
  assert.equal(battle.playing,true)
})

test('仅有用户导入时需手动播放，离开、手动暂停、失去曲目和静音均拦住续播',t=>{
  const {player,song,pending,elements}=rig(t)
  const nodes=new Map()
  const get=id=>{
    if(!nodes.has(id))nodes.set(id,{
      value:'',get valueAsNumber(){return Number(this.value)},
      querySelector:()=>get('icon'),setAttribute(){},replaceChildren(){},children:[]
    })
    return nodes.get(id)
  }
  // Global DOM stubs stay inside this isolated test process.
  const original={document:globalThis.document,Option:globalThis.Option}
  Object.assign(globalThis,{document:{hidden:false,addEventListener(){},getElementById:get},Option:class {}})
  t.after(()=>{for(const [k,v] of Object.entries(original))if(v===undefined)delete globalThis[k];else globalThis[k]=v})

  const prefs=new Map(),tracks=[{...song,id:'a',name:'甲',saved:true},{...song,id:'b',name:'乙',saved:true}]
  get('audio').checked=true
  const ui=hangarMusic({hangar:player,kick:()=>{}},(_,fallback)=>fallback,(k,v)=>prefs.set(k,v),()=>{})
  ui.options([])
  assert.equal(get('deckPlay').disabled,true)
  assert.equal(get('deckTitle').textContent,'暂无曲目')
  ui.options(tracks)
  ui.lobby(false);ui.lobby(true);get('deckNext').onclick()
  assert.equal(pending.length,0)
  assert.equal(prefs.get('lobbyTrack'),'b')
  get('deckPlay').onclick()
  assert.equal(pending.length,1)
  elements[0].currentTime=54
  ui.lobby(true);ui.lobby(true)
  assert.equal(player.playing,true)
  assert.equal(pending.length,1)
  ui.preview(true);ui.lobby(true)
  assert.equal(player.playing,false)
  ui.preview(false)
  assert.equal(pending[1].at,54)
  elements[0].currentTime=58
  ui.lobby(false)
  assert.equal(player.playing,false)
  ui.lobby(true)
  assert.equal(pending[2].at,58)
  get('deckPlay').onclick();ui.lobby(false);ui.lobby(true)
  assert.equal(player.playing,false)
  get('deckPlay').onclick()
  ui.options(tracks.slice(0,1))
  assert.equal(player.playing,false)
  get('audio').checked=false
  ui.refresh();get('deckPlay').onclick();ui.lobby(true)
  assert.equal(player.playing,false)
  assert.equal(pending.length,4)
  assert.equal(prefs.has('localTrack'),false)
})

test('初次访问和已启用的旧内置曲使用默认战斗配乐，关闭播放和失效的个人选曲仍生效',()=>{
  assert.ok(resumeChoice('',true,false,true))
  assert.ok(resumeChoice('archive:old',true,false,true))
  assert.ok(resumeChoice('pick:chosen',true,true,true))
  for(const id of ['archive:old','pick:missing','local:deleted','']){
    assert.equal(resumeChoice(id,false,true,true),false)
    assert.equal(resumeChoice(id,true,false,false),false)
    if(id&&!id.startsWith('archive:'))assert.equal(resumeChoice(id,true,false,true),false)
  }
})

test('本机精选的媒体地址保留原容器，拒绝非音频格式',t=>{
  const original=globalThis.document
  globalThis.document={getElementById:()=>null}
  t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original})
  for(const format of ['m4a','flac','mp3'])
    assert.equal(featuredURL('song',format),'/flight-music/song.'+format)
  assert.equal(featuredURL('old'),'/flight-music/old.mp3')
  assert.throws(()=>featuredURL('song','html'))
  assert.throws(()=>featuredURL('../song','m4a'))
})

test('本机精选只返回展示信息，拒绝路径和外部链接，支持试听所需的片段读取',()=>{
  const entry={key:'local-test',name:'测试',title:'Test',album:'示例',duration:100}
  const tracks=new Map([[entry.key,{entry,file:'private.mp3',mtime:1,sha256:'secret'}]])
  assert.deepEqual(catalog(tracks),[entry])
  assert.deepEqual(featuredTracks([entry,{...entry,key:'../../test'},{...entry,key:'https://example.com'},{...entry,duration:-10}]),
    [{...entry,id:'pick:local-test',saved:true,group:'personal'}])
  assert.deepEqual(segment(undefined,80),{start:0,end:79})
  assert.deepEqual(segment('bytes=12-24',80),{start:12,end:24})
  assert.deepEqual(segment('bytes=12-',80),{start:12,end:79})
  assert.deepEqual(segment('bytes=-5',80),{start:75,end:79})
  for(const value of ['bytes=80-','bytes=-','bytes=9-3','bytes=4-9,50-70'])assert.equal(segment(value,80),undefined)
})

test('胜负演出和结算不中断播放，暂停可续播，退出后不会被终场唤醒',async t=>{
  const {player,song,ctx,pending,elapse,elements}=rig(t)
  const sound=new Sound()
  sound.library=player
  sound.ctx=Object.assign(ctx,{state:'running'})
  player.configure(song,true,41)
  sound.endScene(true)
  assert.equal(pending.length,0)
  player.flight();pending[0].resolve();await flush()
  elements[0].currentTime=67.25
  sound.endScene(true)
  sound.endScene(true)
  elapse(60)
  assert.equal(player.playing,true)
  assert.equal(elements[0].paused,undefined)
  assert.equal(pending.length,1)
  sound.endScene(false);elapse(60)
  assert.equal(player.playing,false)
  sound.endScene(true)
  assert.equal(pending[1].at,67.25)
  sound.mute();sound.endScene(true)
  assert.equal(player.playing,false)
  assert.equal(pending.length,2)
})

test('结算页无模拟帧也会续播下一首，最后一首回到第一首',async t=>{
  const {player,song,ctx,pending,elements}=rig(t)
  const sound=new Sound(),list=[song,{...song}]
  sound.library=player;sound.ctx=Object.assign(ctx,{state:'running'})
  let i=0
  const next=()=>player.configure(list[i=1-i],true,25,next)
  player.configure(song,true,25,next)
  player.flight();pending[0].resolve();await flush()
  sound.endScene(true);sound.endScene(true)
  for(let n=0;n<2;n++){
    const old=elements[n].onended
    old()
    assert.equal(pending[n+1].at,0)
    assert.equal(i,(n+1)%2)
    pending[n+1].resolve();await flush()
    old()
    assert.equal(pending.length,n+2)
  }
  assert.ok(player.playing)
})

test('顺序播放仅在正曲结束后前进，试听、切换和暂停均不触发下一首',async t=>{
  const {player,song,elements,pending,elapse}=rig(t)
  let count=0
  const next=()=>count++
  player.configure(song,true,22,next)
  player.preview()
  assert.equal(elements[0].onended,null)
  pending[0].resolve();await flush();elapse(16020)
  assert.equal(count,0)
  player.flight();pending[1].resolve();await flush()
  assert.equal(elements[0].loop,false)
  const stale=elements[0].onended
  player.stop();stale()
  assert.equal(count,0)
  player.flight();pending[2].resolve();await flush()
  elements[0].onended()
  assert.equal(count,1)
  player.configure(song,true,22)
  player.flight()
  assert.equal(elements.at(-1).loop,true)
  assert.equal(elements.at(-1).onended,null)
})
test('导入后不播放，循环须主动启用，暂停续播且飞行时音乐音量仅受用户控制',async t=>{
  const {player,song,pending,levels,elements,elapse}=rig(t)
  player.configure(song,false,40);player.flight()
  assert.equal(pending.length,0)
  player.configure(song,true,40);player.flight()
  pending[0].resolve();await flush()
  assert.equal(elements[0].loop,true)
  const changes=levels.length
  for(let i=0;i<100;i++)player.flight()
  assert.equal(levels.length,changes)
  player.flight()
  assert.equal(levels.at(-1),.4)
  assert.equal(pending.length,1)
  elements[0].currentTime=8
  player.stop();elapse(60)
  assert.ok(elements[0].paused)
  player.preview();pending[1].resolve();await flush()
  assert.equal(pending[1].at,22)
  elapse(16020);assert.equal(player.playing,false)
  player.flight()
  assert.equal(pending[2].at,8)
  player.configure(song,true,0);player.flight()
  assert.equal(player.playing,false)
  assert.equal(pending.length,3)
})
test('切换曲目和移除时旧回调失效，播放失败不逐帧重试',async t=>{
  const {player,song,pending,states,elements}=rig(t)
  player.configure(song,true,35);player.preview()
  player.configure({...song},true,35);player.flight()
  assert.equal(elements[0].src,'')
  pending[0].reject();await flush()
  assert.equal(states.at(-1),'flight')
  pending[1].reject();await flush()
  assert.equal(states.at(-1),'error')
  player.flight();player.flight()
  assert.equal(pending.length,2)
  player.configure(undefined,false,0)
  assert.equal(elements[1].src,'')
})

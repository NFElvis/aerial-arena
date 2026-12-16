import test from 'node:test'
import assert from 'node:assert/strict'
import {audioFile,isLocal,limits,musicName} from '../src/localMusic.ts'
import {LibraryPlayer} from '../src/localPlayback.ts'
import {hangarMusic} from '../src/hangarMusic.ts'
import {featuredTracks} from '../src/featuredMusic.ts'
import {catalog,segment} from '../tools/local-selection.mjs'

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

test('主界面只在点击播放后续播，离开、手动暂停、失去曲目和静音均拦住自动播放',t=>{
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
  const battle={choice:get('flight'),enabled:get('enabled'),volume:get('level'),sequence:get('queue')}
  const prefs=new Map(),tracks=[{...song,id:'a',name:'甲',saved:true},{...song,id:'b',name:'乙',saved:true}]
  get('audio').checked=true
  const ui=hangarMusic({hangar:player,kick:()=>{}},(_,fallback)=>fallback,(k,v)=>prefs.set(k,v),battle)
  ui.options(tracks)
  ui.lobby(false);ui.lobby(true);get('deckNext').onclick()
  assert.equal(pending.length,0)
  assert.equal(prefs.get('lobbyTrack'),'b')
  get('deckPlay').onclick()
  assert.equal(pending.length,1)
  elements[0].currentTime=54
  ui.lobby(false)
  assert.equal(player.playing,false)
  ui.lobby(true)
  assert.equal(pending[1].at,54)
  get('deckPlay').onclick();ui.lobby(false);ui.lobby(true)
  assert.equal(player.playing,false)
  get('deckPlay').onclick()
  ui.options(tracks.slice(0,1))
  assert.equal(player.playing,false)
  get('audio').checked=false
  ui.refresh();get('deckPlay').onclick();ui.lobby(true)
  assert.equal(player.playing,false)
  assert.equal(pending.length,3)
  assert.equal(prefs.has('localTrack'),false)
})

test('本机精选只返回展示信息，拒绝路径和外部链接，支持试听所需的片段读取',()=>{
  const entry={key:'local-test',name:'测试',title:'Test',album:'示例',scene:'练习',duration:100}
  const tracks=new Map([[entry.key,{entry,file:'private.mp3',mtime:1,sha256:'secret'}]])
  assert.deepEqual(catalog(tracks),[entry])
  assert.deepEqual(featuredTracks([entry,{...entry,key:'../../test'},{...entry,key:'https://example.com'},{...entry,duration:-10}]),
    [{...entry,id:'pick:local-test',saved:true}])
  assert.deepEqual(segment(undefined,80),{start:0,end:79})
  assert.deepEqual(segment('bytes=12-24',80),{start:12,end:24})
  assert.deepEqual(segment('bytes=12-',80),{start:12,end:79})
  assert.deepEqual(segment('bytes=-5',80),{start:75,end:79})
  for(const value of ['bytes=80-','bytes=-','bytes=9-3','bytes=4-9,50-70'])assert.equal(segment(value,80),undefined)
})

test('顺序播放只在飞行中一首结束后前进，试听、切换和暂停均不触发下一首',async t=>{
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

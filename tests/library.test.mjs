import test from 'node:test'
import assert from 'node:assert/strict'
import {audioFile,isLocal,limits,musicName} from '../src/localMusic.ts'
import {LibraryPlayer} from '../src/localPlayback.ts'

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
  return {player,song,elements,pending,levels,states,elapse:ms=>{
    for(const [k,job] of [...timers])if(job.ms===ms){timers.delete(k);job.fn()}
  }}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve))
test('导入后不播放，循环须主动启用，暂停续播且座舱告警短暂降低曲目音量',async t=>{
  const {player,song,pending,levels,elements,elapse}=rig(t)
  player.configure(song,false,40);player.flight(false)
  assert.equal(pending.length,0)
  player.configure(song,true,40);player.flight(false)
  pending[0].resolve();await flush()
  assert.equal(elements[0].loop,true)
  for(let i=0;i<100;i++)player.flight(true)
  assert.ok(Math.abs(levels.at(-1)-.112)<1e-8)
  player.flight(false)
  assert.equal(levels.at(-1),.4)
  assert.equal(pending.length,1)
  elements[0].currentTime=8
  player.stop();elapse(60)
  assert.ok(elements[0].paused)
  player.preview();pending[1].resolve();await flush()
  assert.equal(pending[1].at,22)
  elapse(16020);assert.equal(player.playing,false)
  player.flight(false)
  assert.equal(pending[2].at,8)
  player.configure(song,true,0);player.flight(false)
  assert.equal(player.playing,false)
  assert.equal(pending.length,3)
})
test('切换曲目和移除时旧回调失效，播放失败不逐帧重试',async t=>{
  const {player,song,pending,states,elements}=rig(t)
  player.configure(song,true,35);player.preview()
  player.configure({...song},true,35);player.flight(false)
  assert.equal(elements[0].src,'')
  pending[0].reject();await flush()
  assert.equal(states.at(-1),'flight')
  pending[1].reject();await flush()
  assert.equal(states.at(-1),'error')
  player.flight(false);player.flight(false)
  assert.equal(pending.length,2)
  player.configure(undefined,false,0)
  assert.equal(elements[1].src,'')
})

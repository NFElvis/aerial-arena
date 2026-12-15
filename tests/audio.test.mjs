import test from 'node:test'
import assert from 'node:assert/strict'
import {create} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {airMix} from '../src/sound.ts'
import {engineBed,motorMix,windBed} from '../src/engineAudio.ts'
import {defaultMix,isLocal,parseMix,scoreRate,secondsPerBar,tracks} from '../src/score.ts'
import {renderScore} from '../src/scoreRenderer.ts'
import {audioFile,limits,musicName} from '../src/localMusic.ts'
import {Music} from '../src/music.ts'

test('配乐默认关闭；畸形记录、旧条目和超范围音量不会破坏设置',()=>{
  for(const saved of [null,'','[','null','false','{"track":"__proto__"}','{"track":"local:../../song"}']){
    assert.deepEqual(parseMix(saved),defaultMix)
  }
  const id='local:35e23bd8e8715a219d54f58a'
  assert.equal(isLocal(id),true)
  assert.deepEqual(parseMix(JSON.stringify({track:id,sfx:-22,music:110})),{track:id,sfx:0,music:100,voice:'zh'})
  assert.deepEqual(parseMix('{"track":"pulse","sfx":0,"music":54.6}'),{track:'pulse',sfx:0,music:55,voice:'zh'})
  for(const voice of ['zh','en','off'])assert.equal(parseMix(JSON.stringify({voice})).voice,voice)
  for(const voice of [false,'__proto__','English',0,null])assert.equal(parseMix(JSON.stringify({voice})).voice,'zh')
  assert.deepEqual(parseMix('{"sfx":"70","music":null}'),defaultMix)
  assert.equal(defaultMix.track,'off')
})

test('本地曲目只接收指定格式的音频头，拒绝空文件、伪装播放列表和超限文件',async()=>{
  const make=(name,data)=>new File([data],name)
  assert.equal(musicName('01 夜航.混音版.WAV'),'01 夜航.混音版')
  assert.equal(musicName('试\u202e音\x00.mp3'),'试音')
  assert.equal((await audioFile(make('A.WAV','RIFFxxxxWAVEfmt '))).type,'audio/wav')
  assert.equal((await audioFile(make('B.m4a','0000ftypM4A '))).type,'audio/mp4')
  assert.equal((await audioFile(make('C.mp3','ID3___'))).type,'audio/mpeg')
  await assert.rejects(audioFile(make('empty.ogg','')),/空文件/)
  await assert.rejects(audioFile(make('stream.mp3','#EXTM3U\n#EXTINF:0,stream')),/无效音频/)
  await assert.rejects(audioFile(make('path.m3u','ID3')),/不支持/)
  await assert.rejects(audioFile({name:'long.wav',size:limits.each+1}),/32 MiB/)
})

test('三首原创曲目的整段立体声、拍长、无削波、单声道兼容及无缝循环',()=>{
  const stamps=new Set()
  for(const id of Object.keys(tracks)){
    const {left,right,rate}=renderScore(id)
    assert.equal(rate,scoreRate)
    assert.equal(left.length,Math.round(secondsPerBar(id)*tracks[id].bars*rate))
    assert.equal(right.length,left.length)
    assert.ok(left.byteLength+right.byteLength<=14*1048576)
    assert.ok(tracks[id].cue<tracks[id].bars)
    let energy=0,mono=0,peak=0
    for(const channel of [left,right]){
      assert.ok(Math.abs(channel.at(-1)-channel[0])<.00001,id+' seam')
    }
    for(let i=0;i<left.length;i++){
      const l=left[i],r=right[i]
      energy+=l*l+r*r;mono+=(l+r)**2*.5
      peak=Math.max(peak,Math.abs(l),Math.abs(r))
    }
    const rms=Math.sqrt(energy/left.length/2)
    assert.ok(rms>.13&&rms<.17,id+' RMS: '+rms)
    assert.ok(peak>.3&&peak<.8,id+' peak: '+peak)
    assert.ok(mono/energy>.8&&mono/energy<.995,id+' stereo field')
    stamps.add(left.slice(0,128).join(','))
  }
  assert.equal(stamps.size,3)
})

test('独立随机声床可重建，双声道有区别，五个机型音调、机翼负载及来去声像跟随当前快照',()=>{
  for(const render of [engineBed,windBed]){
    const a=render(32000,0),b=render(32000,1)
    assert.deepEqual(a,render(32000,0))
    assert.notDeepEqual(a.slice(0,16),b.slice(0,16))
    assert.ok(a.every(x=>Math.abs(x)<1))
    assert.ok(Math.abs(a[0]-a.at(-1))<.00001)
  }
  const s=create(false,1237,{physics:'realistic'}),[a,b]=s.p
  const pitches=jetIds.map(jet=>motorMix({...a,jet},false).pitch)
  assert.equal(new Set(pitches).size,jetIds.length)
  assert.ok(motorMix({...a,port:.8},true).buffetPan<0)
  assert.ok(motorMix({...a,starboard:.8},true).buffetPan>0)
  const cold=motorMix(a,false),hot=motorMix({...a,surge:1},false)
  assert.ok(hot.heat>cold.heat&&hot.burner>cold.burner)
  assert.ok(motorMix({...a,surge:1},true).heat<hot.heat)
  Object.assign(a,{x:0,y:740,z:0,vx:0,vy:0,vz:0,yaw:0})
  Object.assign(b,{x:35,y:740,z:100,vx:0,vy:0,vz:-340})
  const before=structuredClone(s),incoming=airMix(s,0)
  assert.deepEqual(s,before)
  b.z=-100
  const leaving=airMix(s,0)
  assert.ok(incoming.pan>0&&incoming.flyby>0&&incoming.flybyRate>leaving.flybyRate)
  s.free=true;assert.equal(airMix(s,0).flyby,0)
})

// A controlled worker and an audio clock allow testing delayed replies and
// hundreds of seeks without waiting for wall-clock time or a sound device.
function transport(t){
  const jobs=[],starts=[],states=[],levels=[]
  function install(key,value){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  install('window',{setTimeout:()=>1,clearTimeout(){}})
  install('SCORE_WORKER','')
  install('Worker',class{
    constructor(){jobs.push(this)}
    postMessage(id){this.id=id}
    terminate(){this.done=true}
    deliver(){
      const channel=new Float32Array(32)
      this.onmessage({data:{left:channel,right:channel,rate:24000}})
    }
  })
  const node={connect(target){return target},disconnect(){}}
  const ctx={
    currentTime:0,
    createBuffer(){return {duration:64,copyToChannel(){}}},
    createGain(){
      return {...node,gain:{value:0,setTargetAtTime(level){levels.push(level)},
        setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}}}
    },
    createBufferSource(){
      return {...node,start(t,offset){starts.push({source:this,t,offset})},stop(t){this.stopAt=t}}
    }
  }
  return {music:new Music(ctx,{},state=>states.push(state)),ctx,jobs,starts,states,levels}
}

test('快速切歌和延迟回调不串音，试听只在明确请求后启动，停止后缓存可复用',t=>{
  const {music,jobs,states,starts}=transport(t)
  music.configure('off',45);music.flight(false);assert.equal(jobs.length,0)
  music.configure('break',45);music.preview();assert.equal(states.at(-1),'loading')
  music.configure('pulse',45);music.preview();assert.ok(jobs[0].done)
  jobs[0].deliver();assert.equal(starts.length,0)
  music.stop();jobs[1].deliver();assert.equal(starts.length,0)
  music.preview()
  assert.equal(jobs.length,2);assert.equal(states.at(-1),'preview')
  assert.equal(starts[0].offset,tracks.pulse.cue*secondsPerBar('pulse'))
  assert.equal(starts[0].source.loop,true)
  assert.equal(starts[0].source.stopAt,16.02)
  music.configure('off',45);assert.equal(music.playing,false)
  music.configure('pulse',45);music.preview();assert.equal(jobs.length,3)
  jobs[2].onerror({preventDefault(){}})
  assert.equal(states.at(-1),'unavailable')
  music.preview();jobs[3].deliver();assert.equal(states.at(-1),'preview')
  music.stop()
})

test('重复拖动回放仅合成一次，配乐按音频时钟续播，提示自动压低音乐，零音量停播',t=>{
  const {music,ctx,jobs,starts,levels}=transport(t)
  music.configure('horizon',50)
  for(let i=0;i<100;i++){music.flight(false);music.stop()}
  music.flight(false);assert.equal(jobs.length,1)
  jobs[0].deliver();assert.equal(starts.length,1)
  const full=levels.at(-1)
  music.flight(true);assert.ok(levels.at(-1)<.55*full)
  music.flight(false);assert.equal(levels.at(-1),full)
  ctx.currentTime=67.25;music.stop()
  ctx.currentTime=98.75;music.flight(false)
  assert.equal(starts.at(-1).offset,3.25)
  starts[0].source.onended()
  assert.equal(music.playing,true)
  music.configure('horizon',0);music.flight(false)
  assert.equal(music.playing,false)
  assert.equal(jobs.length,1)
})

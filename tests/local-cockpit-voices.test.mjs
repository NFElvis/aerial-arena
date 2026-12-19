import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {CockpitAudio} from '../src/cockpitAudio.ts'
import {readVoiceFolder,hasLocalVoice} from '../src/localCockpitVoices.ts'

const cues=['pull-up','over-g','locked','incoming','altitude','angle','traffic','engine']
const group=(folder,length=800)=>
  cues.map(cue=>{
    const name=cue+'.mp3'
    return {name,webkitRelativePath:'cockpit-voice/'+folder+'/'+name,size:length,
      arrayBuffer:async()=>{const x=new Uint8Array(length);x.set([73,68,51,24]);return x.buffer}}
  })

test('完整中英俄和优香语言按现有目录识别，只为八条告警读取字节',async()=>{
  const folders=['zh','en','ru','yuuka/zh','yuuka/en','yuuka/ja']
  let calls=0
  const clips=await readVoiceFolder([...folders.flatMap(f=>group(f)),
    {name:'README.md',size:2048,webkitRelativePath:'cockpit-voice/README.md',
      arrayBuffer(){assert.fail('不应读取其他文件')}}],async b=>{calls++;structuredClone(b,{transfer:[b]});return true})
  assert.equal(calls,48)
  assert.deepEqual(Object.keys(clips),['zh','en','ru','yuuka-zh','yuuka-en','yuuka-ja'])
  assert.equal(clips.zh.engine.byteLength,800)
  assert.equal(hasLocalVoice(clips,'yuuka-ja'),true)
  assert.equal(hasLocalVoice({},'yuuka-ja'),false)
})

test('拒绝选错文件夹、重复、缺失、过大及无效 MP3',async()=>{
  await assert.rejects(readVoiceFolder([],async()=>true),/未找到/)
  await assert.rejects(readVoiceFolder(Array(257).fill(null),async()=>true),/整个游戏目录/)
  await assert.rejects(readVoiceFolder([...group('zh'),...group('zh')],async()=>true),/重复/)
  await assert.rejects(readVoiceFolder(group('zh').slice(1),async()=>true),/完整/)
  await assert.rejects(readVoiceFolder(group('zh',24577),async()=>true),/大小/)
  await assert.rejects(readVoiceFolder(group('zh'),async()=>false),/无法读取/)
})

test('导入覆盖同选项、音频解码不转移原缓冲，移除后清缓存并恢复内置',async t=>{
  const original=Object.fromEntries(cues.map(c=>[c,'data:audio/mpeg;base64,'+btoa('B')]))
  t.mock.method(globalThis,'atob',globalThis.atob)
  globalThis.COCKPIT_VOICE={zh:original}
  t.after(()=>{delete globalThis.COCKPIT_VOICE})
  const clips=await readVoiceFolder(group('zh'),async()=>true)
  const seen=[]
  let rejectLocal=false
  const player=new CockpitAudio({decodeAudioData:async bytes=>{
    const header=new Uint8Array(bytes)[0]
    seen.push(header);structuredClone(bytes,{transfer:[bytes]})
    if(rejectLocal&&header===73)throw Error('故障')
    return {duration:.4}
  }},{},()=>{})
  await player.prepare('zh')
  player.setLocal(clips);await player.prepare('zh')
  assert.deepEqual(seen,[...Array(8).fill(66),...Array(8).fill(73)])
  assert.equal(clips.zh.engine.byteLength,800)
  rejectLocal=true
  player.setLocal(clips);await player.prepare('zh')
  assert.deepEqual(seen.slice(-16),[...Array(8).fill(73),...Array(8).fill(66)])
  player.setLocal({});await player.prepare('zh')
  assert.deepEqual(seen.slice(-8),Array(8).fill(66))
})

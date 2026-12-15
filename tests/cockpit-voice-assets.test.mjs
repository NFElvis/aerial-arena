import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {alertLabels} from '../src/cockpitAlerts.ts'
import {packIds,voicePacks,savedVoice,savedPack} from '../src/voicePacks.ts'
import {readVoices} from '../tools/voice-assets.mjs'

test('标准座舱和优香独立记忆语言，保留旧中文、英语、俄语及仅提示音设置',()=>{
  assert.equal(savedPack(''),'standard')
  assert.equal(savedPack('yuuka'),'yuuka')
  assert.equal(savedPack('constructor'),'standard')
  for(const id of ['zh','en','ru','off'])assert.equal(savedVoice('standard',id),id)
  for(const id of ['yuuka-zh','yuuka-en','yuuka-ja','off'])assert.equal(savedVoice('yuuka',id),id)
  assert.notEqual(voicePacks.standard.key,voicePacks.yuuka.key)
  assert.equal(voicePacks.standard.key,'voice')
  assert.equal(savedVoice('yuuka','ru'),'yuuka-zh')
  assert.equal(savedVoice('standard','yuuka-ja'),'zh')
})

test('两包共 48 句不同录音，构建结果逐条对应正确的语音包、语言和告警',async()=>{
  const voices=await readVoices()
  const hashes=new Set()
  assert.deepEqual(Object.keys(voices),['zh','en','ru','yuuka-zh','yuuka-en','yuuka-ja'])
  for(const pack of packIds){
    let bytes=0
    for(const id of voicePacks[pack].ids){
      const lang=id.split('-').at(-1)
      const dir=pack==='standard'?lang:'yuuka/'+lang
      for(const cue of Object.keys(alertLabels)){
        const clip=await readFile(new URL('../assets/cockpit-voice/'+dir+'/'+cue+'.mp3',import.meta.url))
        assert.equal(voices[id][cue],'data:audio/mpeg;base64,'+clip.toString('base64'))
        hashes.add(createHash('sha256').update(clip).digest('hex'))
        bytes+=clip.length
      }
    }
    assert.ok(bytes<224*1024)
  }
  assert.equal(hashes.size,48)
})

test('中英俄座舱语音使用 24 个不同的本地 MP3，符合单文件音频预算',async()=>{
  const fingerprints=new Set()
  let bytes=0
  for(const language of ['zh','en','ru'])for(const cue of Object.keys(alertLabels)){
    const relative='../assets/cockpit-voice/'+language+'/'+cue+'.mp3'
    const clip=await readFile(new URL(relative,import.meta.url))
    assert(clip.length>=512&&clip.length<=24*1024,relative)
    assert(clip.subarray(0,3).toString('ascii')==='ID3'||
      (clip[0]===0xff&&(clip[1]&0xe0)===0xe0),relative+' 的 MP3 字节头无效')
    fingerprints.add(createHash('sha256').update(clip).digest('hex'))
    bytes+=clip.length
  }
  assert.equal(fingerprints.size,24)
  assert(bytes<=224*1024)
})

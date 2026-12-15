import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {alertLabels} from '../src/cockpitAlerts.ts'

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

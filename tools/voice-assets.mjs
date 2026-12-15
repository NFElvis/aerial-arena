import {readFile} from 'node:fs/promises'
import {alertLabels} from '../src/cockpitAlerts.ts'
import {packIds,voicePacks} from '../src/voicePacks.ts'

export async function readVoices(){
  const packs=await Promise.all(packIds.map(async pack=>{
    let total=0
    const voices=await Promise.all(voicePacks[pack].ids.map(async id=>{
      const folder=id.replace('-','/')
      const clips=await Promise.all(Object.keys(alertLabels).map(async cue=>{
        const path='assets/cockpit-voice/'+folder+'/'+cue+'.mp3'
        const bytes=await readFile(path)
        if(bytes.length<512||bytes.length>24*1024)throw new Error('Invalid cockpit clip size: '+path)
        total+=bytes.length
        return [cue,'data:audio/mpeg;base64,'+bytes.toString('base64')]
      }))
      return [id,Object.fromEntries(clips)]
    }))
    if(total>224*1024)throw new Error('Voice pack exceeds the 224 KiB offline budget: '+pack)
    return voices
  }))
  return Object.fromEntries(packs.flat())
}

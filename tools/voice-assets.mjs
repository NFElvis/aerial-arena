import {readFile} from 'node:fs/promises'
import {alertLabels} from '../src/cockpitAlerts.ts'

export async function readVoices(){
  const spoken=await Promise.all(['zh','en','ru'].flatMap(locale=>
    Object.keys(alertLabels).map(async cue=>{
      const path='assets/cockpit-voice/'+locale+'/'+cue+'.mp3'
      const bytes=await readFile(path)
      if(bytes.length<512||bytes.length>24*1024)throw new Error('Invalid cockpit clip size: '+path)
      return {locale,cue,bytes}
    })))
  const voices={zh:{},en:{},ru:{}}
  let total=0
  for(const {locale,cue,bytes} of spoken){
    total+=bytes.length
    voices[locale][cue]='data:audio/mpeg;base64,'+bytes.toString('base64')
  }
  if(total>224*1024)throw new Error('Cockpit voice exceeds the 224 KiB offline budget')
  return voices
}

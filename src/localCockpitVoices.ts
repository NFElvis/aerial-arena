import type {AlertCue} from './cockpitAlerts.ts'
import type {SpokenVoice} from './voicePacks.ts'

const cues=['pull-up','over-g','locked','incoming','altitude','angle','traffic','engine'] as const satisfies readonly AlertCue[]
const voices=['zh','en','ru','yuuka-zh','yuuka-en','yuuka-ja'] as const satisfies readonly SpokenVoice[]
const maxClip=24*1024
export type VoiceClips=Partial<Record<SpokenVoice,Record<AlertCue,ArrayBuffer>>>
type AudioFile=Pick<File,'name'|'webkitRelativePath'|'size'|'arrayBuffer'>
export const hasLocalVoice=(clips:VoiceClips,id:SpokenVoice)=>Object.hasOwn(clips,id)
function validBytes(bytes:unknown):bytes is ArrayBuffer{
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<512||bytes.byteLength>maxClip)return false
  const header=new Uint8Array(bytes,0,3)
  return header[0]===0x49&&header[1]===0x44&&header[2]===0x33||
    header[0]===0xff&&(header[1]&0xe0)===0xe0
}

export async function readVoiceFolder(
  files:readonly AudioFile[],
  validate:(data:ArrayBuffer)=>Promise<boolean>
):Promise<VoiceClips>{
  if(files.length>256)throw Error('请选择座舱告警目录，不要选择整个游戏目录。')
  const grouped=new Map<SpokenVoice,Map<AlertCue,AudioFile>>()
  for(const file of files){
    const path=file.webkitRelativePath.split('/')
    if(path.length<2||path.length>4||path.some(segment=>!segment||segment==='.'||segment==='..'||segment.includes('\\')))continue
    const name=path.at(-1)!
    if(name!==file.name)continue
    const cue=cues.find(c=>name===c+'.mp3')
    if(!cue)continue
    const lang=path.at(-2)!
    const id=path.at(-3)?.toLowerCase()==='yuuka'?'yuuka-'+lang:lang
    const voice=voices.find(v=>v===id)
    if(!voice)continue
    const group=grouped.get(voice)??new Map<AlertCue,AudioFile>()
    if(group.has(cue))throw Error('目录中有重复的告警录音。')
    group.set(cue,file)
    grouped.set(voice,group)
  }
  if(!grouped.size)throw Error('未找到告警文件。请选择含语言子目录的 cockpit-voice 文件夹。')
  for(const group of grouped.values()){
    if(group.size!==cues.length)throw Error('每种语言需要完整的 8 条 MP3 告警。')
    for(const file of group.values())
      if(file.size<512||file.size>maxClip)throw Error('录音文件大小不符合告警格式。')
  }
  const parsed:VoiceClips={}
  for(const [voice,group] of grouped){
    const entries=await Promise.all(cues.map(async cue=>{
      const bytes=await group.get(cue)!.arrayBuffer()
      if(!validBytes(bytes)||!await validate(bytes.slice(0)))throw Error('有告警 MP3 无法读取，未更改原设置。')
      return [cue,bytes] as const
    }))
    parsed[voice]=Object.fromEntries(entries) as Record<AlertCue,ArrayBuffer>
  }
  return parsed
}

function vetted(value:unknown):VoiceClips{
  const result:VoiceClips={}
  if(!value||typeof value!=='object')return result
  for(const id of voices){
    const group=(value as VoiceClips)[id]
    if(group&&cues.every(cue=>validBytes(group[cue])))result[id]=group
  }
  return result
}
async function connection(){
  return await new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('aa1.local-cockpit-voices',1)
    request.onupgradeneeded=()=>{request.result.createObjectStore('voice')}
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(Error('座舱语音存储暂时不可用。'))
    request.onsuccess=()=>resolve(request.result)
  })
}
async function access(clips?:VoiceClips):Promise<VoiceClips>{
  const db=await connection()
  try{
    return await new Promise((resolve,reject)=>{
      const txn=db.transaction('voice',clips?'readwrite':'readonly'),store=txn.objectStore('voice')
      const request=clips?(Object.keys(clips).length?store.put(clips,'local'):store.delete('local')):store.get('local')
      txn.oncomplete=()=>resolve(clips??vetted(request.result))
      txn.onabort=txn.onerror=()=>reject(txn.error)
    })
  }finally{db.close()}
}
export const loadVoiceClips=()=>access()
export const saveVoiceClips=(clips:VoiceClips)=>access(clips)

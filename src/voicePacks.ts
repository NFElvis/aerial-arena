// The standard ids are also the original saved preferences. Namespacing
// the new recordings keeps preparation, playback and cache keys independent.
export const voicePacks={
  standard:{name:'标准座舱',key:'voice',ids:['zh','en','ru']},
  yuuka:{name:'优香 2.0',key:'voiceYuuka',ids:['yuuka-zh','yuuka-en','yuuka-ja']}
} as const
export type VoicePack=keyof typeof voicePacks
export type SpokenVoice=typeof voicePacks[VoicePack]['ids'][number]
export type VoiceLanguage=SpokenVoice|'off'
export const voiceNames:Record<VoiceLanguage,string>={
  zh:'中文',en:'英语',ru:'俄语','yuuka-zh':'中文','yuuka-en':'英语','yuuka-ja':'日语',off:'仅提示音'
}
declare const PUBLIC_SITE:boolean
export const publicSite=typeof PUBLIC_SITE!=='undefined'&&PUBLIC_SITE
export const packIds=(publicSite?['standard']:Object.keys(voicePacks)) as VoicePack[]
export const languagesFor=(pack:VoicePack,hasLocal: (id:SpokenVoice)=>boolean=()=>false):readonly SpokenVoice[]=>
  publicSite?voicePacks[pack].ids.filter(id=>id==='zh'||id==='en'||hasLocal(id)):voicePacks[pack].ids
export const savedPack=(value:string,available:readonly VoicePack[]=packIds):VoicePack=>value==='yuuka'&&available.includes('yuuka')?'yuuka':'standard'
export function savedVoice(pack:VoicePack,value:string,ids:readonly SpokenVoice[]=languagesFor(pack)):VoiceLanguage{
  return value==='off'?'off':ids.find(id=>id===value)??ids[0]??'off'
}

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
export const packIds=Object.keys(voicePacks) as VoicePack[]
export const savedPack=(value:string):VoicePack=>value==='yuuka'?'yuuka':'standard'
export function savedVoice(pack:VoicePack,value:string):VoiceLanguage{
  const ids=voicePacks[pack].ids
  return value==='off'?'off':ids.find(id=>id===value)??ids[0]
}

import type {VoiceLanguage} from './cockpitAlerts.ts'
// Original scores. All times in the arrangements are eighth notes; tracks
// are rendered on demand, independently of the simulation and replay clock.
export const tracks={
  break:  {name:'破云',     style:'弦乐 · 战鼓', bpm:124, beats:4, bars:32, cue:24},
  horizon:{name:'潮汐之上', style:'钢琴 · 氛围', bpm:90,  beats:3, bars:36, cue:6},
  pulse:  {name:'红线追逐', style:'电子 · 追逐', bpm:144, beats:4, bars:40, cue:24}
} as const
export type Track=keyof typeof tracks
export type LocalId=`local:${string}`
export const isLocal=(id:unknown):id is LocalId=>typeof id==='string'&&/^local:[0-9a-f]{24}$/.test(id)
export type Selection=Track|LocalId|'off'
export type AudioMix={track:Selection,sfx:number,music:number,voice:VoiceLanguage}
export const defaultMix:AudioMix={track:'off',sfx:85,music:42,voice:'zh'}
export function parseMix(raw:string|null):AudioMix{
  let value:Partial<AudioMix>|undefined
  try{ value=JSON.parse(raw??'null') }catch{}
  const volume=(v:unknown,base:number)=>typeof v==='number'&&Number.isFinite(v)?
    Math.round(Math.min(100,Math.max(0,v))):base
  return {
    track:typeof value?.track==='string'&&(Object.hasOwn(tracks,value.track)||isLocal(value.track))?value.track:'off',
    voice:value?.voice==='en'||value?.voice==='off'?value.voice:defaultMix.voice,
    sfx:volume(value?.sfx,defaultMix.sfx),music:volume(value?.music,defaultMix.music)
  }
}
export const secondsPerBar=(id:Track)=>60*tracks[id].beats/tracks[id].bpm
export const scoreRate=24000

import {CockpitAudio} from '../src/cockpitAudio.ts'
import {archive} from '../src/archiveMusic.ts'
import type {AlertCue,CockpitIndicators,VoiceLanguage} from '../src/cockpitAlerts.ts'

declare const AUDIT_INPUTS:Record<AlertCue,CockpitIndicators>
declare const COCKPIT_VOICE:Record<'zh'|'en',Record<AlertCue,string>>
const labels={'pull-up':'拉起','over-g':'过载',locked:'已被锁定',incoming:'导弹来袭'}
const list=document.querySelector('pre')!,result=document.querySelector('strong')!
const log=(message:string)=>list.textContent+=message+'\n'
function peak(samples:Float32Array){
  let value=0
  for(const sample of samples)value=Math.max(value,Math.abs(sample))
  return value
}
async function render(cue:AlertCue,language:VoiceLanguage,mode='pilot'){
  const hz=48000,ctx=new OfflineAudioContext(1,hz*2,hz)
  const player=new CockpitAudio(ctx,ctx.destination,()=>{})
  await player.prepare(language)
  const reading=mode==='watch'?undefined:AUDIT_INPUTS[cue]
  player.flight(reading,language)
  await Promise.resolve()
  const checkpoint=ctx.suspend(.25)
  const rendered=ctx.startRendering()
  await checkpoint
  const second=ctx.currentTime
  if(mode==='pause')player.stop()
  else player.flight(reading,language)
  await Promise.resolve()
  await ctx.resume()
  const wave=(await rendered).getChannelData(0),max=peak(wave)
  if(mode==='watch'){
    if(max!==0)throw Error('观战时误报')
    return
  }
  if(!(max>.02&&max<1))throw Error('静音或削顶 '+cue)
  if(language==='off'||mode==='pause'){
    if(peak(wave.subarray(hz*.33))!==0)throw Error('发现残留语音 '+mode)
    return
  }
  // Compare every sample of the spoken part to the expected recording.
  // A beep alone, the wrong language or a truncated sentence must fail.
  const bytes=Uint8Array.from(atob(COCKPIT_VOICE[language][cue].split(',')[1]),c=>c.charCodeAt(0))
  const reference=(await ctx.decodeAudioData(bytes.buffer)).getChannelData(0)
  const start=Math.round(hz*(.19+(cue==='over-g'?second:0)))
  let error=0
  for(let i=0;i<reference.length;i++)error=Math.max(error,Math.abs(wave[start+i]-reference[i]))
  if(!(error<.001&&peak(reference)>.05))throw Error(language+' '+cue+' 语音不符 '+error)
  log((language==='zh'?'中文':'英语')+'　'+labels[cue]+'　'+Math.round(reference.length/hz*1000)+' 毫秒　峰值 '+max.toFixed(3))
}
async function check(){
  for(const language of ['zh','en'] as const)for(const cue of Object.keys(labels) as AlertCue[])
    await render(cue,language)
  await render('incoming','off')
  await render('incoming','zh','pause')
  await render('locked','en','watch')
  log('仅提示音、暂停、观战静默均通过')
  // Decode the public-domain archive directly into memory. No media
  // element, playback, recording device or live output is involved.
  const ctx=new OfflineAudioContext(1,1,24000)
  const file=await ctx.decodeAudioData(await archive.file.arrayBuffer())
  const level=peak(file.getChannelData(0))
  if(Math.abs(file.duration-archive.duration)>.25||!(level>.01&&level<1.2))throw Error('历史录音校验失败')
  log('内置历史录音　'+file.duration.toFixed(2)+' 秒　峰值 '+level.toFixed(3))
  result.textContent='12 项检查通过'
}
void check().catch(error=>{result.textContent='检查失败 '+String(error)})

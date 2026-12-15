import {CockpitAudio} from '../src/cockpitAudio.ts'
import {archive} from '../src/archiveMusic.ts'
import {create} from '../src/core.ts'
import {gunIds,guns} from '../src/catalog.ts'
import {Sound} from '../src/sound.ts'
import {alertLabels as labels,type AlertCue,type CockpitIndicators,type VoiceLanguage} from '../src/cockpitAlerts.ts'

declare const AUDIT_INPUTS:Record<AlertCue,CockpitIndicators>
declare const COCKPIT_VOICE:Record<'zh'|'en'|'ru',Record<AlertCue,string>>
const list=document.querySelector('pre')!,result=document.querySelector('strong')!
const log=(message:string)=>list.textContent+=message+'\n'
function peak(samples:Float32Array){
  let value=0
  for(const sample of samples)value=Math.max(value,Math.abs(sample))
  return value
}
async function render(cue:AlertCue,language:VoiceLanguage,mode='pilot'){
  const hz=48000,ctx=new OfflineAudioContext(1,hz*3,hz)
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
  const start=Math.round(hz*(.19+(['over-g','angle','altitude'].includes(cue)?second:0)))
  let error=0
  for(let i=0;i<reference.length;i++)error=Math.max(error,Math.abs(wave[start+i]-reference[i]))
  if(!(error<.001&&peak(reference)>.05))throw Error(language+' '+cue+' 语音不符 '+error)
  log(({zh:'中文',en:'英语',ru:'俄语'})[language]+'　'+labels[cue]+'　'+Math.round(reference.length/hz*1000)+' 毫秒　峰值 '+max.toFixed(3))
}
// Exercise the actual flight mixer entirely in a private offline graph.
// During suspended checkpoints expose the active state to event scheduling.
// No call to kick(), media elements or the system playback device.
async function renderEffects(){
  const hz=48000,ctx=new OfflineAudioContext(3,4*hz,hz)
  const mix=new Sound()
  mix.ctx=new Proxy(ctx,{get(target,key){
    if(key==='state')return target.state==='closed'?'closed':'running'
    const value=Reflect.get(target,key,target)
    return typeof value==='function'?value.bind(target):value
  }}) as unknown as AudioContext
  const splitter=ctx.createChannelSplitter(2),out=ctx.createChannelMerger(3)
  mix.bus=ctx.createDynamicsCompressor()
  mix.bus.connect(splitter)
  splitter.connect(out,0,0);splitter.connect(out,1,1)
  out.connect(ctx.destination)
  mix.events=ctx.createGain()
  mix.events.connect(mix.bus)
  mix.events.connect(out,0,2)
  const s=create(true,0,{physics:'realistic'}),a=s.p[0]
  a.throttle=1;a.speed=278
  mix.step(s,0)
  const stops=Array.from({length:210},(_,i)=>ctx.suspend((i+1)/60))
  const wave=ctx.startRendering()
  for(let i=1;i<=stops.length;i++){
    await stops[i-1]
    if(i===210)mix.mute()
    else{
      s.tick=i
      if(i>=30&&i<180){
        a.gun=gunIds[Math.floor((i-30)/30)]
        if((i-30)%30%guns[a.gun].beat===0)a.shots++
      }
      if(i===180){a.life-=12;a.impact=2;a.hitPart='port'}
      mix.step(s,0,i>=120&&i<150)
    }
    await ctx.resume()
  }
  const stereo=await wave
  const events=stereo.getChannelData(2)
  for(let i=0;i<gunIds.length;i++){
    const start=hz*(i+1)/2
    if(peak(events.subarray(start,start+.4*hz))<.022)throw Error('缺少音效 '+gunIds[i])
  }
  for(let channel=0;channel<2;channel++){
    const data=stereo.getChannelData(channel),high=peak(data)
    if(!(high>.05&&high<.98&&peak(data.subarray(hz*3.85))<.0001))throw Error('混音峰值或暂停异常 '+high)
    log('声道 '+(channel+1)+'　满油门、五种连射、受损、静音　峰值 '+high.toFixed(3))
  }
}
async function check(){
  for(const language of ['zh','en','ru'] as const)for(const cue of Object.keys(labels) as AlertCue[])
    await render(cue,language)
  await render('incoming','off')
  await render('incoming','zh','pause')
  await render('locked','en','watch')
  log('仅提示音、暂停、观战静默均通过')
  await renderEffects()
  // Decode the public-domain archive directly into memory. No media
  // element, playback, recording device or live output is involved.
  const ctx=new OfflineAudioContext(1,1,24000)
  const file=await ctx.decodeAudioData(await archive.file.arrayBuffer())
  const level=peak(file.getChannelData(0))
  if(Math.abs(file.duration-archive.duration)>.25||!(level>.01&&level<1.2))throw Error('历史录音校验失败')
  log('内置历史录音　'+file.duration.toFixed(2)+' 秒　峰值 '+level.toFixed(3))
  result.textContent='29 项检查通过'
}
void check().catch(error=>{result.textContent='检查失败 '+String(error)})

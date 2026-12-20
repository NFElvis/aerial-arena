import {effectBank} from '../src/impactAudio.ts'
import {CockpitAudio} from '../src/cockpitAudio.ts'
import {create,step,position,orientation} from '../src/core.ts'
import {Vector3} from 'three'
import {matchSetup} from '../src/catalog.ts'
import {spawnPiece} from '../src/projectiles.ts'
import {gunIds,guns} from '../src/catalog.ts'
import {Sound} from '../src/sound.ts'
import {comparison} from './decoy-fixture.ts'
import {cockpitIndicators} from '../src/cockpitAlerts.ts'
import {outputGraph,type Group} from '../src/mixer.ts'
import {alertLabels as labels,type AlertCue,type CockpitIndicators,type VoiceLanguage} from '../src/cockpitAlerts.ts'
import {packIds,voicePacks,voiceNames,type SpokenVoice} from '../src/voicePacks.ts'

declare const AUDIT_INPUTS:Record<AlertCue,CockpitIndicators>
declare const COCKPIT_VOICE:Record<SpokenVoice,Record<AlertCue,string>>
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
  log(voiceNames[language]+'　'+labels[cue]+'　'+Math.round(reference.length/hz*1000)+' 毫秒　峰值 '+max.toFixed(3))
}
// Exercise the actual flight mixer entirely in a private offline graph.
// At suspended checkpoints expose the active state to event scheduling.
// No call to kick(), media elements or the system playback device.
function offline(ctx:OfflineAudioContext){
  return new Proxy(ctx,{get(target,key){
    if(key==='state')return target.state==='closed'?'closed':'running'
    const value=Reflect.get(target,key,target)
    return typeof value==='function'?value.bind(target):value
  }}) as unknown as AudioContext
}
async function renderEffects(){
  const hz=48000,ctx=new OfflineAudioContext(3,4*hz,hz)
  const mix=new Sound()
  const splitter=ctx.createChannelSplitter(2),out=ctx.createChannelMerger(3)
  mix.connect(offline(ctx),splitter)
  const count=await mix.warmEffects()
  if(count!==effectBank.length)throw Error('后台音效准备不完整 '+count)
  log('后台已准备 '+count+' 段短音')
  splitter.connect(out,0,0);splitter.connect(out,1,1)
  out.connect(ctx.destination)
  mix.events!.connect(out,0,2)
  const s=create(true,0,{physics:'realistic'}),a=s.p[0]
  a.throttle=1;a.speed=278
  mix.step(s,0)
  const stops=Array.from({length:216},(_,i)=>ctx.suspend((i+1)/60))
  const wave=ctx.startRendering()
  for(let i=1;i<=stops.length;i++){
    await stops[i-1]
    if(i===216)mix.mute()
    else{
      s.tick=i
      if(i===8){a.boosting=true;a.surge=.81}
      if(i===35){a.surge=.98;a.load=.86}
      if(i===65){a.boosting=false;a.surge=.64}
      if(i===90){a.load=.35;a.surge=0}
      if(i>=30&&i<210){
        a.gun=gunIds[Math.floor((i-30)/30)]
        if((i-30)%30%guns[a.gun].beat===0)a.shots+=a.gun==='pod'?2:1
      }
      if(i===210){a.life-=12;a.impact=2;a.hitPart='port'}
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
    log('声道 '+(channel+1)+'　满油门、各组开火、受损、静音　峰值 '+high.toFixed(3))
  }
}
// Subtract two identical, simultaneous mixes. Only one has a constant
// probe in its music input. A shared compressor would change this delta.
async function isolation(){
  const hz=48000,ctx=new OfflineAudioContext(2,2*hz,hz)
  const out=ctx.createChannelMerger(2),withProbe=ctx.createGain(),plain=ctx.createGain()
  withProbe.connect(out,0,0);plain.connect(out,0,1);out.connect(ctx.destination)
  const a=outputGraph(ctx,withProbe),b=outputGraph(ctx,plain)
  const probe=ctx.createConstantSource(),value=.025
  probe.offset.value=value;probe.connect(a.music);probe.start()
  const dry=ctx.createGain()
  dry.connect(a.groups.alerts);dry.connect(b.groups.alerts)
  const voice=new CockpitAudio(ctx,dry,()=>{})
  await voice.prepare('zh')
  voice.flight(AUDIT_INPUTS.incoming,'zh')
  await Promise.resolve()
  const data=await ctx.startRendering()
  const x=data.getChannelData(0),y=data.getChannelData(1)
  let error=0
  for(let i=0;i<x.length;i++)error=Math.max(error,Math.abs(x[i]-y[i]-value))
  if(!(peak(y.subarray(hz*.19))>.1&&error<.0001))throw Error('告警与配乐未隔离 '+error+' '+peak(y))
  log('中文来袭告警与配乐通道独立　最大误差 '+error.toExponential(2))
}
async function sliders(){
  const hz=48000,ctx=new OfflineAudioContext(3,3*hz,hz)
  const out=ctx.createChannelMerger(3)
  out.connect(ctx.destination)
  const groups:Group[]=['flight','events','alerts']
  const mixes=groups.map((active,i)=>{
    const mix=new Sound(),dest=ctx.createGain()
    for(const group of groups)mix.setMix(group,group===active?100:0)
    dest.connect(out,0,i);mix.connect(offline(ctx),dest)
    mix.setVoice('off')
    return mix
  })
  const s=create(true,0,{physics:'realistic'})
  mixes.forEach(mix=>mix.step(s,0))
  const stops=[.45,.85,1.18,1.65,2.12,2.3].map(t=>ctx.suspend(t))
  const wave=ctx.startRendering()
  await stops[0]
  s.tick++;s.p[0].life-=10;s.p[0].hitPart='starboard'
  for(const mix of mixes)mix.step(s,0)
  await ctx.resume();await stops[1]
  s.tick++
  for(const mix of mixes)mix.step(s,0,false,AUDIT_INPUTS.incoming)
  await ctx.resume();await stops[2]
  for(let i=0;i<3;i++)mixes[i].setMix(groups[i],0)
  await ctx.resume();await stops[3]
  s.tick++
  for(const mix of mixes){mix.explosion();mix.step(s,0,false,AUDIT_INPUTS.incoming)}
  await ctx.resume();await stops[4]
  for(let i=0;i<3;i++)mixes[i].setMix(groups[i],100)
  await ctx.resume();await stops[5]
  s.tick++
  for(const mix of mixes){mix.explosion();mix.step(s,0,false,AUDIT_INPUTS.incoming)}
  await ctx.resume()
  const data=await wave
  const ranges=[[.17,.43],[.45,.76],[.86,1.13],[1.6,2.1],[2.31,2.7]]
  for(let j=0;j<3;j++){
    const track=data.getChannelData(j)
    const levels=ranges.map(([start,end])=>peak(track.subarray(start*hz,end*hz)))
    if(!(levels[j]>.015&&levels[3]<.0001&&levels[4]>.015&&levels.slice(0,j).every(x=>x<.0001)))throw Error('分项音量串音 '+groups[j]+' '+levels)
  }
  log('飞行、动作、告警独立调节、归零静音和恢复均通过')
}
// Fire five isolated test contacts into a moving aircraft. Read both channels
// after the actual event filter and compressor. Nothing reaches a sound card.
async function strikeBalance(){
  const hz=48000,ctx=new OfflineAudioContext(2,hz*4,hz)
  const sound=new Sound()
  sound.setMix('flight',0);sound.setMix('alerts',0);sound.setVoice('off')
  sound.connect(offline(ctx),ctx.destination)
  const s=create(false,0,matchSetup()),a=s.p[0]
  const points=[[-5,.16,2],[5,.16,2],[2.6,2.4,5],[.65,0,5],[0,0,-4]] as const
  const zones=['port','starboard','tail','engine','hull']
  const stops=points.map((_,i)=>ctx.suspend(.25+.7*i))
  sound.step(s,0)
  const audio=ctx.startRendering()
  for(const [i,point] of points.entries()){
    await stops[i]
    const {x,y,z}=position(a).add(new Vector3(...point).applyQuaternion(orientation(a)))
    spawnPiece(s,1,-1)
    Object.assign(s.projectiles.at(-1)!,{x,y,z,power:4})
    step(s,[{},{}])
    if(a.hitPart!==zones[i])throw Error('音效复测部位不符 '+a.hitPart)
    sound.step(s,0,true)
    await ctx.resume()
  }
  const wave=await audio
  for(const [i,zone] of zones.entries()){
    const start=Math.round((.25+.7*i)*hz)
    const parts=[0,1].map(c=>wave.getChannelData(c).subarray(start,start+hz*.38))
    const [left,right]=parts.map(p=>Math.sqrt(p.reduce((n,x)=>n+x*x,0)/p.length))
    if(Math.max(left,right)<.004||parts.some(p=>!p.every(Number.isFinite)||peak(p)>.94))throw Error('受击响度异常 '+zone)
    if(i===0&&left<right*1.7||i===1&&right<left*1.7||i===4&&Math.abs(left-right)>.003)throw Error('受击方向错误 '+zone)
    log('受击 '+zone+'　左右能量均方根 '+left.toFixed(4)+' / '+right.toFixed(4))
  }
}
async function finishAudio(){
  for(const kind of ['glide','wing','burn','breakup'] as const){
    const hz=48000,ctx=new OfflineAudioContext(2,3*hz,hz)
    const mix=new Sound()
    mix.connect(offline(ctx),ctx.destination)
    const final=create(false,0,matchSetup())
    final.tick=1620;final.winner=0;final.reason='战机被击毁'
    final.contacts=[{owner:0,id:37,kind:'bolt',part:kind==='wing'?'port':kind==='burn'?'engine':'hull',
      power:kind==='breakup'?44:6,surface:kind==='wing'?'wing':'body',side:-1,x:0,y:0,z:0,fromX:0,fromY:0,fromZ:1}]
    mix.finalImpact(final)
    const hit=ctx.suspend(kind==='breakup'?.035:.056)
    const torn=kind==='wing'||kind==='glide'?ctx.suspend(kind==='wing'?.254:.50):undefined
    const wave=ctx.startRendering()
    await hit;mix.finale(kind,true,-1);await ctx.resume()
    if(torn){await torn;mix.finale('tear',false,-1);await ctx.resume()}
    const audio=await wave
    const samples=[0,1].map(c=>audio.getChannelData(c))
    const highest=Math.max(...samples.map(peak))
    if(!samples.every(s=>s.every(Number.isFinite)&&peak(s.subarray(0,.07*hz))>.012&&
        peak(s.subarray(.59*hz,1.29*hz))>.01&&peak(s.subarray(2.6*hz))<.0001)||highest>.95)
      throw Error('终场冲击、尾音或限幅异常 '+kind+' '+highest)
    log('终场 '+kind+'　接触、爆燃、尾音通过　峰值 '+highest.toFixed(3))
  }
}
async function closingCue(){
  // Isolate the short direction cue between two existing alert pulses.
  // Read only the in-memory stereo bus. No physical audio context.
  const hz=48000,ctx=new OfflineAudioContext(2,hz,hz)
  const mix=new Sound()
  mix.setMix('flight',0);mix.setMix('events',0);mix.setMix('alerts',100);mix.setVoice('off')
  mix.connect(offline(ctx),ctx.destination)
  const clip=comparison('standard','cross').turn
  const advance=(i:number)=>mix.step(clip[i],0,false,cockpitIndicators(clip[i],0))
  advance(40)
  const cue=ctx.suspend(.32),next=ctx.suspend(.52)
  const render=ctx.startRendering()
  await cue;advance(59);await ctx.resume()
  await next;advance(65);await ctx.resume()
  const buffer=await render
  const channels=[0,1].map(i=>buffer.getChannelData(i))
  const [left,right]=channels.map(data=>peak(data.subarray(.32*hz,.48*hz)))
  if(!(left>.002&&left>right&&left<.5)||channels.some(data=>peak(data.subarray(.53*hz))>.0001))
    throw Error('来弹提示方向或重复触发异常 '+left+' / '+right)
  log('斜向来弹的提示方向与单次触发通过')
}
async function check(){
  let spoken=0
  for(const id of packIds){
    log('—— '+voicePacks[id].name+' ——')
    for(const language of voicePacks[id].ids)for(const cue of Object.keys(labels) as AlertCue[]){
      await render(cue,language)
      spoken++
    }
  }
  await render('incoming','off')
  await render('incoming','zh','pause')
  await render('locked','en','watch')
  await render('locked','yuuka-ja','pause')
  await render('incoming','yuuka-zh','watch')
  log('仅提示音、暂停、观战静默均通过')
  await renderEffects()
  await isolation()
  await sliders()
  await strikeBalance()
  await closingCue()
  await finishAudio()
  result.textContent=(spoken+19)+' 项检查通过'
}
void check().catch(error=>{result.textContent='检查失败 '+String(error)})

import {AlertCadence,type AlertCue,type CockpitIndicators,type VoiceLanguage} from './cockpitAlerts.ts'

import type {VoiceClips} from './localCockpitVoices.ts'

type Spoken=Exclude<VoiceLanguage,'off'>
declare const COCKPIT_VOICE:Partial<Record<Spoken,Partial<Record<AlertCue,string>>>>
export type AlertStatus=AlertCue|'idle'|'unavailable'|'fallback'
type Callout={
  cue:AlertCue,preview:boolean,waiting:boolean,failed:boolean,speechAt?:number,
  level:GainNode,nodes:Set<AudioScheduledSourceNode>
}

// Brief warning pulses fade out before the first syllable. The same
// electronic alerts work when spoken prompts are disabled.
type Note=[delay:number,start:number,end:number,length:number]
const chimes:Record<AlertCue,Note[]>={
  'pull-up':[[0,535,860,.078],[.094,740,1180,.088]],
  'over-g':[[0,565,305,.158]],
  locked:[[0,1150,1150,.052],[.114,1150,1150,.052]],
  incoming:[[0,855,815,.058],[.064,1255,1215,.058],[.128,855,815,.058]],
  altitude:[[0,465,375,.104]],
  angle:[[0,448,612,.139]],
  traffic:[[0,760,665,.074],[.09,760,665,.074]],
  engine:[[0,394,205,.17]]
}

// One cancellable signal bus per utterance. No browser speech service or
// network access. Recordings are embedded within the page.
export class CockpitAudio {
  private ctx:BaseAudioContext
  private output:AudioNode
  private notify:(state:AlertStatus)=>void
  private clips=new Map<string,Promise<AudioBuffer|undefined>>()
  private cadence?:AlertCadence
  private current?:Callout
  private local:VoiceClips={}
  constructor(ctx:BaseAudioContext,output:AudioNode,notify:(state:AlertStatus)=>void){
    this.ctx=ctx;this.output=output;this.notify=notify
  }
  get playing(){return !!this.current}
  setLocal(clips:VoiceClips){
    this.stop()
    this.local=clips
    this.clips.clear()
  }
  private async read(language:Spoken,cue:AlertCue){
    try{
      const local=this.local[language]?.[cue]
      if(local){
        try{return await this.ctx.decodeAudioData(local.slice(0))}catch{/* Use the built-in fallback. */}
      }
      if(typeof COCKPIT_VOICE==='undefined')return
      const url=COCKPIT_VOICE[language]?.[cue]
      if(!url)return
      const bytes=Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),c=>c.charCodeAt(0))
      return await this.ctx.decodeAudioData(bytes.buffer)
    }catch{return}
  }
  private clip(language:Spoken,cue:AlertCue){
    const key=language+cue
    if(!this.clips.has(key))this.clips.set(key,this.read(language,cue))
    return this.clips.get(key)!
  }
  async prepare(language:VoiceLanguage){
    // Warm only the selected voice. Decoding is async and never starts a
    // source by itself, even if the player pauses while the scene loads.
    if(language!=='off')await Promise.all((Object.keys(chimes) as AlertCue[]).map(cue=>this.clip(language,cue)))
  }
  private complete(call:Callout){
    if(call.nodes.size||call.waiting)return
    call.level.disconnect()
    if(this.current!==call)return
    this.current=undefined
    if(call.preview)this.notify(call.failed?'fallback':'idle')
  }
  private track(call:Callout,source:AudioScheduledSourceNode){
    call.nodes.add(source)
    source.onended=()=>{
      source.disconnect()
      call.nodes.delete(source)
      this.complete(call)
    }
  }
  private cancel(){
    const call=this.current
    if(!call)return
    this.current=undefined
    const t=this.ctx.currentTime
    call.level.gain.setValueAtTime(1,t)
    call.level.gain.linearRampToValueAtTime(0,t+.012)
    for(const node of call.nodes)node.stop(t+.016)
    call.waiting=false
    this.complete(call)
    if(call.preview)this.notify('idle')
  }
  private play(cue:AlertCue,language:VoiceLanguage,preview:boolean){
    this.cancel()
    const ctx=this.ctx,t=ctx.currentTime
    const call:Callout={cue,preview,waiting:language!=='off',failed:false,level:ctx.createGain(),nodes:new Set()}
    this.current=call
    call.level.connect(this.output)
    if(preview)this.notify(cue)
    const intensity=language==='off'?.048:.031
    for(const [delay,start,end,length] of chimes[cue]){
      const osc=ctx.createOscillator(),amp=ctx.createGain(),at=t+delay
      osc.frequency.setValueAtTime(start,at)
      osc.frequency.exponentialRampToValueAtTime(end,at+length)
      amp.gain.setValueAtTime(0,at)
      amp.gain.linearRampToValueAtTime(intensity,at+.013)
      amp.gain.linearRampToValueAtTime(intensity*.72,at+length*.62)
      amp.gain.linearRampToValueAtTime(0,at+length)
      osc.connect(amp).connect(call.level)
      this.track(call,osc)
      osc.start(at);osc.stop(at+length+.004)
    }
    if(language==='off')return
    void this.clip(language,cue).then(buffer=>{
      // Closing settings, another warning, or a seek can win the decode race.
      if(this.current!==call)return
      call.waiting=false
      if(!buffer||ctx.currentTime-t>(preview?1.5:.52)){
        call.failed=true;this.complete(call);return
      }
      const line=ctx.createBufferSource()
      line.buffer=buffer;line.connect(call.level)
      this.track(call,line)
      call.speechAt=Math.max(t+.19,ctx.currentTime)
      line.start(call.speechAt)
    })
  }
  preview(cue:AlertCue,language:VoiceLanguage){
    this.cadence=undefined
    this.play(cue,language,true)
  }
  flight(indicators:CockpitIndicators|undefined,language:VoiceLanguage){
    if(!indicators){this.stop();return false}
    const call=this.current
    // Dropping a condition during the electronic preamble must also cancel
    // a decoded clip that is already scheduled but has not started yet.
    if(call&&(call.preview||!indicators[call.cue]&&
      (call.waiting||this.ctx.currentTime<(call.speechAt??0))))this.cancel()
    this.cadence??=new AlertCadence()
    const event=this.cadence.next(indicators,this.ctx.currentTime,this.current?.cue)
    if(event)this.play(event.cue,event.pulse?'off':language,false)
    return this.playing
  }
  stop(){this.cadence=undefined;this.cancel()}
}

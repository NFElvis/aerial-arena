import {LocalPlayback} from './localPlayback.ts'
import type {LocalSong} from './localMusic.ts'
import {isLocal,secondsPerBar,tracks,type Selection,type Track} from './score.ts'

declare const SCORE_WORKER:string
export type MusicStatus='idle'|'loading'|'preview'|'unavailable'
type Recordings={left:Float32Array<ArrayBuffer>,right:Float32Array<ArrayBuffer>,rate:number}
type Playback={source:AudioBufferSourceNode,gain:GainNode,origin:number,preview:boolean}

// Single-track transport: one in-flight render, one decoded loop, short
// gain ramps on switches. A late render never resurrects a stopped preview.
export class Music {
  private ctx:AudioContext
  private fader:GainNode
  private track:Selection='off'
  private local?:LocalSong
  private player?:LocalPlayback
  private level=0
  private ducked=false
  private job?:{worker:Worker,url:string,timer:number}
  private buffer?:AudioBuffer
  private live?:Playback
  private requested:'idle'|'flight'|'preview'='idle'
  private offset=0
  private failed=false
  private notify:(status:MusicStatus)=>void
  constructor(ctx:AudioContext,destination:AudioNode,notify:(status:MusicStatus)=>void){
    this.ctx=ctx;this.notify=notify
    this.fader=ctx.createGain();this.fader.gain.value=0
    this.fader.connect(destination)
  }
  get playing(){return this.requested!=='idle'}
  configure(track:Selection,volume:number,local?:LocalSong){
    if(track!==this.track||this.local!==local){
      this.stop();this.player?.dispose();this.player=undefined;this.local=local
      this.cancelRender();this.buffer=undefined;this.failed=false
      this.track=track;this.offset=0
    }
    this.level=volume/100
    if(!this.level)this.stop()
    this.applyLevel()
  }
  private applyLevel(){
    const preview=this.requested==='preview'
    const target=this.level*(preview?1:this.ducked?.36:.77)
    this.fader.gain.setTargetAtTime(target,this.ctx.currentTime,this.ducked?.028:.123)
  }
  flight(ducked:boolean){
    if(this.track==='off'||!this.level||this.failed)return
    if(this.requested!=='flight')this.play(false)
    if(ducked!==this.ducked){this.ducked=ducked;this.applyLevel()}
  }
  preview(){
    this.stop();this.failed=false
    this.play(true)
  }
  private play(preview:boolean){
    if(this.track==='off'||!this.level||this.failed)return
    if(isLocal(this.track)&&this.local?.id!==this.track)return
    this.requested=preview?'preview':'flight'
    this.applyLevel()
    if(isLocal(this.track)){
      if(preview)this.notify('loading')
      const fail=()=>{
        this.player?.dispose();this.player=undefined
        this.requested='idle';this.failed=true;this.notify('unavailable')
      }
      try{
        this.player??=new LocalPlayback(this.ctx,this.fader,this.local!)
        this.player.play(this.offset,preview,()=>{if(preview)this.notify('preview')},()=>this.stop(),fail)
      }catch{fail()}
      return
    }
    if(this.buffer){this.start(this.track);return}
    this.render(this.track)
  }
  private cancelRender(){
    if(!this.job)return
    const {worker,url,timer}=this.job
    worker.terminate();URL.revokeObjectURL(url);window.clearTimeout(timer);this.job=undefined
  }
  private render(id:Track){
    if(this.requested==='preview')this.notify('loading')
    if(this.job)return
    let url=''
    const fail=()=>{
      this.cancelRender()
      if(this.requested!=='idle'){this.requested='idle';this.failed=true;this.notify('unavailable')}
    }
    try{
      url=URL.createObjectURL(new Blob([SCORE_WORKER],{type:'text/javascript'}))
      const worker=new Worker(url)
      this.job={worker,url,timer:window.setTimeout(fail,30000)}
      worker.onmessage=({data}:MessageEvent<Recordings>)=>{
        if(this.job?.worker!==worker)return
        this.cancelRender()
        try{
          const buffer=this.ctx.createBuffer(2,data.left.length,data.rate)
          buffer.copyToChannel(data.left,0);buffer.copyToChannel(data.right,1)
          this.buffer=buffer;this.start(id)
        }catch{fail()}
      }
      worker.onerror=event=>{
        event.preventDefault()
        if(this.job?.worker===worker)fail()
      }
      worker.onmessageerror=()=>{if(this.job?.worker===worker)fail()}
      worker.postMessage(id)
    }catch{
      if(url&&!this.job)URL.revokeObjectURL(url)
      fail()
    }
  }
  private start(id:Track){
    if(this.requested==='idle'||id!==this.track||!this.buffer||this.live)return
    const preview=this.requested==='preview',ctx=this.ctx,t=ctx.currentTime
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    const offset=preview?tracks[id].cue*secondsPerBar(id):this.offset
    source.buffer=this.buffer;source.loop=true
    source.connect(gain).connect(this.fader)
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+(preview?.13:.49))
    this.live={source,gain,origin:t-offset,preview}
    source.onended=()=>{
      source.disconnect();gain.disconnect()
      if(this.live?.source===source){
        this.live=undefined;this.requested='idle';this.notify('idle')
      }
    }
    source.start(t,offset)
    if(preview){
      gain.gain.setValueAtTime(1,t+15.25);gain.gain.linearRampToValueAtTime(0,t+16)
      source.stop(t+16.02);this.notify('preview')
    }
  }
  stop(){
    if(this.requested==='idle')return
    if(this.player){
      const offset=this.player.stop()
      if(this.requested==='flight'&&Number.isFinite(offset))this.offset=offset
    }
    this.requested='idle';this.ducked=false
    // Pausing or scrubbing keeps the single in-flight render for reuse.
    // Switching to another track, including Off, cancels it instead.
    if(this.live){
      const {source,gain,origin,preview}=this.live
      const now=this.ctx.currentTime
      if(!preview)this.offset=Math.max(0,now-origin)%source.buffer!.duration
      const value=gain.gain.value
      gain.gain.cancelScheduledValues(now);gain.gain.setValueAtTime(value,now)
      gain.gain.linearRampToValueAtTime(0,now+.051);source.stop(now+.06)
      this.live=undefined
    }
    this.notify('idle')
  }
}

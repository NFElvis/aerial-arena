import type {LocalSong} from './localMusic.ts'

// Stream a local Blob instead of decoding a several-minute file to a large
// Float32 buffer. Keep the same element across seeks, behind the music bus.
export class LocalPlayback{
  private media=new Audio()
  private source:MediaElementAudioSourceNode
  private gate:GainNode
  private url:string
  private generation=0
  private timer=0
  private cue:number
  constructor(ctx:AudioContext,destination:AudioNode,song:LocalSong){
    this.source=ctx.createMediaElementSource(this.media)
    this.gate=ctx.createGain();this.gate.gain.value=0
    this.source.connect(this.gate).connect(destination)
    this.media.loop=true;this.media.preload='auto'
    this.cue=Math.max(0,Math.min(45,song.duration*.22,song.duration-16.5))
    this.url=URL.createObjectURL(song.file);this.media.src=this.url
  }
  play(offset:number,preview:boolean,started:()=>void,ended:()=>void,failed:()=>void){
    const current=++this.generation
    window.clearTimeout(this.timer)
    const fail=()=>{if(current===this.generation)failed()}
    this.timer=window.setTimeout(fail,12000)
    this.media.onerror=fail
    const amp=this.gate.gain,ctx=this.gate.context
    amp.cancelScheduledValues(ctx.currentTime);amp.setValueAtTime(0,ctx.currentTime)
    this.media.currentTime=preview?this.cue:offset
    this.media.play().then(()=>{
      if(current!==this.generation)return
      window.clearTimeout(this.timer)
      const t=ctx.currentTime
      amp.setValueAtTime(0,t);amp.linearRampToValueAtTime(1,t+(preview?.13:.49))
      if(preview){
        amp.setValueAtTime(1,t+15.25);amp.linearRampToValueAtTime(0,t+16)
        this.timer=window.setTimeout(()=>{if(current===this.generation)ended()},16020)
      }
      started()
    }).catch(fail)
  }
  stop(){
    ++this.generation
    this.media.onerror=null;window.clearTimeout(this.timer)
    const amp=this.gate.gain,t=this.gate.context.currentTime,v=amp.value
    amp.cancelScheduledValues(t);amp.setValueAtTime(v,t);amp.linearRampToValueAtTime(0,t+.05)
    this.timer=window.setTimeout(()=>this.media.pause(),60)
    return this.media.currentTime
  }
  dispose(){
    ++this.generation
    window.clearTimeout(this.timer)
    this.media.onerror=null;this.media.pause()
    this.media.removeAttribute('src');this.media.load()
    this.source.disconnect();this.gate.disconnect();URL.revokeObjectURL(this.url)
  }
}

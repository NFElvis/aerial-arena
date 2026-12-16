import type {LocalSong} from './localMusic.ts'
import {featuredURL,type Featured} from './featuredMusic.ts'
type Playable=Pick<LocalSong,'file'|'duration'>|Featured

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
  private trim:number
  constructor(ctx:AudioContext,destination:AudioNode,song:Playable){
    this.source=ctx.createMediaElementSource(this.media)
    this.gate=ctx.createGain();this.gate.gain.value=0
    this.source.connect(this.gate).connect(destination)
    this.media.loop=true;this.media.preload='auto'
    this.cue=Math.max(0,Math.min(45,song.duration*.22,song.duration-16.5))
    this.trim='trim' in song&&song.trim&&song.trim>0&&song.trim<=1?song.trim:1
    this.url='key' in song?featuredURL(song.key,song.format,song.group!=='personal'):URL.createObjectURL(song.file)
    this.media.src=this.url
  }
  sequence(advance?:()=>void){
    const current=this.generation
    const next=()=>{if(current===this.generation&&this.media.onended===next)advance?.()}
    this.media.loop=!advance
    this.media.onended=advance?next:null
  }
  play(offset:number,preview:boolean,ended:()=>void,failed:(error?:unknown)=>void,advance?:()=>void){
    const current=++this.generation
    window.clearTimeout(this.timer)
    const fail=(error?:unknown)=>{
      if(current!==this.generation)return
      window.clearTimeout(this.timer)
      failed(error)
    }
    this.timer=window.setTimeout(fail,12000)
    this.media.onerror=fail
    this.sequence(advance)
    const amp=this.gate.gain,ctx=this.gate.context
    amp.cancelScheduledValues(ctx.currentTime);amp.setValueAtTime(0,ctx.currentTime)
    this.media.currentTime=preview?this.cue:offset
    this.media.play().then(()=>{
      if(current!==this.generation)return
      window.clearTimeout(this.timer)
      const t=ctx.currentTime
      amp.setValueAtTime(0,t);amp.linearRampToValueAtTime(this.trim,t+(preview?.13:.49))
      if(preview){
        amp.setValueAtTime(this.trim,t+15.25);amp.linearRampToValueAtTime(0,t+16)
        this.timer=window.setTimeout(()=>{if(current===this.generation)ended()},16020)
      }
    }).catch(fail)
  }
  stop(){
    ++this.generation
    this.media.onerror=this.media.onended=null;window.clearTimeout(this.timer)
    const amp=this.gate.gain,t=this.gate.context.currentTime,v=amp.value
    amp.cancelScheduledValues(t);amp.setValueAtTime(v,t);amp.linearRampToValueAtTime(0,t+.05)
    this.timer=window.setTimeout(()=>this.media.pause(),60)
    return this.media.currentTime
  }
  dispose(){
    ++this.generation
    window.clearTimeout(this.timer)
    this.media.onerror=this.media.onended=null;this.media.pause()
    this.media.removeAttribute('src');this.media.load()
    this.source.disconnect();this.gate.disconnect()
    if(this.url.startsWith('blob:'))URL.revokeObjectURL(this.url)
  }
}

type PlaybackState='idle'|'preview'|'flight'|'waiting'|'error'
// One player, one selected browser-local file. The preview has its own
// starting point and must never overwrite the position saved on pause.
export class LibraryPlayer{
  private ctx?:AudioContext
  private gain?:GainNode
  private stream?:LocalPlayback
  private selected?:Playable
  private offset=0
  private volume=0
  private enabled=false
  private advance?:()=>void
  private state:PlaybackState='idle'
  changed:(status:PlaybackState)=>void=()=>{}
  get playing(){return this.state==='preview'||this.state==='flight'}
  get previewing(){return this.state==='preview'}
  get waiting(){return this.state==='waiting'}
  connect(ctx:AudioContext,out:AudioNode){
    this.ctx=ctx
    this.gain=ctx.createGain()
    this.gain.gain.value=this.volume
    this.gain.connect(out)
    ctx.addEventListener?.('statechange',()=>{
      if(ctx===this.ctx&&ctx.state==='running')this.retry()
    })
  }
  private set(status:PlaybackState){
    this.state=status
    this.changed(status)
  }
  // Settlement screens have no flight ticks to start the next track.
  private readonly next=()=>{this.advance?.();this.flight()}
  configure(song:Playable|undefined,enabled:boolean,percent:number,advance?:()=>void){
    if(song!==this.selected){
      this.stop()
      this.stream?.dispose()
      this.stream=undefined
      this.selected=song
      this.offset=0
    }
    if(advance!==this.advance){
      this.advance=advance
      if(this.state==='flight')this.stream?.sequence(advance?this.next:undefined)
    }
    this.enabled=enabled
    this.volume=Number.isFinite(percent)?Math.min(100,Math.max(0,percent))/100:0
    if(!this.volume||!enabled&&(this.state==='flight'||this.waiting))this.stop()
    if(this.gain&&this.ctx)this.gain.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.035)
  }
  private start(preview:boolean){
    if(!this.selected||!this.volume)return
    if(!this.ctx||!this.gain){this.set('error');return}
    // A suspended context must not consume the first bars in silence.
    if(!preview&&this.ctx.state==='suspended'){
      this.set('waiting')
      return
    }
    const fail=(error?:unknown)=>{
      if(!preview&&error instanceof DOMException&&error.name==='NotAllowedError'){
        this.stream?.stop()
        this.set('waiting')
        return
      }
      this.stream?.dispose()
      this.stream=undefined
      this.set('error')
    }
    try{
      this.stream??=new LocalPlayback(this.ctx,this.gain,this.selected)
      this.set(preview?'preview':'flight')
      this.stream.play(this.offset,preview,()=>this.stop(),fail,!preview&&this.advance?this.next:undefined)
    }catch{fail()}
  }
  preview(){
    this.stop()
    this.start(true)
  }
  flight(){
    if(!this.enabled||!this.selected||!this.volume||this.state==='error')return
    if(this.previewing)this.stop()
    if(this.state==='idle')this.start(false)
  }
  retry(){
    if(this.waiting&&this.enabled&&this.ctx?.state!=='suspended')this.start(false)
  }
  stop(){
    if(this.playing){
      const position=this.stream?.stop()??0
      if(this.state==='flight')this.offset=position
    }
    if(this.state!=='idle')this.set('idle')
  }
}

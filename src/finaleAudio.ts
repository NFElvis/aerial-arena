import {Vector3} from 'three'
import {breaks,type Fate,type FlightPath} from './aftermath.ts'
import {contactWave,exteriorLoop,finaleRate,ease} from './finaleAudioDsp.ts'
export {contactWave,exteriorLoop,finaleRate} from './finaleAudioDsp.ts'
import {ahead,clamp,HZ,type Match,type Plane,type Slot} from './core.ts'
import type {Ending} from './duelEnd.ts'
import {fleet} from './fleet.ts'

type XYZ={x:number,y:number,z:number}
export type FinaleAudioFrame={
  image:Match,elapsed:number,renderTick:number,effect:number,
  eye:XYZ,right:XYZ,cut:string|number,plan:Ending
}
type Emitter={distance:number,pan:number,near:number,dark:number}
type Voice={gain:number,pan:number,cutoff:number,rate:number}
type Impact=Voice&{kind:Exclude<Fate,'pass'>,delay:number}
type JetVoice=Voice&{perspective:number,dark:number,power:number,doppler:number,character:number,motion:number}
type Scene={jets:readonly [JetVoice,JetVoice],air:Voice,impact?:Impact}
function at(track:FlightPath|undefined,t:number,fallback:Plane){
  // Same 90 Hz presentation path used by the visible aircraft. No changes
  // to aircraft motion, and a broken jet has no moving engine emitter.
  if(!track||t<=0||breaks(track.kind))return {point:fallback,nose:ahead(fallback)}
  const n=clamp(t*90,0,track.samples.length-1),i=Math.floor(n),s=track.samples
  const a=s[i].p,b=s[Math.min(i+1,s.length-1)].p,u=n-i
  const q=s[i].q.clone().slerp(s[Math.min(i+1,s.length-1)].q,u)
  return {point:{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u},
    nose:new Vector3(0,0,-1).applyQuaternion(q)}
}
function emitter(p:XYZ,eye:XYZ,right:XYZ):Emitter{
  const dx=p.x-eye.x,dy=p.y-eye.y,dz=p.z-eye.z
  const distance=Math.hypot(dx,dy,dz)
  const pan=clamp(.92*(right.x*dx+right.y*dy+right.z*dz)/Math.max(14,distance),-.9,.9)
  // Soft inverse distance at microphone distances; roll off treble before
  // loudness so a distant aircraft is a rounded rumble rather than hiss.
  return {distance,pan,near:1/(1+(distance/84)**1.36),dark:1/(1+(distance/142)**1.26)}
}
type Continuity={elapsed:number,tick:number,effect:number,cut:FinaleAudioFrame['cut'],plan:Ending,distances:readonly [number,number]}
export class FinaleMix{
  private prev?:Continuity
  reset(){this.prev=undefined}
  step(frame:FinaleAudioFrame):Scene|undefined{
    if(frame.plan.timed||!frame.plan.paths){this.reset();return}
    const {image,elapsed,renderTick,effect,eye,right,cut,plan}=frame,paths=frame.plan.paths
    const prev=this.prev
    const dt=elapsed-(prev?.elapsed??elapsed)
    const continuous=!!prev&&prev.plan===plan&&dt>0&&dt<=.4
    // Edits and pauses are not velocities. Reverse/scrub invalidate the
    // clock; a single dropped paint does not join distant snapshots.
    const together=continuous&&prev.cut===cut&&dt<=.14
    const ratio=continuous?clamp((renderTick-prev.tick)/(HZ*dt)+(effect-prev.effect)/dt,0,1.5):.7
    const end=ease((plan.duration-elapsed)/.35)
    const jets=([0,1] as const).map(id=>{
      const a=image.p[id],path=paths[id],{point,nose}=at(path,effect,a),em=emitter(point,eye,right)
      const perspective=clamp((nose.x*(eye.x-point.x)+nose.y*(eye.y-point.y)+nose.z*(eye.z-point.z))/Math.max(1,em.distance))
      const direction=together?clamp((prev.distances[id]-em.distance)/dt/295,-.47,.47):0
      const power=clamp(.44+.43*a.throttle+.13*a.surge,0,1)
      // Keep pitch legible at extreme slow motion, but change texture from
      // a live motor to a lower, more closed exterior perspective.
      const speed=clamp((a.speed-115)/225,0,1)
      const stopped=ease((effect-path.limit)/.2)
      let running=1
      if(elapsed>=plan.pre&&path.kind!=='pass'){
        const onset=elapsed-plan.burst
        running=breaks(path.kind)?1-ease((onset+.02)/.12):
          (path.kind==='burn'?.22:.41)+.59*Math.exp(-4*Math.max(0,onset))
      }
      const gain=em.near*(.15+.26*power+.04*speed)*running*(1-stopped)*end
      return {em,voice:{gain,perspective,doppler:direction,dark:em.dark,power,character:fleet[a.jet].voice,motion:ease(ratio),pan:em.pan,cutoff:430+(260+1850*em.dark)*(.64+.36*ease(ratio)),rate:
        clamp((.79+.32*power+.07*speed)*fleet[a.jet].voice*(.8+.2*ease(ratio))*(1+direction*.51),.54,1.64)}}
    })
    this.prev={elapsed,tick:renderTick,effect,cut,plan,distances:[jets[0].em.distance,jets[1].em.distance]}
    const wind=clamp(ratio,0,1)
    const air={gain:(.095+.06*ease(wind))*end,pan:0,cutoff:470+wind*530,rate:.78+.23*wind}
    // Arrival comes from the visible contact's origin, not an arbitrary pan
    // preset. A paused/dragged/restarted clip never fires an old cue.
    let impact:Impact|undefined
    const kind=paths[plan.subject].kind
    if(continuous&&prev.elapsed<plan.burst&&elapsed>=plan.burst&&kind!=='pass'){
      const origin=paths[plan.subject].origin
      const em=emitter({x:origin.x+plan.at[0],y:origin.y+plan.at[1],z:origin.z+plan.at[2]},eye,right)
      const hard=breaks(kind)
      impact={kind,pan:em.pan,delay:Math.max(0,Math.min(.19,em.distance/343)-(elapsed-plan.burst)),
        gain:(hard?.57:kind==='wing'?.39:.28)*(.12+.88*em.near),cutoff:570+3290*em.dark,
        rate:.91+.12*em.dark}
    }
    return {jets:[jets[0].voice,jets[1].voice],air,impact}
  }
}


// These are the same two original credit-listed beds as ordinary flight.
// The balance never adds volume: at most one original voice's gain per
// aircraft, split between the relative intake / exhaust perspectives.
export function directionalVoices(a:JetVoice){
  const exhaust=.10+.82*ease((1-a.perspective)/2)
  // Retain each airframe's character subtly. Slow motion mostly closes
  // the spectrum, not the tape speed of recognisable mechanical tones.
  const rate=clamp((.85+.14*a.power+.09*a.doppler)*(.75+.25*a.character),.78,1.12)
  const colour=(.84+.16*a.motion)*(.8+.2*a.character)
  return [
    {gain:a.gain*(1-exhaust),pan:a.pan,cutoff:470+2790*a.dark*colour*(.62+.38*Math.max(0,a.perspective)),rate},
    {gain:a.gain*exhaust,pan:a.pan,cutoff:390+1150*a.dark*colour,rate:clamp(rate*.93,.74,1.07)}
  ] as const
}
type Layer={source:AudioBufferSourceNode,eq:BiquadFilterNode,vol:GainNode,pan:StereoPannerNode}
export class FinaleAudio{
  private readonly mix=new FinaleMix()
  private readonly impulses=new Map<Impact['kind'],AudioBuffer>()
  private motor?:AudioBuffer
  private wind?:AudioBuffer
  private recordings?:readonly [AudioBuffer,AudioBuffer]
  private bed?:{intake:readonly [Layer,Layer],tail?:readonly [Layer,Layer],air:Layer}
  private past?:{elapsed:number,plan:Ending}
  private activeCues=new Map<AudioBufferSourceNode,{start:number,gain:AudioParam}>()
  private readonly ctx:BaseAudioContext
  private readonly flight:AudioNode
  private readonly events:AudioNode
  constructor(ctx:BaseAudioContext,flight:AudioNode,events:AudioNode){
    this.ctx=ctx;this.flight=flight;this.events=events
  }
  get active(){return !!this.bed}
  useRecordings(intake:AudioBuffer,exhaust:AudioBuffer){
    this.recordings=[intake,exhaust]
    // Drop our fallback buffer reference; if an old active clip uses it,
    // the source keeps it only until a natural stop, with no abrupt swap.
    this.motor=undefined
  }
  private clip(...samples:Float32Array<ArrayBuffer>[]){
    const b=this.ctx.createBuffer(samples.length,samples[0].length,finaleRate)
    samples.forEach((s,i)=>b.copyToChannel(s,i))
    return b
  }
  warm(samples:readonly [Float32Array<ArrayBuffer>,Float32Array<ArrayBuffer>,Float32Array<ArrayBuffer>]){
    if(!this.recordings)this.motor??=this.clip(samples[0])
    this.wind??=this.clip(samples[1],samples[2])
  }
  private layer(buffer:AudioBuffer,output:AudioNode){
    const c=this.ctx,source=c.createBufferSource(),eq=c.createBiquadFilter(),vol=c.createGain(),pan=c.createStereoPanner()
    source.buffer=buffer;eq.type='lowpass';eq.Q.value=.33;vol.gain.value=0
    source.connect(eq).connect(pan).connect(vol).connect(output)
    source.onended=()=>{
      this.activeCues.delete(source)
      source.disconnect();eq.disconnect();vol.disconnect();pan.disconnect()
    }
    return {source,eq,vol,pan}
  }
  frame(frame:FinaleAudioFrame){
    if(this.past&&(frame.plan!==this.past.plan||frame.elapsed<this.past.elapsed))this.stop()
    this.past={elapsed:frame.elapsed,plan:frame.plan}
    const scene=this.mix.step(frame)
    if(!scene){this.stop();return}
    const t=this.ctx.currentTime
    if(!this.bed){
      this.wind??=this.clip(exteriorLoop(true),exteriorLoop(true,1))
      const recording=this.recordings
      const motor=recording?.[0]??(this.motor??=this.clip(exteriorLoop(false)))
      const loop=(buffer:AudioBuffer,offset:number)=>{
        const l=this.layer(buffer,this.flight)
        l.source.loop=true;l.source.start(t,offset%buffer.duration)
        return l
      }
      this.bed={intake:[loop(motor,0),loop(motor,.79)],
        tail:recording?[loop(recording[1],.41),loop(recording[1],1.12)]:undefined,air:loop(this.wind,1.58)}
    }
    const bed=this.bed
    const update=(layer:Layer,v:Voice)=>{
      layer.vol.gain.setTargetAtTime(v.gain,t,.068)
      layer.eq.frequency.setTargetAtTime(v.cutoff,t,.09)
      layer.source.playbackRate.setTargetAtTime(v.rate,t,.10)
      layer.pan.pan.setTargetAtTime(v.pan,t,.065)
    }
    for(const id of [0,1] as const)if(bed.tail){
      const [intake,tail]=directionalVoices(scene.jets[id])
      update(bed.intake[id],intake);update(bed.tail[id],tail)
    }else update(bed.intake[id],scene.jets[id])
    update(bed.air,scene.air)
    const hit=scene.impact
    if(hit){
      let sample=this.impulses.get(hit.kind)
      if(!sample){sample=this.clip(contactWave(hit.kind));this.impulses.set(hit.kind,sample)}
      const layer=this.layer(sample,this.events)
      const start=t+hit.delay
      this.activeCues.set(layer.source,{start,gain:layer.vol.gain})
      layer.eq.frequency.value=hit.cutoff;layer.pan.pan.value=hit.pan
      layer.source.playbackRate.value=hit.rate;layer.vol.gain.value=hit.gain
      layer.source.start(start)
    }
  }
  stop(){
    this.mix.reset()
    this.past=undefined
    const t=this.ctx.currentTime
    for(const [source,cue] of this.activeCues){
      // Cancel unplayed delayed arrivals completely, but ease to silence
      // when a pressure wave is already ringing to avoid a digital click.
      if(cue.start>t)source.stop(t)
      else{
        cue.gain.setTargetAtTime(0,t,.004)
        source.stop(t+.036)
      }
    }
    this.activeCues.clear()
    if(!this.bed)return
    for(const {source,vol} of [...this.bed.intake,...(this.bed.tail??[]),this.bed.air]){
      vol.gain.setTargetAtTime(0,t,.009)
      source.stop(t+.065)
    }
    this.bed=undefined
  }
}

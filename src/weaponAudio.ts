// Original, non-musical game foley. Render once in the effect worker.
// These are microphone/texture parameters only, unrelated to projectile motion.
import {effectRate as hz,joinLoop,noiseStream,resonator} from './audioDsp.ts'
import type {Gun} from './catalog.ts'

function pole(f:number){
  const k=1-Math.exp(-Math.PI*2*f/hz)
  let v=0
  return (x:number)=>v+=k*(x-v)
}
const gate=(t:number,rise:number,fall:number)=>t>0?(1-Math.exp(-t/rise))*Math.exp(-t/fall):0
// A sharp positive onset and the softer rarefaction that follows. A different
// shape from the ringing metal, so the first hit reads on a small speaker.
const slap=(x:number)=>x<0?0:(1-x)*Math.exp(-x)
const fade=(t:number,duration:number)=>Math.min(1,t/.00065,(duration-t)/.018)
type Voice={chest:number,metal:number,length:number,peak:number}
const voices:Record<Gun,Voice>={
  classic:{chest:114,metal:736,length:.218,peak:.294},
  stream:{chest:131,metal:877,length:.132,peak:.219},
  burst:{chest:136,metal:932,length:.173,peak:.249},
  heavy:{chest:77,metal:321,length:.346,peak:.306},
  laser:{chest:207,metal:1233,length:.161,peak:.228},
  pod:{chest:97,metal:548,length:.199,peak:.263}
}
export function impactSample(kind:Gun,take:number){
  const {chest,metal,length,peak}=voices[kind]
  const rand=noiseStream(650237+take*4177+metal*53)
  const samples=new Float32Array(Math.round(length*hz))
  const scale=1+rand()*.045,level=peak*(.977+rand()*.018)
  const frame=resonator(chest*scale,.62),caseNoise=resonator(metal,.69)
  const bark=resonator(chest*2.39*scale,.84),catchNoise=resonator(metal*1.48,.44)
  const damp=pole(3750),dc=pole(32),shroud=pole(2040),air=pole(570),wall=pole(1180)
  const heavy=kind==='heavy',fast=kind==='stream',pod=kind==='pod'
  const back=(heavy?.079:pod?.032:.024)+.003*rand()
  const x1=Math.round((.013+.002*rand())*hz),x2=Math.round((.039+.006*rand())*hz)
  const at=(heavy?190:fast?410:pod?245:295)*scale
  // The charge discharge is a noisy arc with a tearing edge. It has no note,
  // melodic pitch sweep or infinite sustain.
  let grit=0,ion=0,trace=0
  for(let i=0;i<samples.length;i++){
    const t=i/hz,n=rand(),x=shroud(n),low=frame(n),mid=bark(n)
    const high=caseNoise(n),shell=catchNoise(rand()),edge=damp(n)-x
    const flash=gate(t,.00067,fast?.007:heavy?.021:.013)
    const knock=gate(t-back,.0008,heavy?.039:.012)
    const pressure=slap(t*at)-.57*slap((t-.0037)*at*1.64)
    const echo=(i>=x1?samples[i-x1]:0)-.63*(i>=x2?samples[i-x2]:0)
    const tail=wall(echo)/level
    let sample:number
    if(kind==='laser'){
      grit+=.021*(rand()-grit)
      const arc=.076+.388*Math.exp(-t*66)*scale
      trace+=arc*ion
      ion+=arc*(n-trace-.21*ion)
      const crackle=(.36+Math.min(1,Math.abs(grit)*9))*(edge+.63*high)
      sample=(crackle+.43*pressure)*gate(t,.00048,.012)
        +(mid*.84+low*.71)*gate(t,.003,.032)+1.23*ion*gate(t,.0011,.027)+.14*tail
    }else{
      const report=(.89*high+.64*edge+.47*x)*flash
      const thump=pressure*(heavy?1.39:.95)+low*(heavy?4.65:3.05)*gate(t,.0017,length*.23)
      const concussion=mid*(pod?2.1:1.72)*gate(t,.001,length*.139)
      const moving=(shell*.78+high*.49+slap((t-back)*530)*.83)*knock
      const wash=(air(rand())+low)*gate(t,.012,length*.31)
      sample=thump+concussion+report*(fast?1.12:.82)+moving*(heavy?1.34:.81)
        +wash*(heavy?1.16:fast?.29:.71)+tail*(fast?.12:.205)
    }
    const bounded=Math.tanh(sample*1.41)
    samples[i]=level*fade(t,(samples.length-1)/hz)*(bounded-dc(bounded))*.86
  }
  return samples
}

// Laser cooling and power electronics heard through the mounting. No
// gunshot cycle or pitch sweep. Crossfade two sections of the same bed.
export function beamBed(){
  const n=Math.round(hz*1.48),overlap=Math.round(hz*.088)
  const out=new Float32Array(n),noise=noiseStream(912704)
  const enclosure=resonator(362,.29),pump=resonator(754,.14),air=resonator(2110,.67)
  const fan=pole(1560),dc=pole(76)
  let pressure=0
  for(let i=-overlap;i<n;i++){
    const x=noise()
    pressure+=.0016*(noise()-pressure)
    const y=.82*enclosure(x)+.39*pump(x)+(.49+.93*pressure)*air(noise())+.46*fan(x)
    const v=.173*Math.tanh(1.73*(y-dc(y)))
    if(i<0)out[n+i]=v
    else if(i<n-overlap)out[i]=v
    else{
      const t=(i+overlap-n)*Math.PI/(2*overlap)
      out[i]=out[i]*Math.sin(t)+v*Math.cos(t)
    }
  }
  joinLoop(out,hz)
  // Zero crossing at the buffer boundary keeps single-play previews quiet.
  const correction=out[0]
  for(let i=0;i<32;i++){
    const shift=correction*.5*(1+Math.cos(Math.PI*i/32))
    out[i]-=shift;out[n-1-i]-=shift
  }
  return out
}

// The sustained growl is one phase-continuous, noise-excited voice.
// Pressure impulses, drive chatter and the open air reach the listener
// separately. A short overlap hides the loop join even at changing speeds.
export function rotaryBed(){
  const rand=noiseStream(923703)
  const size=Math.round(1.38*hz),overlap=Math.round(.092*hz)
  const data=new Float32Array(size)
  const body=resonator(106,.83),metal=resonator(417,.67),saw=resonator(1009,.81)
  const fan=pole(2340),dc=pole(37),bass=pole(196),delay=pole(1150)
  const wall=new Float32Array(Math.round(.0261*hz))
  let head=0,cycle=0,drift=0,rate=1,kick=1,rumble=0
  for(let i=-overlap;i<size;i++){
    const noise=rand()
    drift+=.0021*(noise-drift)
    cycle+=rate*(1+drift*.67)/hz
    if(cycle>=1||i===-overlap){
      cycle%=1
      rate=68+1.64*rand()
      kick=1.06+.19*rand()
    }
    const transient=slap(cycle*10)-.67*slap((cycle-.19)*16)
    const surge=Math.exp(-cycle*4.6)
    const air=fan(noise),motor=metal(noise),tear=saw(rand())
    rumble+=.013*(Math.abs(air)-rumble)
    const chest=body(noise)+bass(rand())*.72
    const drive=transient*kick*1.35+chest*1.55+motor*(.19+surge*.92)
    const wash=tear*(.07+surge*.4)+air*(.051+rumble*.48)
    const reflected=delay(wall[head])
    const x=Math.tanh((drive+wash+.32*reflected)*1.78)
    wall[head]=x
    head=(head+1)%wall.length
    const y=(x-dc(x))*.331
    if(i<0)data[size+i]=y
    else if(i<size-overlap)data[i]=y
    else{
      const blend=(i+overlap-size)*Math.PI/(2*overlap)
      data[i]=data[i]*Math.sin(blend)+y*Math.cos(blend)
    }
  }
  joinLoop(data,hz)
  return data
}

export const accents=['brake','bloom','release','eject'] as const
export type Accent=typeof accents[number]
export function accentSample(kind:Accent,take:number){
  const rand=noiseStream(83617+577*take+accents.indexOf(kind)*1091)
  const brake=kind==='brake',heavy=kind==='bloom',eject=kind==='eject'
  const duration=brake?.36:heavy?.67:eject?.16:.81
  const out=new Float32Array(Math.round(hz*duration))
  const frame=resonator(heavy?69:brake?157:eject?184:92,.73)
  const rasp=resonator(brake?658:eject?896:291,.66)
  const sheet=resonator(eject?1367:brake?379:174,.69)
  const top=pole(2480),foam=pole(670),low=pole(145),dc=pole(33)
  let phase=0,flex=0
  for(let i=0;i<out.length;i++){
    const t=i/hz,u=t/duration,r=rand(),air=top(r),gust=foam(r)-low(r)
    const core=frame(r),body=sheet(r),detail=rasp(rand())
    flex+=.007*(rand()-flex)
    let value:number
    if(brake){
      phase=(phase+(49*(1-u)**1.7+5)/hz)%1
      const scrape=(.3+1.08*Math.exp(-phase*6.1))*(.73*detail+1.5*body)
      value=(scrape+1.6*core+.4*gust)*gate(t,.005,.113)
        +(.71*detail+.63*slap((t-.127)*700))*gate(t-.127,.001,.019)
    }else if(eject){
      value=(1.4*slap(t*356)+1.5*core+.79*air)*gate(t,.0008,.022)
        +(detail*1.75+body*.45)*gate(t-.023,.001,.016)
    }else if(heavy){
      value=(core*3.72+body*1.72+gust*.8)*gate(t,.012,.167)
        +detail*.61*gate(t-.066,.007,.098)
    }else{
      const swell=gate(t,.012,.181)
      value=(core*3.13+detail*1.37+body*.92)*swell
        +(gust*(1.18+flex*5)+.39*air)*gate(t,.052,.178)
        +slap((t-.014)*185)*.86-.35*slap((t-.022)*300)
    }
    const wave=Math.tanh(value*1.27)
    out[i]=(brake?.15:heavy?.23:eject?.214:.284)*(wave-dc(wave))*fade(t,(out.length-1)/hz)
  }
  return out
}

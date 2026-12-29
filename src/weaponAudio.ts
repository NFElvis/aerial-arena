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

// Guard the output of each nonlinear stage separately. Do not normalise
// whole sequences: the relative level of the guns must survive a replay.
function finish(data:Float32Array<ArrayBuffer>,peak:number){
  let hi=0
  for(const x of data)hi=Math.max(hi,Math.abs(x))
  const scale=peak/Math.max(.0001,hi)
  for(let i=0;i<data.length;i++)data[i]*=scale
  return data
}

// chamber Hz, receiver Hz, shutter time, reflected report, peak,
// barrel pressure decay, receiver decay. All times in seconds.
const voices={
  classic:[128,742,.029,.224,.275,.028,.041],
  heavy:[76,343,.079,.349,.309,.081,.063],
  stream:[161,639,.013,.119,.178,.012,.015],
  pod:[109,493,.023,.194,.222,.024,.03],
  burst:[141,882,.019,.164,.215,.018,.026],
  laser:[226,1022,.009,.158,.178,.021,.032]
} as const

// A finite pressure front, a rough expansion and a delayed mechanism.
// Independent streams drive the bolt return, gas turbulence and airframe.
// Pressure is bipolar and softened before any reflected energy is mixed.
export function impactSample(kind:Gun,take:number){
  const [base,frame,bolt,len,peak,decay,mechanic]=voices[kind]
  const rand=noiseStream(739807+base*1171+take*5179)
  const data=new Float32Array(Math.round(len*hz))
  const heavy=kind==='heavy',fast=kind==='stream',pulse=kind==='laser'
  const chest=resonator(base*(1+.054*rand()),.57),metal=resonator(frame*(1+.06*rand()),.46)
  const boltRing=resonator(frame*1.82,.38),crack=resonator(heavy?936:1580,.89)
  const treble=pole(3550),low=pole(326),dc=pole(39),distant=pole(1100),shape=pole(4210)
  const lock=bolt*(1+.11*rand()),f=base*(1+.05*rand())
  const slapback=Math.round(hz*(heavy?.043:.018)*(1+.18*rand()))
  const decayTap=Math.round(slapback*1.71)
  const level=peak*(.979+.018*rand())
  for(let i=0;i<data.length;i++){
    const t=i/hz,r=rand(),body=chest(r),gas=low(rand())
    const sharp=treble(r)-gas,caseNoise=metal(rand()),catchNoise=boltRing(r),spray=crack(rand())
    const front=slap(t*f*2.15)-.61*slap((t-.36/f)*f*4.2)
    const shock=gate(t,.00063,heavy?.019:fast?.005:.009)
    const diffusion=gate(t,.0023,decay)
    const pressure=front*1.34+(body*4.1+gas*1.08)*diffusion
    const blast=(.75*sharp+.72*spray+.78*caseNoise)*shock
    const returnStroke=(.91*catchNoise+caseNoise*1.21+slap((t-lock)*730))*gate(t-lock,.00064,mechanic*.39)
    const chamber=(1.13*caseNoise+.51*sharp)*gate(t,.00065,mechanic)
    const vent=(.95*gas+1.72*body+.3*sharp)*gate(t,.012,decay*1.33)
    const echo=distant((data[i-slapback]??0)-.56*(data[i-decayTap]??0))
    const x=pulse?(caseNoise+spray*.39)*gate(t,.001,.025)+body*2*diffusion:
      pressure*(heavy?1.44:fast?.68:1)+blast+chamber*(fast?.52:.77)+
      returnStroke*(heavy?1.15:kind==='classic'?.91:.63)+vent*(fast?.24:heavy?1.32:.63)
    const sat=shape(Math.tanh(1.46*x+echo*(heavy?.31:.18)))
    data[i]=fade(t,(data.length-1)/hz)*(sat-dc(sat))
  }
  return finish(data,level)
}

// Run the generator through a warm-up interval, then overlap the two
// ends with equal-power windows. No per-loop envelope or silent seam.
function sustain(seconds:number,overlapSeconds:number,generate:()=>number,peak:number){
  const n=Math.round(seconds*hz),overlap=Math.round(overlapSeconds*hz)
  const data=new Float32Array(n)
  for(let i=-overlap*2;i<n;i++){
    const v=generate()
    if(i< -overlap)continue
    if(i<0)data[n+i]=v
    else if(i<n-overlap)data[i]=v
    else{
      const t=(i+overlap-n)*Math.PI/(2*overlap)
      data[i]=data[i]*Math.sin(t)+v*Math.cos(t)
    }
  }
  joinLoop(data,hz)
  return finish(data,peak)
}

// A noisy, steady hot jet, closer to an arc welder than an oscillator.
// The emitter and the arc at the receiving end have separate spectra.
export function beamBed(){
  const n=noiseStream(912704)
  const coolant=resonator(245,.54),pump=resonator(683,.36),arc=resonator(1680,.78)
  const fan=pole(1630),dc=pole(92),dark=pole(425)
  let turbulence=0,flicker=0
  const out=sustain(1.82,.127,()=>{
    const x=n()
    turbulence+=.004*(n()-turbulence)
    flicker*=.978
    if(n()>.996)flicker+=.4
    const spray=arc(n())*(.33+flicker)+.21*(fan(x)-dark(x))
    const gas=1.57*coolant(x)+.48*pump(n())+spray*(1+.96*turbulence)
    const y=Math.tanh(2.24*gas)
    return y-dc(y)
  },.205)
  const correction=out[0]
  for(let i=0;i<32;i++){
    const shift=correction*.5*(1+Math.cos(Math.PI*i/32))
    out[i]-=shift;out[out.length-1-i]-=shift
  }
  return out
}

// The rotary bark is a pressure train. Barrel-to-barrel differences,
// flutter, muzzle turbulence and two diffuse returns survive resampling.
// This is an acoustic pulse rate, independent of the projectile counter.
export function rotaryBed(){
  const n=noiseStream(923703)
  const chest=resonator(106,.72),housing=resonator(295,.71),tear=resonator(875,.84)
  const fan=pole(2900),dc=pole(38),bass=pole(174),muffle=pole(3430)
  const wall=new Float32Array(Math.round(.049*hz))
  const air=pole(1460),echo=pole(660)
  const barrels=[1,.93,1.04,.98,1.08,.95,1.02]
  let head=0,barrel=0,phase=1,waver=0,rate=65,kick=1,shake=0
  return sustain(2.03,.121,()=>{
    const x=n()
    waver+=.0019*(x-waver)
    phase+=rate/hz
    if(phase>=1){
      phase--
      barrel=(barrel+1)%barrels.length
      rate=65.7+1.85*n()+18*waver
      kick=barrels[barrel]*(1+n()*.103)
    }
    // A sharp crest, negative lobe and a reflected shoulder excite the
    // resonances. The charge train remains legible under the single shots.
    const pressure=kick*(slap(phase*7.1)-.67*slap((phase-.244)*12.7))
    const front=Math.exp(-phase*4.8)
    shake+=.0021*(Math.abs(x)-shake)
    const grit=(fan(n())*.66+.64*tear(n()))*(.22+front*1.19)
    const power=chest(x+pressure*.122)*2.74+1.38*bass(n())
    const grind=housing(n()+pressure*.079)*(.54+.78*front)
    const a=air(wall[(head+914)%wall.length]),b=echo(wall[head])
    const blast=pressure*1.45+power+grind+grit
    const v=muffle(Math.tanh((blast+.31*a-.23*b)*(1.35+.74*shake)))
    wall[head]=v
    head=(head+1)%wall.length
    return v-dc(v)
  },.405)
}

// Short contact transients sit above the muzzle blast. A transmitted
// impact has a deep second knock; a distant hit is dry and much shorter.
export const accents=['brake','bloom','release','eject','fragment','frameHit','plume'] as const
export type Accent=typeof accents[number]
export function accentSample(kind:Accent,take:number){
  const n=noiseStream(83617+577*take+accents.indexOf(kind)*1091)
  const [length,body,ring,peak]={
    brake:[.462,157,531,.145],bloom:[.647,72,208,.215],release:[.248,119,416,.193],
    eject:[.119,202,805,.219],fragment:[.094,549,1628,.265],
    frameHit:[.164,132,829,.276],plume:[.854,96,377,.268]
  }[kind]
  const out=new Float32Array(Math.round(length*hz))
  const core=resonator(body*(1+.057*n()),.62),panel=resonator(ring*(1+.11*n()),.39)
  const detail=resonator(Math.min(2180,ring*1.91),.65)
  const top=pole(2920),foam=pole(727),low=pole(166),dc=pole(46),shape=pole(3540)
  let phase=0,flex=0
  const knock=.009+.003*n()
  for(let i=0;i<out.length;i++){
    const t=i/hz,u=t/length,x=n(),air=top(x),gust=foam(x)-low(x)
    const bass=core(x),ringing=panel(n()),rasp=detail(n())
    flex+=.003*(n()-flex)
    let value:number
    switch(kind){
      case 'brake':{
        phase=(phase+(59*(1-u)**2.1+3)/hz)%1
        const scrape=(.26+1.19*Math.exp(-phase*7.1))*(ringing+.5*rasp)
        value=(scrape+2.52*bass+.68*gust)*gate(t,.002,.135)
          +(1.17*ringing+slap((t-.157)*475))*gate(t-.157,.001,.029)
        break
      }
      case 'eject':
        value=(1.48*slap(t*356)+1.91*bass+.88*air)*gate(t,.0007,.025)
          +(rasp+.96*ringing)*gate(t-.022,.001,.017)
        break
      case 'bloom':
        value=(bass*4.6+ringing*1.6+gust*.78)*gate(t,.008,.186)
          +rasp*.61*gate(t-.042,.007,.11)
        break
      case 'release':
        value=(bass*2.31+ringing*1.26+slap(t*242)*.92)*gate(t,.002,.055)
          +(gust+rasp*.81)*gate(t-.017,.002,.069)
        break
      case 'fragment':
        value=(1.22*slap(t*840)+ringing*1.12+air*.75)*gate(t,.00041,.009)
          +(.58*rasp+bass*1.11)*gate(t-knock,.0006,.014)
        break
      case 'frameHit':
        value=(slap(t*221)*1.63+2.3*bass+.68*air)*gate(t,.00075,.034)
          +(.81*ringing+.57*rasp)*gate(t-knock,.0005,.018)
        break
      case 'plume':
        value=(bass*3.74+gust*1.5+ringing*1.32)*gate(t,.006,.192)
          +(air*.58+rasp*.63)*(1+flex*3.7)*gate(t,.049,.191)
        break
    }
    const v=shape(Math.tanh(value*1.64))
    out[i]=(v-dc(v))*fade(t,(out.length-1)/hz)
  }
  return finish(out,peak*(.985+n()*.012))
}

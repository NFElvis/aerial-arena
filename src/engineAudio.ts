import {noiseStream,joinLoop} from './audioDsp.ts'
import {densityRatio,soundSpeed} from './airdata.ts'
import {fleet} from './fleet.ts'
import {clamp,type Plane} from './core.ts'
import {thrustFraction} from './damage.ts'

declare const JET_BEDS:Record<'turbine'|'exhaust',string>
export function recording(ctx:BaseAudioContext,part:'turbine'|'exhaust'){
  const raw=atob(JET_BEDS[part])
  const clip=ctx.createBuffer(1,raw.length/2,14700)
  const data=clip.getChannelData(0)
  for(let i=0;i<data.length;i++){
    const n=raw.charCodeAt(i*2)+256*raw.charCodeAt(i*2+1)
    data[i]=(n<32768?n:n-65536)/32768
  }
  return clip
}

// Loop the middle of a longer noise process. The segment preceding sample
// zero becomes the tail; equal-power fades keep the seam from breathing.
function bedLoop(rate:number,seconds:number,fadeTime:number,process:()=>number){
  const count=Math.round(rate*seconds),fade=Math.round(rate*fadeTime)
  const dst=new Float32Array(count)
  for(let i=-fade;i<count;i++){
    const sample=process()
    if(i<0)dst[count+i]=sample
    else if(i<count-fade)dst[i]=sample
    else{
      const u=(i+fade-count)/fade*Math.PI/2
      dst[i]=sample*Math.cos(u)+dst[i]*Math.sin(u)
    }
  }
  joinLoop(dst,rate)
  return dst
}
export function windBed(rate:number,channel:number){
  const random=noiseStream(11285+channel*879)
  let body=0,air=0,gust=0,edge=0,drift=0
  const filter=(hz:number)=>1-Math.exp(-2*Math.PI*hz/rate)
  const f=filter(290),h=filter(2700),g=filter(7),e=filter(960),d=filter(44)
  const samples=bedLoop(rate,3,.064,()=>{
    const n=random()
    body+=f*(n-body)
    air+=h*(n-air)
    gust+=g*(random()-gust)
    edge+=e*(n-edge)
    drift+=d*(body-drift)
    return (.58*air+.37*edge+1.19*(body-drift)+.075*n)*(1+4.6*gust)
  })
  // Equal-power summing can otherwise exceed the nominal source range.
  for(let i=0;i<samples.length;i++)samples[i]/=1+.265*samples[i]**2
  return samples
}
// Continuous boundary-layer texture. Keep the older windBed for discrete
// drafts, structural vibration and passes; those need their own timbre.
export function flightWindBed(rate:number,channel:number){
  const random=noiseStream(50213+channel*6697),gust=noiseStream(7362)
  const filter=(hz:number)=>1-Math.exp(-2*Math.PI*hz/rate)
  const base=filter(95),body=filter(460),shear=filter(1150),amp=filter(3.5)
  let low=0,mid=0,high=0,pressure=0
  return bedLoop(rate,3.75,.18,()=>{
    const n=random()
    low+=base*(n-low);mid+=body*(n-mid);high+=shear*(n-high)
    pressure+=amp*(gust()-pressure)
    // Recede below the low midrange instead of adding sustained sub bass.
    // Sparse spectral modulation comes from the slow pressure field,
    // rather than an imposed tone or oscillator beating.
    const air=(mid-low)*1.18+(high-mid)*(.47+10*pressure)
    const x=air*(1+6*pressure)
    return x/(1+.48*Math.abs(x))
  })
}

// Unpitched, stereo pressure underneath the two source recordings.
// Keep low frequencies centred and vary the airflow on each side.
export function engineBed(rate:number,channel:number){
  const random=noiseStream(5745+channel*151),core=noiseStream(4593)
  const smooth=(freq:number)=>{
    const f=1-Math.exp(-Math.PI*2*freq/rate)
    let value=0
    return (x:number)=>value+=(x-value)*f
  }
  const dc=smooth(42),rumble=smooth(155),air=smooth(1430),body=smooth(530)
  const wind=smooth(3),flicker=smooth(16),mid=smooth(405),base=smooth(141)
  return bedLoop(rate,4.75,.24,()=>{
    const n=random(),low=rumble(.77*core()+n*.55),deep=low-dc(low)
    const gust=wind(core()),f=flicker(random()),hiss=air(n)-body(n)
    const lower=(mid(n)-base(n))*.57
    const x=(deep*3.26+lower+hiss*.09)*(1+gust*5.4+f*3.5)
    return .91*x/Math.sqrt(1+x*x)
  })
}
export function motorMix(a:Plane,inside:boolean){
  const power=clamp(.5+a.throttle*.5,0,1),speed=clamp((a.speed-90)/250,0,1)
  const strength=(power*.54+a.surge*.46)*(a.realistic?thrustFraction(a.engine):1)
  const character=fleet[a.jet].voice
  const separated=a.realistic?clamp((Math.abs(a.alpha)-.2)*8,0,1):0
  const strain=clamp(a.load**2*.29+(a.hull+a.wing)*.095+separated*.29+a.stall*.15,0,.56)
  const slip=clamp(Math.abs(a.beta)*8,0,1)
  // At equal true speed, lower density carries less boundary-layer
  // pressure. Do not reuse throttle to create extra wind: nozzle power
  // is already audible on the distinct tail and turbine channels.
  const rho=clamp(densityRatio(a.y),.32,1)
  const loadWind=.023+speed**1.54*.124+a.load*.016+slip*.023
  const flow=loadWind*(.15+.85*rho**1.7)
  const mach=clamp(a.speed/soundSpeed(a.y),0,1)
  const edge=(350+speed*850+165*slip)*(.61+.39*rho)*(.9+.1*mach)
  // The glass attenuates high-frequency air and turbine noise more than
  // structure-borne vibration. Speed and power are independent controls.
  return {
    rate:(.74+speed*.058+strength*.45-.108*a.engine)*(.59+.41*character),
    roar:(inside?.124:.154)*(.72+.85*strength)*(1-.33*a.engine),
    lowpass:(inside?495:1350)*(1+.44*strength),
    wind:flow*(inside?.51:1),
    rush:edge*(inside?.48:1),
    windRate:.82+speed*.32+slip*.052,
    windPan:clamp(-a.beta*3.6+a.rollInput*.085,-.47,.47),
    strain:strain*(inside?.76:.68),
    turbine:(.081+.078*power+.026*a.surge)*(inside?.51:1)*(1-.8*a.engine),
    turbineCutoff:(inside?590:1470)*(1+.32*power),
    spool:(.60+power*.31+a.surge*.105)*character*(1-.24*a.engine),
    heat:(.016+.086*strength+.155*a.surge)*(inside?.58:1)*(1-.74*a.engine),
    burner:(534+strength*880)*character*(inside?.56:1),
    // Shift loaded airflow towards the affected wing without pushing the
    // aircraft or altering its control state.
    buffetPan:clamp((a.starboard-a.port)*.65+a.rollInput*.23)
  }
}

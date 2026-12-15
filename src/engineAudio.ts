import {noiseStream,joinLoop,sin} from './audioDsp.ts'
import {fleet} from './fleet.ts'
import {clamp,type Plane} from './core.ts'
import {thrustFraction} from './damage.ts'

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
  let body=0,air=0,gust=0
  const filter=(hz:number)=>1-Math.exp(-2*Math.PI*hz/rate)
  const f=filter(420),h=filter(3800),g=filter(5)
  const samples=bedLoop(rate,3,.064,()=>{
    const n=random()
    body+=f*(n-body)
    air+=h*(n-air)
    gust+=g*(random()-gust)
    return (.61*air+.94*body+.17*n)*(1+3.6*gust)
  })
  // Equal-power summing can otherwise exceed the nominal source range.
  for(let i=0;i<samples.length;i++)samples[i]/=1+.265*samples[i]**2
  return samples
}
// Keep the low core near the center. Independent upper bands, shaft beats
// and the slow pressure envelope give the exhaust width without phasing
// away the whole engine when speakers fold down to mono.
export function engineBed(rate:number,channel:number){
  const random=noiseStream(5745+channel*151),core=noiseStream(4593)
  const smooth=(freq:number)=>{
    const f=1-Math.exp(-Math.PI*2*freq/rate)
    let value=0
    return (x:number)=>value+=(x-value)*f
  }
  const dc=smooth(35),rumble=smooth(162),air=smooth(2220),body=smooth(604)
  const wind=smooth(4),flicker=smooth(21),mid=smooth(464),base=smooth(155)
  let slow=0,fast=0,shaft=0,whine=0
  return bedLoop(rate,4.75,.24,()=>{
    const n=random(),low=rumble(.77*core()+n*.55),deep=low-dc(low)
    const gust=wind(core()),f=flicker(random()),hiss=air(n)-body(n)
    const speed=(1+gust*.52+f*.16)/(rate*2*Math.PI)
    slow+=speed*393;fast+=speed*(933+channel*3.6)
    shaft+=speed*(2280+channel*6.8);whine+=speed*(4090+channel*11.3)
    const rotor=sin(shaft+.056*sin(slow))*.025+sin(whine+.096*sin(fast))*.009
    const throb=sin(slow)*.044+sin(fast+gust*.64)*.029
    const lower=(mid(n)-base(n))*.46
    const x=(deep*3.49+lower+hiss*.166+rotor+throb)*(1+gust*4.3+f*3.1)
    return .91*x/Math.sqrt(1+x*x)
  })
}
export function motorMix(a:Plane,inside:boolean){
  const power=clamp(.5+a.throttle*.5,0,1),speed=clamp((a.speed-90)/250,0,1)
  const strength=(power*.54+a.surge*.46)*(a.realistic?thrustFraction(a.engine):1)
  const character=fleet[a.jet].voice
  const separated=a.realistic?clamp((Math.abs(a.alpha)-.2)*8,0,1):0
  const strain=clamp(a.load**2*.39+(a.engine+a.wing)*.16+separated*.27+a.stall*.15,0,.69)
  // The glass attenuates high-frequency air and turbine noise more than
  // structure-borne vibration. Speed and power are independent controls.
  return {
    rate:(.73+speed*.123+strength*.53-.108*a.engine)*(.59+.41*character),
    roar:(inside?.174:.239)*(.8+.955*strength)*(1-.27*a.engine),
    lowpass:(inside?495:1350)*(1+.44*strength),
    wind:(.018+speed**1.43*.112+a.load*.018)*(inside?.51:1),
    rush:(435+speed*1180+a.surge*262)*(inside?.49:1),
    strain:strain*(inside?.76:.68),
    whistle:(.003+.004*power+.002*a.surge)*(inside?.4:1)*(1-.53*a.engine),
    pitch:(248+power*155+speed*48+a.surge*98)*character*(1-.24*a.engine),
    heat:(.012*strength+.126*a.surge)*(inside?.55:1)*(1-.64*a.engine),
    burner:(490+strength*573)*character*(inside?.62:1),
    // Shift loaded airflow towards the affected wing without pushing the
    // aircraft or altering its control state.
    buffetPan:clamp((a.starboard-a.port)*.65+a.rollInput*.23)
  }
}

import {fleet} from './fleet.ts'
import {clamp,type Plane} from './core.ts'
import {thrustFraction} from './damage.ts'

// Procedurally recorded stereo engine bed. A short crossfade joins two
// overlapping stretches of the same noise process without a loop click.
export function engineBed(rate:number,channel:number){
  const count=Math.round(rate*4.75),fade=Math.round(rate*.24)
  const dst=new Float32Array(count)
  let seed=5745+channel*151
  const random=()=>(((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2147483648)-1
  const smooth=(freq:number)=>{
    const f=1-Math.exp(-Math.PI*2*freq/rate)
    let value=0
    return (x:number)=>value+=(x-value)*f
  }
  const dc=smooth(32),rumble=smooth(179),air=smooth(1730),body=smooth(670)
  const wind=smooth(4),flicker=smooth(21)
  let slow=0,fast=0,shaft=0,whine=0
  for(let i=-fade;i<count;i++){
    const n=random(),low=rumble(n),deep=low-dc(low),gust=wind(random()),f=flicker(random())
    const speed=(1+gust*.64+f*.13)/rate
    slow+=speed*379;fast+=speed*(944+channel*1.8)
    shaft+=speed*(2070+channel*4.8);whine+=speed*(4050+channel*9.3)
    const grit=air(n)-body(n)
    const rotor=Math.sin(shaft)*.029+Math.sin(whine+.64*Math.sin(slow))*.014
    const throb=Math.sin(slow)*.042+Math.sin(fast+gust*4)*.028
    const sample=Math.tanh((deep*2.56+grit*.67+rotor+throb)*(1+gust*8+f*4))
    if(i<0)dst[count+i]=sample
    else if(i<count-fade)dst[i]=sample
    else{
      const u=(i+fade-count)/fade*Math.PI/2
      dst[i]=sample*Math.cos(u)+dst[i]*Math.sin(u)
    }
  }
  return dst
}
export function motorMix(a:Plane,inside:boolean){
  const power=clamp(.5+a.throttle*.5,0,1),speed=clamp((a.speed-90)/250,0,1)
  const strength=(power*.48+a.surge*.52)*(a.realistic?thrustFraction(a.engine):1)
  const character=fleet[a.jet].voice
  const separated=a.realistic?clamp((Math.abs(a.alpha)-.2)*8,0,1):0
  return {
    rate:(.76+speed*.14+strength*.5-.105*a.engine)*(.65+.35*character),
    roar:(inside?.245:.34)*(.78+.97*strength)*(1-.21*a.engine),
    lowpass:(inside?670:1920)*(1+.61*strength),
    wind:(.024+speed*.168+a.load*.04)*(inside?.69:1),
    rush:410+speed*2020+a.surge*730,
    strain:Math.min(.59,a.load**2*.37+(a.engine+a.wing)*.167+separated*.22),
    whistle:(.011+.018*power+.017*a.surge)*(inside?.57:1),
    pitch:(353+power*192+speed*42+a.surge*187)*character
  }
}

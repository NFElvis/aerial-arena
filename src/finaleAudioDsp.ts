import {clamp} from './core.ts'
import {noiseStream,joinLoop} from './audioDsp.ts'
import type {Fate} from './aftermath.ts'

export const ease=(x:number)=>{
  const t=clamp(x,0,1)
  return t*t*(3-2*t)
}
export const finaleRate=24000
function lowpass(hz:number){
  const blend=1-Math.exp(-2*Math.PI*hz/finaleRate)
  let value=0
  return (n:number)=>value+=(n-value)*blend
}

export function exteriorLoop(air:boolean,channel=0){
  const size=finaleRate*3,fade=2400,signal=new Float32Array(size)
  const rand=noiseStream(air?25518+channel*6321:91183)
  const sub=lowpass(74),mid=lowpass(236),hiss=lowpass(1520),dc=lowpass(22),wind=lowpass(4)
  // Broad airflow and slow changes in pressure, with no musical scoring.
  // The fan's narrow bands sit well below turbulent pressure.
  const pi=Math.PI*2
  for(let i=-fade;i<size;i++){
    const t=i/finaleRate,x=rand(),low=sub(x),body=mid(x),top=hiss(x),w=1+2.75*wind(rand())
    const modulation=air?0:.026*Math.sin(pi*157*t+.42*Math.sin(pi*19*t))+.012*Math.sin(pi*531*t)
    const a=air?(body-dc(body))*1.35+(top-body)*.31:
      (low-dc(low))*3.08+(body-low)*.86+(top-body)*.43
    const v=.88*Math.tanh((a+modulation)*w)
    if(i<0)signal[size+i]=v
    else if(i<size-fade)signal[i]=v
    else{
      const phase=pi*.25*(i+fade-size)/fade
      signal[i]=v*Math.cos(phase)+signal[i]*Math.sin(phase)
    }
  }
  joinLoop(signal,finaleRate)
  return signal
}

export function contactWave(kind:Exclude<Fate,'pass'>){
  const hard=kind==='ground'||kind==='breakup',stone=kind==='ground',torn=kind==='wing',fire=kind==='burn'
  const duration=hard?1.12:torn?.59:fire?.71:.47
  const signal=new Float32Array(Math.round(duration*finaleRate))
  const rand=noiseStream(9177+kind.charCodeAt(0)*991+kind.charCodeAt(1)*29)
  const low=lowpass(stone?95:140),mid=lowpass(790),high=lowpass(3050),dc=lowpass(23)
  const pi=Math.PI*2
  for(let i=0;i<signal.length;i++){
    const t=i/finaleRate,n=rand(),a=low(n),m=mid(n)-a,b=high(n)-m-a
    const pressure=(a-dc(a))*(hard?3.1:1.05)*Math.exp(-(stone?4.5:hard?6.2:16)*t)
    const crack=(b*.73+m*.75)*Math.exp(-(stone?19:torn?30:hard?23:42)*t)
    const ripple=Math.max(0,1+.84*Math.sin(pi*(stone?27:38)*t)+.33*Math.sin(pi*71*t))
    const tail=(fire?m*.74:stone?m*.54:torn?b*.53:m*.35)*Math.exp(-(fire?5.7:8.7)*t)*ripple
    // Transform snapping structure into a brief, lossy resonance, never a
    // synthetic bass drop; a ground contact has a softer grit-like front.
    const flex=hard?0:.075*Math.sin(pi*(291*t-106*t*t))*Math.exp(-17*t)
    const window=ease(t/(stone?.016:.007))*ease((duration-t)/.085)
    signal[i]=window*.87*Math.tanh(pressure+crack+tail+flex)
  }
  return signal
}

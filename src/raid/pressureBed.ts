import {effectRate,noiseStream,resonator} from '../audioDsp.ts'

export const effects=['charge','rail','crack','salvo','fence','frost','cobra'] as const
export type Weapon=typeof effects[number]
export type Texture=Weapon|'cannon'|'rapid'|'railDoor'|'salvoTube'|'strike'|'flyby'
// Duration, resonant chest frequency, transient duration and decay of
// propellant wash. The recording carries the character of each weapon.
// These dry, deterministic components keep the first transient audible
// while that recording is being decoded or on a codec failure.
const body:Record<Texture,number[]>={
  charge:[1.28,121,.06,.33],rail:[1.70,61,.014,.38],crack:[.61,98,.007,.12],
  salvo:[1.43,82,.03,.31],fence:[1.85,55,.024,.47],frost:[1.05,96,.014,.26],
  cobra:[1.92,76,.032,.53],cannon:[.36,106,.009,.052],rapid:[.23,147,.006,.038],
  railDoor:[.32,210,.008,.043],salvoTube:[.29,117,.015,.048],strike:[.65,91,.01,.124],
  flyby:[.52,139,.02,.12]
}
export function pressureBed(kind:Texture,take=0){
  const [seconds,hz,attack,tail]=body[kind]
  const rate=effectRate,n=Math.round(rate*seconds),data=new Float32Array(n)
  const random=noiseStream(5153+take*1753+hz*103)
  const frame=resonator(hz*3.7,.67),steel=resonator(hz*10,.7),caseRing=resonator(1920,.48)
  const exhaust=resonator(hz,.68),rumble=resonator(hz*.77,.96)
  const variation=1+.07*random(),echo=Math.round(rate*(.053+.018*random()))
  let low=0,wind=0,flutter=0,edge=0,peak=.001,dc=0,phase=0
  for(let i=0;i<n;i++){
    const t=i/rate,u=i/n,r=random()
    low+=.034*(r-low);wind+=.32*(r-wind);flutter+=.0028*(random()-flutter)
    const sheet=steel(r)+caseRing(r)*.58
    const shell=frame(r),thump=exhaust(r)+rumble(r)*.63
    const air=(wind-low)*.5+.30*r
    const shock=t<attack?(1-2*t/attack)*Math.min(1,(attack-t)*2500):0
    const deep=3.4*thump+1.1*low
    const body=(1+4.2*flutter)*(deep+.68*shell+.22*air)
    const onset=(1.4*shock+1.8*shell+.96*air+.84*sheet)*Math.exp(-t/(attack*1.43))
    const returnStroke=t<.029?0:(sheet+.95*shell)*Math.exp(-58*(t-.029))
    let sample=(onset+body*Math.exp(-t/tail)+returnStroke*.54)
    if(kind==='charge'){
      // A heavy contactor closes. A loaded rotor accelerates underneath
      // the electrical grit, leaving the high alarm band free.
      const hot=.14+.86*u*u
      phase+=2*Math.PI*(51+81*u+43*u*u)*variation/rate
      edge+=(.014+.17*hot)*(r-edge)
      sample=onset*.22+hot*(.68*body+.9*edge+(.12+flutter)*(Math.sin(phase)+.34*Math.sin(phase*3))+.16*sheet)
    }else if(kind==='cobra'||kind==='frost'||kind==='salvo'||kind==='flyby'){
      const jet=kind==='cobra',crest=jet?.62:kind==='flyby'?.135:.094
      const wash=Math.min(1,t/crest)*Math.exp(-Math.max(0,t-crest)/tail)
      sample=(jet?.14:kind==='flyby'?.03:.76)*onset+wash*(body+air*(jet?.32:.57)+.38*shell)
      if(kind==='salvo')sample+=.57*Math.exp(-(t%.116)/.017)*Math.exp(-t/.8)*(sheet+3*thump)
    }else if(kind==='rail'||kind==='fence'){
      const slap=t>0.038?Math.exp(-17*(t-.038)):0
      sample+=deep*.93*Math.exp(-t/.21)+slap*(air+shell)
    }else if(kind==='railDoor'){
      sample=.69*onset+1.37*returnStroke+1.02*sheet*Math.exp(-t/tail)
    }
    const v=Math.tanh(sample*1.46+.26*(data[i-echo]??0))
    dc+=(v-dc)*.0055
    const out=(v-dc)*Math.min(1,t*4400,(n-1-i)/Math.min(n*.18,rate*.075))
    peak=Math.max(peak,Math.abs(out));data[i]=out
  }
  for(let i=0;i<n;i++)data[i]*=.93/peak
  return data
}

// Measure the loudest 50 ms of the decoded file, not just its single
// highest sample or its silent tail. Only remove leading encoder silence.
export function profile(buffer:AudioBuffer){
  const n=buffer.length,block=Math.max(1,Math.round(buffer.sampleRate*.05))
  let peak=0,energy=0,first=n
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const data=buffer.getChannelData(channel)
    let sum=0
    for(let i=0;i<n;i++){
      const v=Math.abs(data[i])
      if(v>.004&&i<first)first=i
      peak=Math.max(peak,v)
      sum+=v*v
      if(i>=block)sum-=data[i-block]**2
      energy=Math.max(sum,energy)
    }
  }
  return {peak,rms:Math.sqrt(energy/block),start:Math.max(0,first/buffer.sampleRate-.008)}
}

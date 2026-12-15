import {noiseStream} from './audioDsp.ts'
import type {Gun} from './catalog.ts'

// Short, inharmonic mechanical impacts. Excite two damped resonances with
// noise, then add a much shorter, rounded click and the housing's tail.
// Four reusable takes per prop keep a sustained burst from sounding looped.
const timbres:Record<Gun,[number,number,number,number]>={
  classic:[116,364,.195,.24],stream:[166,491,.108,.151],burst:[143,564,.16,.203],
  heavy:[81,229,.32,.32],pod:[102,307,.23,.255]
}
export const effectRate=32000
export function impactSample(kind:Gun,take:number){
  const [body,edge,duration,level]=timbres[kind]
  const random=noiseStream(7129+take*473+edge*31)
  const samples=new Float32Array(Math.round(duration*effectRate))
  function hollow(hz:number,loss:number){
    const f=2*Math.sin(Math.PI*hz*(1+random()*.036)/effectRate)
    let band=0,low=0
    return (n:number)=>{
      low+=f*band
      band+=f*(n-low-loss*band)
      return band
    }
  }
  const bass=hollow(body,.47),clack=hollow(edge,.63),shell=hollow(body*1.53,.68)
  let dull=0,bright=0
  for(let i=0;i<samples.length;i++){
    const t=i/effectRate,n=random(),u=t/duration
    dull+=.083*(n-dull)
    bright+=.39*(n-bright)
    const push=1.95*bass(n)*Math.exp(-4.2*u)
    const metal=clack(n)*Math.exp(-8.4*u)+.58*(bright-dull)*Math.exp(-t*154)
    const tail=shell(random())*Math.exp(-3.6*u)*(1-Math.exp(-t*122))
    const window=Math.min(1,t/.002,(duration-t)/.019)
    samples[i]=level*window*Math.tanh((push+metal+.94*tail)*2.5)
  }
  return samples
}

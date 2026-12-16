import {noiseStream} from './audioDsp.ts'
import {guns,type Gun} from './catalog.ts'

// Short, inharmonic mechanical impacts. Excite two damped resonances with
// noise, then add a much shorter, rounded click and the housing's tail.
// Reuse the sample buffers, with small variations in rate on each event.
const timbres:Record<Gun,[number,number,number,number]>={
  classic:[122,456,.218,.235],stream:[157,568,.124,.147],burst:[143,493,.182,.195],
  heavy:[84,252,.33,.313],laser:[228,820,.115,.165],pod:[110,372,.241,.24]
}
export const effectRate=32000
function resonator(hz:number,loss:number){
  const f=2*Math.sin(Math.PI*hz/effectRate)
  let band=0,low=0
  return (n:number)=>{
    low+=f*band
    band+=f*(n-low-loss*band)
    return band
  }
}
export function impactSample(kind:Gun,take:number){
  const [body,edge,duration,level]=timbres[kind]
  const random=noiseStream(7129+take*473+edge*31)
  const samples=new Float32Array(Math.round(duration*effectRate))
  const hollow=(hz:number,loss:number)=>resonator(hz*(1+random()*.046),loss)
  const bass=hollow(body,.47),clack=hollow(edge,.58),shell=hollow(body*1.53,.68)
  const catchSound=hollow(edge*1.67,.31)
  const catchAt=(.13+.025*random())*duration
  let dull=0,bright=0
  for(let i=0;i<samples.length;i++){
    const t=i/effectRate,n=random(),u=t/duration
    dull+=.083*(n-dull)
    bright+=.28*(n-bright)
    const push=2.22*bass(n)*Math.exp(-4.7*u)
    const metal=.81*clack(n)*Math.exp(-9.4*u)+.39*(bright-dull)*Math.exp(-t*189)
    const elapsed=Math.max(0,t-catchAt)
    const latch=catchSound(n)*.36*Math.min(1,elapsed*860)*Math.exp(-elapsed*135)
    const tail=shell(random())*Math.exp(-3.2*u)*(1-Math.exp(-t*86))
    const window=Math.min(1,t/.002,(duration-t)/.019)
    samples[i]=level*window*Math.tanh((push+metal+latch+.94*tail)*2.5)
  }
  return samples
}

// Different material responses for an air surge, a stressed panel, a hard
// strike and a loose housing. The delays are irregular echoes, not tones.
const bodies={
  surge:[.86,75,372,.18,.088,.19],vent:[.48,243,949,.102,.028,.08],
  flex:[.39,149,377,.13,.025,.26],panel:[.34,174,813,.224,.004,.31],
  motor:[.48,103,524,.242,.01,.24],shell:[.39,124,653,.224,.023,.25],
  shock:[1.46,68,336,.316,.005,.41],contact:[.14,294,1137,.111,.003,.24],
  latch:[.106,276,808,.078,.003,.165],rush:[.89,136,579,.181,.019,.084]
} as const
export type Texture=keyof typeof bodies
export const textures=Object.keys(bodies) as Texture[]
export function effectSample(kind:Gun|Texture,take:number){
  return Object.hasOwn(guns,kind)?impactSample(kind as Gun,take):textureSample(kind as Texture,take)
}
// Air starts with a pressure change, then spreads out. The smaller release
// has little low end. None of these sounds should resemble a panel strike.
function airTexture(kind:'vent'|'surge'|'rush',samples:Float32Array<ArrayBuffer>,noise:()=>number){
  const [duration,low,high,gain,rise]=bodies[kind]
  const bottom=resonator(low,.87),middle=resonator(low*2.1,.97)
  let soft=0,dark=0,flutter=0
  for(let i=0;i<samples.length;i++){
    const t=i/effectRate,u=t/duration,x=noise()
    const sweep=kind==='surge'?.66+.67*u:kind==='vent'?1.2-u*.77:1.5-1.17*u
    soft+=high*sweep*.00036*(x-soft)
    dark+=.039*(x-dark)
    flutter+=.0022*(noise()-flutter)
    const pressure=bottom(x)*2.8+middle(x)*1.34
    const spray=soft-dark
    const hiss=kind==='surge'?.73:kind==='vent'?1.87:1.24
    const puff=kind==='vent'?.19:kind==='surge'?1.48:1.05
    const tail=Math.min(1,t/rise,(1-u)*4)
    const expansion=Math.min(1,t*(kind==='rush'?11:7))
    const body=puff*pressure*Math.exp(-3.65*u)+hiss*spray*expansion*Math.exp(-2.65*u)
    samples[i]=gain*tail*Math.tanh(body*(2.18+flutter*6))
  }
  return samples
}

export function textureSample(kind:Texture,take:number){
  const [duration,low,high,gain,rise,reflections]=bodies[kind]
  const noise=noiseStream(45787+take*1193+low*451)
  const samples=new Float32Array(Math.round(duration*effectRate))
  if(kind==='surge'||kind==='vent'||kind==='rush')return airTexture(kind,samples,noise)
  const core=resonator(low*(1+noise()*.05),.59),frame=resonator(low*1.73,.47)
  const detail=resonator(high*(1+noise()*.085),.53),air=resonator(high*1.42,1.12)
  const first=Math.round((.014+.003*noise())*effectRate)
  const second=Math.round((.049+.006*noise())*effectRate)
  const hollow=kind==='flex'||kind==='panel'||kind==='shell'||kind==='motor'
  const creak=resonator(high*.87,.17),ring=resonator(high*1.62,.125)
  let softened=0,rough=0,shake=0
  for(let i=0;i<samples.length;i++){
    const t=i/effectRate,u=t/duration,x=noise()
    const env=Math.min(1,t/rise,(duration-t)/.024)
    const swell=1-Math.exp(-t*16)
    softened+=.21*(x-softened)
    const body=(core(x)*2.34+frame(x)*.95)*Math.exp(-3.5*u)
    const transient=(.65*detail(x)+.25*softened)*Math.exp(-(hollow?10:7)*u)
    const wash=air(noise())*swell*Math.exp(-3.9*u)*(hollow?.14:.64)
    // Irregular creaks under load, loose sheet vibration and a dull
    // shudder live in separate time windows, even at matched loudness.
    rough+=.008*(noise()-rough)
    shake+=.002*(noise()-shake)
    const ticks=Math.min(1,Math.abs(rough)*17)
    const bump=(at:number,width:number)=>Math.max(0,1-Math.abs(t-at)/width)
    let timbre=body+transient+wash
    if(kind==='flex'){
      const rub=.59*bump(.047,.032)+bump(.119,.057)+.46*bump(.227,.079)
      timbre=(.51*body+.41*creak(x)+.32*transient)*rub*(.25+ticks)
    }else if(kind==='panel'){
      const rattle=bump(.034,.02)+.62*bump(.097,.031)+.26*bump(.158,.036)
      timbre=.8*body+transient+ring(x)*(.23*rattle+.15*Math.exp(-15*t))
    }else if(kind==='motor'){
      const judder=.43+bump(.025,.019)+bump(.105,.038)+.81*bump(.206,.042)
      timbre=body*judder+transient*.59+wash
    }else if(kind==='shock'){
      timbre=body*(1+.28*ticks+4*shake)+transient+wash*.67
    }
    const echo=(i>=first?samples[i-first]:0)-.52*(i>=second?samples[i-second]:0)
    samples[i]=env*gain*Math.tanh(2.2*timbre+reflections*echo/gain)
  }
  return samples
}

// Count event starts, including the paired effect whose public counter
// advances by two. Avoid inserting a backlog after a seek or a long stall.
export function impactEvents(kind:Gun,previous:number,current:number,ticks:number){
  if(ticks<1||ticks>=25||current<=previous)return []
  const step=kind==='pod'?2:1
  const count=Math.min(3,Math.ceil((current-previous)/step))
  const interval=Math.min(.03,ticks/(60*count))
  return Array.from({length:count},(_,i)=>{
    const index=Math.ceil(current/step)-(count-1-i)
    const r=noiseStream(Math.imul(index,6123137)^0x318a01)
    return {take:index%6,pan:kind==='pod'?(index%2?.33:-.33):.045*r(),
      rate:1+r()*.046,level:.945+r()*.055,delay:i*interval}
  })
}

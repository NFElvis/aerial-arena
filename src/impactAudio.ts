import {noiseStream,effectRate,resonator} from './audioDsp.ts'
import {guns,gunIds,type Gun} from './catalog.ts'
import {accents,accentSample,rotaryBed,beamBed,impactSample,type Accent} from './weaponAudio.ts'
export {effectRate,impactSample}

// Different material responses for an air surge, a stressed panel, a hard
// strike and a loose housing. The delays are irregular echoes, not tones.
const bodies={
  surge:[.86,75,372,.18,.088,.19],vent:[.48,243,949,.102,.028,.08],
  flex:[.39,149,377,.13,.025,.26],panel:[.34,174,813,.224,.004,.31],
  shear:[.32,211,1314,.238,.0018,.17],fin:[.4,149,945,.222,.002,.18],
  motor:[.48,103,524,.242,.01,.24],shell:[.39,124,653,.224,.023,.25],
  shock:[1.46,68,336,.316,.005,.41],contact:[.14,294,1137,.111,.003,.24],
  latch:[.106,276,808,.078,.003,.165],rush:[.89,136,579,.181,.019,.084]
} as const
export type Texture=keyof typeof bodies
export const textures=Object.keys(bodies) as Texture[]
export type Effect=Gun|Texture|Accent|'rotary'|'fire'|'beam'
export function effectSample(kind:Effect,take:number){
  if(kind==='rotary')return rotaryBed()
  if(kind==='beam')return beamBed()
  if(kind==='fire')return rushingFire(take)
  if(Object.hasOwn(guns,kind))return impactSample(kind as Gun,take)
  if(Object.hasOwn(bodies,kind))return textureSample(kind as Texture,take)
  return accentSample(kind as Accent,take)
}
// The same manifest is used for generation and the offline worker audit.
export const effectBank=Array.from({length:6},(_,take)=>{
  const kinds:Effect[]=take<4?[...gunIds,...accents,...textures,'fire']:[...gunIds]
  if(take===0)kinds.unshift('rotary','beam')
  return kinds.map(kind=>({kind,take,key:kind+take}))
}).flat()

// Unpitched, turbulent roar following the pressure transient. Sparse short
// cracks ride a slower, filtered wash and taper off before the fly-past.
function rushingFire(take:number){
  const noise=noiseStream(0x7325+take*8317),n=Math.round(effectRate*1.84)
  const dst=new Float32Array(n)
  const body=resonator(131,1.12),mid=resonator(408,.79),tear=resonator(1680,.62)
  let roll=0,air=0,snap=0
  for(let i=0;i<n;i++){
    const t=i/effectRate,u=i/n,r=noise()
    roll+=.0025*(noise()-roll)
    air+=(.122-.083*u)*(r-air)
    snap*=.987
    if(noise()>.9973)snap=Math.max(snap,.08+.53*noise()**4)
    const turbulence=(.71+.27*Math.tanh(27*roll))
    const mass=(body(r)*2.94+mid(r)*1.36+air*.68)*turbulence
    const spray=tear(r)*snap*(1-u)*2.35
    const gate=Math.min(1,t*23,(1-u)*6)*Math.exp(-1.68*u)
    dst[i]=.26*gate*Math.tanh(2.23*(mass+spray))
  }
  return dst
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
    }else if(kind==='shear'){
      // A short tear in sheet metal, then two loose tabs striking the skin.
      const peel=bump(.035,.032)+.54*bump(.085,.033)+.25*bump(.169,.048)
      timbre=.69*body+transient+.51*air(x)*peel*(.5+ticks)+.21*ring(x)*peel
    }else if(kind==='fin'){
      // A thinner, uneven double knock followed by hinge chatter.
      const flap=bump(.013,.011)+.82*bump(.074,.021)+.34*bump(.159,.032)+.18*bump(.246,.042)
      timbre=body*.38+transient*.54+(creak(x)*.36+detail(x)*.78+frame(x)*.47)*flap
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

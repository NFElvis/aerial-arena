import type {Match,Slot} from './core.ts'
import type {Component} from './damage.ts'
import type {Contact} from './projectiles.ts'
import type {Cue} from './weaponMix.ts'

// Find only the strongest real contact for each seat during a slow render.
// Missing frames, seeks and a cut to a new pilot start a new interval.
export function recentContact(s:Match,owner:Slot,lastTick:number,history?:Match[]){
  if(lastTick<0||s.tick<=lastTick||s.tick-lastTick>=25)return
  let best:Contact|undefined
  for(let tick=s.tick;tick>lastTick;tick--){
    const frame=tick===s.tick?s:history?.[tick]
    if(!frame||frame.tick!==tick)break
    for(const h of frame.contacts){
      if(h.owner!==owner||!h.part||!h.power)continue
      if(!best||h.power>best.power!)best=h
    }
  }
  return best
}

// A lane number alone would repeat the same recording on every gun hit.
export function contactTake(id:number){
  const n=Math.imul(id,0x9e3779b1)
  return Math.imul(n^(n>>>16),0x45d9f3b)>>>30
}

type StrikeSound={part:Component,side:number,power:number,heavy:boolean,graze:boolean,beam?:boolean,repeated?:boolean,finishing?:boolean}
export function strikeCues(h:StrikeSound,take:number,received:boolean,pan:number,inside:boolean){
  const {part,power,heavy,graze}=h
  const wing=part==='port'||part==='starboard'
  // The pilot feels the hit through the affected side. Outgoing cues give
  // a quieter material signature without using hidden target coordinates.
  const side=part==='port'?-1:part==='starboard'?1:part==='hull'?0:h.side
  const stereo=received?side*(wing?.72:part==='tail'?.34:.21):
    Math.max(-.8,Math.min(.8,.32*pan+side*(wing?.27:.08)))
  const size=Math.min(1,Math.sqrt(power/34))
  const gain=(received?(inside?1.09:1):.86)*(.72+.28*size)
  const list:Cue[]=[]
  const add=(kind:Cue['kind'],rate:number,level:number,delay=0,spread=1)=>{
    list.push({kind,take:(take+list.length)%4,pan:stereo*spread,rate,level:gain*level,delay})
  }
  // Impact confirmation and the local airframe have different paths.
  // The first contact opens the full body resonance. While rounds keep
  // landing only the short attack repeats, leaving room for warnings.
  const local=received?'frameHit':'fragment'
  const color=wing?1.12:part==='hull'?1:part==='engine'?.81:1.21
  if(h.beam){
    add('fragment',color*.82,received?.5:.38)
    if(received&&!h.repeated)add('panel',1.05,.38,.013)
    return list
  }
  if(graze){
    add('fragment',1.13,.81)
    add('panel',1.27,.48,.015)
    return list
  }
  if(h.repeated&&!heavy){
    add(local,color*(.98+.015*take),received?.88:.93)
    return list
  }
  // The ending has a separate explosion on its own marker. Leave the
  // transient to that cue and play just the two local material sounds.
  const material=received||h.finishing
  const reinforcement=material?.82:.46
  if(wing){
    add('shear',1.14-.23*size,reinforcement*1.08)
    if(material)add('panel',.95-.17*size,.57,.022,.86)
  }else if(part==='tail'){
    add('fin',1.08-.14*size,reinforcement*1.16)
    if(material)add('flex',1.17,.59,.037,.44)
  }else if(part==='engine'){
    add('motor',.97-.18*size,reinforcement*1.13)
    if(material)add('vent',.93,.65,.048,.58)
  }else{
    add('shell',1.08-.26*size,reinforcement*1.09)
    if(material)add('contact',.91,.58,.008)
  }
  if(!h.finishing)add(local,color*(.98+.012*take),received?1.01:1.19)
  if(heavy)add('shock',1.18-.32*size,.55+.21*size,.026,.5)
  return list
}

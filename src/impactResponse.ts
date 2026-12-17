import type {Plane,Slot} from './core.ts'
import type {Component} from './damage.ts'
import type {Contact} from './projectiles.ts'

export type Scar=Readonly<{x:number,y:number,z:number,power:number,tick:number}>
export type Scars=Readonly<Partial<Record<Component,Scar>>>

// One main breach per zone. A pin prick cannot teleport an older, larger
// scorch across the wing. Copies share frozen history until the next hit.
export function hitSites(previous:Scars|undefined,contacts:Contact[],owner:Slot,tick:number):Scars{
  let sites=previous
  for(const h of contacts){
    const part=h.part
    if(h.owner!==owner||!part||h.splash||!h.power||h.lx===undefined||h.ly===undefined||h.lz===undefined)continue
    if((sites?.[part]?.power??0)>=h.power)continue
    const mark:Scar=Object.freeze({x:h.lx,y:h.ly,z:h.lz,power:h.power,tick})
    sites=Object.freeze({...sites,[part]:mark})
  }
  return sites??Object.freeze({})
}

// A short reaction in the game's existing body axes. No teleport, animation
// override or change to the pilot's aim. The normal control moments recover
// the aircraft starting at the next half step. Light rounds cannot chain
// into a loss of control. Wear still affects sustained manoeuvres separately.
export function respondToImpact(a:Plane,owner:Slot,contacts:Contact[]){
  if(!a.realistic||!a.pack||!a.life||a.crashed)return
  let roll=0,pitch=0,yaw=0
  for(const h of contacts){
    if(h.owner!==owner||!h.part||!h.power||h.splash||h.power<=4)continue
    const force=Math.min(1.2,(h.power-4)/30),side=h.side
    const outer=Math.min(1,Math.abs(h.lx??0)/5)
    switch(h.part){
      case 'port':case 'starboard':
        roll+=side*force*(.42+.46*outer)
        yaw+=side*.045*force
        break
      case 'tail':
        yaw+=side*.208*force
        pitch+=((h.ly??0)>.65?-.108:.14)*force
        roll+=side*.11*force
        break
      case 'engine':
        pitch-=.072*force
        yaw+=side*.098*force*Math.min(1,Math.abs(h.lx??0))
        break
      case 'hull':
        // Central blows compress the structure. Avoid a steering kick
        // when the pair crosses the centreline, or a graze skims past.
        if(h.power>=30)pitch-=.05*force
        break
    }
  }
  const limit=(v:number,cap:number)=>Math.max(-cap,Math.min(cap,v))
  a.rollVelocity+=limit(roll,.94)
  a.pitchVelocity+=limit(pitch,.16)
  a.yawVelocity+=limit(yaw,.23)
}

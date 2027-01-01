import type {Raid,RaidEvent} from './types.ts'

type Vector=[number,number,number]
const key=(hit:RaidEvent)=>[hit.tick,hit.actor,hit.target,hit.weapon].join('/')

// Only combat contacts from the simulation that was actually played or
// re-verified. Never trust event descriptions supplied by a file.
export class Bearings141 {
  readonly hits15=new Map<number,{tick:number,actor:number,target:number}>()
  private rays=new Map<string,Vector|null>()
  record(s:Raid){
    for(const h of s.contacts){
      if(!h.part||h.splash||!(h.power!>0)||h.target<0)continue
      if(h.kind==='chaser')this.hits15.set(h.id,{tick:s.tick,actor:h.owner,target:h.target})
      const id=[s.tick,h.owner,h.target,h.special??h.card??h.gun].join('/')
      const x=h.x-h.fromX,y=h.y-h.fromY,z=h.z-h.fromZ,d=Math.hypot(x,y,z)
      // Multiple impacts using the same weapon in this tick are ambiguous.
      this.rays.set(id,!this.rays.has(id)&&Number.isFinite(d)&&d>.001?[x/d,y/d,z/d]:null)
    }
  }
  crossing(hits:readonly RaidEvent[]){
    let largest=0
    for(const [i,a] of hits.entries()){
      const u=this.rays.get(key(a))
      if(!u)continue
      for(let j=i+1;j<hits.length;j++){
        const b=hits[j]
        if(b.tick-a.tick>90)break
        if(a.actor===b.actor||a.target!==b.target)continue
        const v=this.rays.get(key(b))
        if(!v)continue
        const dot=Math.min(1,Math.max(-1,u[0]*v[0]+u[1]*v[1]+u[2]*v[2]))
        largest=Math.max(largest,Math.acos(dot)*180/Math.PI)
      }
    }
    return largest>=60?Math.round(largest):0
  }
}

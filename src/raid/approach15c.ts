import {playDraw} from '../approaches.ts'
import type {Arena} from '../catalog.ts'
import {openView,type Plane} from '../core.ts'
import {practiceStep} from '../e8/session.ts'
import {ground} from '../terrain.ts'
import {roof} from '../regions.ts'

// Each map retains direct lanes. The alternatives aim past a shoulder of
// the landmark. The left/right pilot still decides whether to go around it.
type Lane=[number,number,number,number,number,number,number]
const portals:Partial<Record<Arena,Partial<Record<number,Lane>>>>={
  coast:{3:[-4885,-2927,-2.8806,-470,2454,1.1134,413]},
  canyon:{3:[-1000,-2880,-2.8302,-1000,4080,-.3114,721]},
  caldera:{0:[-3277,4994,.2298,-1919,-1833,2.519,384],1:[250,1949,-1.0152,4117,-3838,2.9787,583]},
  pillars:{0:[-690,2331,-1.0968,4231,-2590,2.6676,1513],2:[148,2916,-.8022,3429,-3222,2.9621,1545],3:[-914,-3359,-2.5357,1106,3301,-.0168,1414]}
}
export function arrival(lead:Plane,wing:Plane[],seed:number,blue:boolean){
  const values=playDraw(seed),code=values[0]>>>24
  const lane=portals[lead.map]?.[(code>>1)&3]
  if(!lane)return
  const draw=values[blue?0:1],i=Number(blue)!==(code&1)?3:0
  for(const a of [lead,...wing]){
    a.x=lane[i]+((draw&255)/255-.5)*180
    a.z=lane[i+1]+(((draw>>>8)&255)/255-.5)*120
    a.y=lane[6]+((code>>>3)-15.5)*1.5
    a.yaw=lane[i+2]+(((draw>>>16)&255)/255-.5)*.05
    practiceStep.trim!(a)
  }
}

// A separate lane trades arrival time for a different angle. Evaluate a
// fan in front of our own lead, never the other team's position or choices.
export function splitEntry(lead:Plane,wing:Plane[],plan:'left'|'right'|'mask',clear:(a:Plane)=>void){
  clear(lead)
  const s=Math.sin(lead.yaw),c=Math.cos(lead.yaw),map=lead.map
  const width={coast:1760,canyon:1180,fjord:1250,city:1250,caldera:1650,pillars:1380}[map]
  const sides=plan==='mask'?[-1,1]:[plan==='left'?-1:1]
  let first=0
  for(const [n,a] of wing.entries()){
    let best:Plane|undefined,loss=Infinity
    for(const side of n?[-first]:sides)for(const scale of [1.16,1,.76,.53,.32]){
      const offset=width*scale*side,back=(plan==='mask'?490:335)+n*240
      const yaw=lead.yaw+Math.atan2(offset,6400)
      const height=Math.max(220,lead.y-(plan==='mask'?350:95))
      const w={...a,x:lead.x+c*offset+s*back,z:lead.z-s*offset+c*back,y:height,yaw}
      practiceStep.trim!(w)
      clear(w)
      practiceStep.trim!(w)
      // Being lifted by terrain should not be a way to buy free altitude.
      let lossHere=Math.abs(scale-1)*490+Math.max(0,w.y-height)*1.65+Math.max(0,Math.hypot(w.x,w.z)-6550)*4
      for(let t=5;t<=8;t+=.25){
        const x=w.x+w.vx*t,z=w.z+w.vz*t
        lossHere+=Math.max(0,Math.max(ground(x,z,map),map==='city'?roof(x,z,15):0)+165-w.y)*.15
      }
      if(plan==='mask')for(const d of [4000,5900])for(const k of [-490,0,490]){
        const far={...lead,x:lead.x-d*s+k*c,z:lead.z-d*c-k*s}
        if(!openView(w,far))lossHere-=d===4000?140:65
      }
      if(lossHere<loss){best=w;loss=lossHere;if(!n)first=side}
    }
    Object.assign(a,best!)
  }
}

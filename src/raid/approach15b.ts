import {playDraw} from '../approaches.ts'
import {practiceStep} from '../e8/session.ts'
import type {Formation15} from './types.ts'
import type {Plane} from '../core.ts'

// Lane offsets are relative to each side's own starting course. No opponent
// positions or loadout choices enter the search for a clear route.
export function enterFlight(lead:Plane,wing:Plane[],seed:number,clear:(a:Plane)=>void,plan:Exclude<Formation15,'cruise'>){
  const code=playDraw(seed)[0]>>>27,hand=(code&1)?1:-1
  const water=lead.map==='coast'||lead.map==='city'
  const base=water?770:lead.map==='caldera'?690:550
  const width=plan==='pincer'?base*1.95:plan==='trail'?base*.6:base
  const gap=water?315:355
  const stagger=(code>>1)%3
  const sn=Math.sin(lead.yaw),cs=Math.cos(lead.yaw)
  const origin={x:lead.x,y:lead.y,z:lead.z,yaw:lead.yaw}
  const seats=[lead,...wing]
  for(const [i,a] of seats.entries()){
    // Match the vertical budget of the pair, varying only the distribution.
    // Terrain can lift a seat above its nominal altitude.
    const side=hand*(plan==='pincer'&&seats.length===2?(i?1:-1)*width/2:i===1?width:i?-width:0)
    const offset=plan==='trail'?1120:plan==='pincer'?160:[650,460,245][stagger]
    const back=i===1?offset:i===2?(plan==='trail'?610:430):0
    const split=plan==='pincer'?.2:1
    const height=Math.max(195,origin.y-175)+gap*(i===2?.5:.5+(i?.5:-.5)*split)
    let best:Plane|undefined,cost=Infinity
    for(const f of [1,.8,.58,.4]){
      const across=f*side
      const p={...a,x:origin.x+across*cs+back*sn,z:origin.z-across*sn+back*cs,
        y:height,yaw:origin.yaw}
      practiceStep.trim!(p)
      clear(p)
      const penalty=p.y-height+.42*Math.abs(side-across)
      if(penalty<cost){cost=penalty;best=p}
      if(penalty<30)break
    }
    Object.assign(a,best)
    practiceStep.trim!(a)
  }
}

import type {World} from './physicsPilot.ts'

// Neither a fire-control lock nor the previous target's acceleration
// estimate can be transferred. Airborne rounds keep their original target.
export function setTarget(s:World,next:number){
  if(s.target[0]===next)return false
  const a=s.p[0]
  a.lock=0;a.track=undefined
  s.target[0]=next;s.switchAfter=s.tick+66;a.clouded=s.tracks[next].clouded
  s.events.push({tick:s.tick+1,type:'switch',actor:0,target:next})
  return true
}

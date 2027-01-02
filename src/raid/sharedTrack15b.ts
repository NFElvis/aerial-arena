import type {Raid} from './types.ts'

// Two lines of sight constrain a target's position more tightly than one.
// The perpendicular component is zero for nearly collinear observations.
// Both pilots must select and see the same target. A third pilot cannot stack this benefit.
export function sharedTrack(s:Raid,i:number){
  const a=s.p[i],j=s.target[i],b=s.p[j],lines=s.network?.lines
  if(!a.tactical15||!lines||!a.life||!b.life||lines[i][j].sight?.tick!==s.tick)return 0
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z,d2=x*x+y*y+z*z
  let best=0
  for(let k=0;k<s.p.length;k++){
    const p=s.p[k]
    if(k===i||!p.life||s.sides![k]!==s.sides![i]||s.target[k]!==j||lines[k][j].sight?.tick!==s.tick)continue
    const u=p.x-b.x,v=p.y-b.y,w=p.z-b.z
    const denom=d2*(u*u+v*v+w*w)
    if(denom>1)best=Math.max(best,1-(x*u+y*v+z*w)**2/denom)
  }
  // Quantised eighths of a simulation tick. The ordinary lock cap and
  // the requirement to keep the target inside one's own seeker remain.
  return Math.round(best*8)/8
}

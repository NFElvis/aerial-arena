import {Euler,Quaternion,Vector3} from 'three'

// Pass the same splitAt as fragmentPosition by re-exporting this constant
// from wreckage.ts. Spin values are original quiet/default local XYZ rates.
export const splitAt=.105
const spin=[
  [-.52,.38,.86],
  [1.5,-1,3.2],
  [-2,1.1,-2.7],
  [2.7,.61,-.85]
] as const
type Key=readonly [h:number,x:number,y:number,z:number]
// Local XYZ poses: one offbeat turn followed by a smaller correction.
// Preserve the first peel. Then the left panel broadens into view before
// folding over, the right makes a delayed sweep, and the tail rocks once
// across its earlier pitch. Stagger the reversals through the downward beat.
const keys:readonly (readonly Key[])[]=[
  [[.10,0,0,0],[.27,.03,.04,.10],[.52,.21,.04,.45],[.89,.29,-.11,.55],[1.21,.24,-.13,.44],[1.71,.18,-.18,.23],[2.35,.15,-.18,.11]],
  [[.075,0,0,0],[.24,.39,-.22,1.14],[.39,.50,-.36,1.23],[.64,.48,-.31,.56],[.98,.21,-.02,.22],[1.36,.34,.22,.47],[1.91,.68,.05,.90],[2.55,.78,-.08,.96]],
  [[.13,0,0,0],[.29,-.23,.17,-.24],[.49,-.83,.50,-1.06],[.67,-.94,.42,-1.15],[1.02,-.78,.41,-1.04],[1.34,-.57,.61,-.71],[1.78,-.42,.56,-.37],[2.42,-.54,.43,-.41]],
  [[.085,0,0,0],[.27,1.22,-.31,.19],[.43,1.28,-.51,.25],[.72,1.04,-.38,.19],[1.10,.84,-.43,-.15],[1.48,1.02,-.60,-.42],[1.94,1.31,-.49,-.53],[2.55,1.33,-.42,-.52]]
]
const euler=new Euler()
const alias=new Quaternion()
const turn=new Quaternion()
const nose=new Vector3(),axis=new Vector3()
const smooth=(t:number)=>t*t*(3-2*t)

// Mutates only out; base may alias out. No pose depends on the prior frame,
// so seeking and all draw passes sample identical rotations.
export function applyFragmentRotation(out:Quaternion,base:Quaternion,id:number,age:number,sculpt:boolean){
  const h=Math.max(0,age-splitAt)
  const [sx,sy,sz]=spin[id]
  let x=sx*h,y=sy*h,z=sz*h
  if(sculpt){
    // Start with the original angular derivative at separation. Its free
    // drift eases into the bounded offbeat pose, not a continuous full turn.
    const clock=.12*(1-Math.exp(-h/.12))
    x=sx*clock;y=sy*clock;z=sz*clock
    const track=keys[id]
    if(h>track[0][0]){
      let lo=track[0],hi=lo
      for(let k=1;k<track.length;k++){
        hi=track[k]
        if(h<=hi[0])break
        lo=hi
      }
      const w=hi===lo?0:smooth((h-lo[0])/(hi[0]-lo[0]))
      x+=lo[1]+(hi[1]-lo[1])*w
      y+=lo[2]+(hi[2]-lo[2])*w
      z+=lo[3]+(hi[3]-lo[3])*w
    }
  }
  if(out===base)base=alias.copy(base)
  out.setFromEuler(euler.set(x,y,z,'XYZ')).premultiply(base)
  if(!sculpt||id!==0||h<=.21)return out
  // Pitch the visible nose about a WORLD horizontal axis, not the
  // airframe right axis: that would lift it in a banked/inverted shot.
  // Do not pull an already steeply falling nose back toward the horizon.
  nose.set(0,0,-1).applyQuaternion(out)
  const across=Math.hypot(nose.x,nose.z)
  const elevation=Math.atan2(nose.y,across)
  const target=-.35-.57*(1-Math.exp(-1.40*(h-.21)))
  const onset=smooth(Math.min(1,(h-.21)/.38))
  // Exact vertical is degenerate and has no stable heading. Fade the
  // extra correction at this pole; extreme angles are otherwise bounded.
  const heading=smooth(Math.min(1,across/.115))
  const pitch=Math.max(-1.84,Math.min(0,target-elevation))*onset*heading
  if(pitch<0)out.premultiply(turn.setFromAxisAngle(axis.set(-nose.z,0,nose.x).divideScalar(across),pitch))
  return out
}

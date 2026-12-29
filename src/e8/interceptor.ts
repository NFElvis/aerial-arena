import {clamp,type Action,type VisibleObservation} from '../core.ts'

// Keep the existing pilot's aim, safety manoeuvres and weapon decisions.
// Both skill levels fly the same delta. Speeds below are m/s.
export function intercept(o:VisibleObservation,_skill:'hunter'|'ace',action:Action,trial=false):Action{
  const {self:a,other:b,target:r}=o
  if(!o.visible||a.jet!=='volt'||!a.realistic||!a.pack||
     a.returnTurn||a.returnDive||a.lowAssist||a.stalled||a.engine>.55||a.wing>.5||
     action.leg==='split'||action.leg==='pass'||o.obstacleAhead||o.edge<1300||
     Math.min(o.clearance,a.y-o.terrainAhead,a.y-(o.terrainFan?.center.near??0))<350+2*Math.max(0,-a.vy)||
     a.y+Math.max(0,a.vy)*3>3800)return action
  const alignment=(a.vx*b.vx+a.vz*b.vz+a.vy*b.vy)/Math.max(1,a.speed*b.speed)
  const bearing=Math.abs(r.right)
  // Keep the normal closure brake when tucked in behind a slower target.
  if(r.range<790&&alignment>.3&&bearing<.85)return action
  // Build speed on an intercept, then let the wing trade it for angle.
  // Re-light only with a useful reserve. Raising the cut-off after ignition
  // avoids cycling the burner at the decision frequency.
  const straight=bearing<.52&&r.range>1660
  // The straight-line experiment is preserved in the comparison tool.
  // In a close turning fight trim to the corner speed instead of trying
  // to hold the high intercept speed, and avoid continuous burner use.
  const spacing=action.leg==='open'||action.leg==='reverse'||action.leg==='space'
  if(!trial&&!straight&&(!spacing||r.range<900))return action
  // Pull back into the useful corner-speed band before the merge. In a
  // separation leg, keep the fleet pilot's energy budget and braking.
  const sprint=straight&&(trial||r.range>3000||alignment>.14)
  const target=straight?260:219
  const thrust=trial||sprint?Math.max(action.thrust??0,Math.min(1,.72+.028*(target-a.speed))):action.thrust
  const relight=(trial||sprint)&&a.speed<(straight?243:192)+(a.boosting?12:0)&&a.boost>(a.boosting?0:26)
  const boost=action.boost||relight
  // A generic spacing leg sometimes restarts several times, even with
  // the target in front. Use the existing short rejoin state and fly
  // back into the intercept while there is speed and room to finish it.
  if(spacing&&!o.incoming&&r.range>260&&a.speed>165&&bearing<(trial?1.83:1.22)){
    return {...action,thrust,boost,flaps:false,right:clamp(r.right*1.8),
      up:clamp(((b.y-a.y)*.00052-a.pitch)*1.7,-.63,.73),
      leg:'settle',legEnd:o.time+.34,restUntil:o.time+8}
  }
  if(!sprint&&!trial||thrust===action.thrust&&boost===action.boost&&!action.flaps)return action
  return {...action,thrust,boost,flaps:false}
}

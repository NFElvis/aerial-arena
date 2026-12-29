import {Vector3} from 'three'
import {HZ,clamp,orientation,type Match,type Plane,type Slot} from './core.ts'
import {muzzle} from './gunMount.ts'
import type {Gun} from './catalog.ts'

type Smoke={add(p:Vector3,size:number,r:number,g:number,b:number,a:number):void}
const plume={
  stream:{life:.41,puffs:4,spread:1.51,alpha:.245},
  classic:{life:.22,puffs:3,spread:.91,alpha:.142},
  heavy:{life:.47,puffs:6,spread:1.63,alpha:.24},
  pod:{life:.16,puffs:2,spread:.64,alpha:.12},
  burst:{life:.23,puffs:3,spread:.93,alpha:.144}
}

// Read the loadout and the main/wing counters on the departure frame.
// Changing the view or firing the pods never shifts the main tracer belt.
export function beltIndex(a:Plane|undefined,gun:Gun,born:number){
  if(!a)return born+1
  const pods=a.podShots??0
  return gun==='pod'?Math.ceil((a.gun==='pod'?a.shots:pods)/2):a.shots-pods
}

// Powder gas inherits the jet's velocity, then rapidly slows into the
// slipstream. Reconstruct at most the last 28 frames, without a timer or
// a particle store that might leak across a replay cut.
export function drawGunSmoke(fog:Smoke,s:Match,history:Match[],id:Slot,since:number,
  eye:Vector3,px:number,exposure:number,renderTick=s.tick){
  const shooter=s.p[id]
  if(!shooter.shots||shooter.gun==='laser'&&!shooter.podShots)return
  if(history[s.tick-29]?.p[id].shots===shooter.shots)return
  const p=new Vector3(),draft=new Vector3(),eddies=new Vector3()
  for(let back=0;back<=28&&s.tick-back>=since;back++){
    const frame=back?history[s.tick-back]:s
    if(!frame||frame.tick!==s.tick-back)break
    const old=frame.p[id]
    if(old.respawned)break
    if(!old.flash&&!old.podFlash)continue
    const age=Math.max(0,renderTick-frame.tick)/HZ
    for(const piece of frame.projectiles){
      if(piece.kind!=='bolt'||piece.born!==frame.tick||piece.owner!==id)continue
      const gun=piece.gun??old.gun
      if(gun==='laser')continue
      const spec=plume[gun],u=age/spec.life
      if(u>=1)continue
      const tip=muzzle(old,piece.lane,gun),q=orientation(old)
      const vel=draft.set(old.vx,old.vy,old.vz)
      const seed=piece.id*1.783
      for(let j=0;j<spec.puffs;j++){
        const phase=seed+j*2.4,drag=4.7+2.6*j
        const t=(1-Math.exp(-age*drag))/drag
        const roll=phase+u*1.2,width=spec.spread*(.095+u*.97)
        const side=gun==='heavy'&&j<2?(j?1:-1)*(.25+u*1.1):0
        eddies.set(Math.cos(roll)*width+side,Math.sin(roll)*width,
          -spec.spread*(.19+j*.094+7*t)).applyQuaternion(q)
        p.copy(tip).add(eddies).addScaledVector(vel,t)
        p.y+=age*.85
        const distance=p.distanceTo(eye),pixel=distance/px
        if(distance<5||pixel>1)continue
        const opacity=spec.alpha*(1-u)**1.45*(1-.82*exposure)*clamp((distance-5)/13,0,1)
        const size=spec.spread*(.64+3.95*u+.16*Math.cos(phase))
        // Near-camera smoke never fills the forward sight. At long range
        // leave the flash visible without a second opaque silhouette.
        const grey=.19+.24*u+.065*Math.cos(phase)
        fog.add(p,Math.min(size,pixel*76),grey,grey+.016,grey+.025,opacity)
      }
    }
  }
}

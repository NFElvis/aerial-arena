import {sharedTrack} from './sharedTrack15b.ts'
import {inherit,coast} from './departure.ts'
import {since} from './rules.ts'
import {Vector3} from 'three'
import {fire,sweepScene} from 'arena:e8'
import {pursue,resolveRound} from 'arena:raid-guidance'
import {capturePose,sweepHull,frameOf,type Contact} from '../projectiles.ts'
import {illuminate} from 'arena:raid-beam'
import {trace,hitRadius} from './hitProfile.ts'
import {XF_Muzzle,XF_Racks,XF_Special} from './aceModelLayout.ts'
import {X39_Muzzle,X39_Racks,X39_Special} from './aceModel39Layout.ts'
import {X01_Muzzle,X01_Racks,X01_Special} from './aceModel01Layout.ts'
import {friendly,aceZones,relicZones} from './mission.ts'
import {cloudClarity} from '../weather.ts'
import {sightRange} from '../sight.ts'
import {strikeZone} from './zones.ts'
import {grazePoints,novaRadius,guns,missiles} from '../e8/weapons.ts'
import {partName,applyWear,type Component} from '../damage.ts'
import {respondToImpact} from '../impactResponse.ts'
import {muzzle} from '../gunMount.ts'
import {pair,type World} from './physicsPilot.ts'
import {crossfireStatus} from './crossfire.ts'
import {heatPanel} from './thermal.ts'
import {armor,tuneRound} from './ace.ts'
import {weapons} from './arsenal.ts'
import {shoulderFire} from './shoulder.ts'
import {relicWeapons,detonate} from './relicWeapons.ts'
import type {RaidRound,RaidEvent} from './types.ts'

type Pose=ReturnType<typeof capturePose>
type Collision={target:number,splash:boolean,body:ReturnType<typeof sweepHull>}
const point=(p:{x:number,y:number,z:number})=>new Vector3(p.x,p.y,p.z)

function next(s:World,q:RaidRound,from:Vector3){
  const dir=new Vector3(q.dx,q.dy,q.dz)
  if(q.kind==='bolt'){
    const d=Math.min(q.remaining,q.pace)
    q.remaining-=d
    return from.clone().addScaledVector(dir,d)
  }
  q.remaining--
  const b=s.p[q.target]
  if(!b.life&&!q.passed){q.passed=true;q.remaining=Math.min(q.remaining,12)}
  if(Math.abs(b.lift)+Math.abs(b.rudder)+(b.manual?0:Math.abs(b.turn))>.001)q.steered=true
  if(q.ignite&&s.tick-q.born<=q.ignite)return coast(q,from,dir,s.tick-q.born)
  let savedFlareAge:number|undefined
  if(since(s.config.rules,10)&&q.kind==='chaser'&&q.target===0&&b.relic&&!q.lured&&b.flareAge<.25&&b.flareDir){
    const dx=q.x-b.x,dy=q.y-b.y,dz=q.z-b.z,dM=Math.hypot(dx,dy,dz)
    if(dM>1){
      const [fx,fy,fz]=b.flareDir
      if((dx*fx+dy*fy+dz*fz)/dM<.5){
        savedFlareAge=b.flareAge
        b.flareAge=1
      }
    }
  }
  const to=pursue(s,q,from,dir),d=to.distanceTo(point(b))
  if(savedFlareAge!==undefined)b.flareAge=savedFlareAge
  if(!q.passed&&!(q.overShoulder&&s.tick-q.born<86)&&d>q.closest+2&&(q.closest<90||
    s.tick-q.born>8&&to.clone().sub(from).dot(point(b).sub(to))<0)){
    q.passed=true;q.remaining=Math.min(q.remaining,12)
  }
  q.closest=Math.min(q.closest,d)
  return to
}

// The earliest contact wins, even if that hull was not the selected target.
// Proximity fuses only consider their designated opponent; an intervening friendly
// can still catch the round directly. Terrain is tested before committing.
function firstHull(s:World,q:RaidRound,from:Vector3,to:Vector3,before:Pose[],now:Pose[]){
  const length=from.distanceTo(to)
  let first:Collision|undefined
  for(let j=0;j<s.p.length;j++){
    const b=s.p[j]
    const bound=(Math.max(hitRadius(b),q.kind==='chaser'?24:0)+length+(b.aceMark===2||b.profile?b.speed/60+.33:0))**2
    if(j===q.owner||!b.life||(b.x-to.x)**2+(b.y-to.y)**2+(b.z-to.z)**2>bound)continue
    const body=trace(b,from,to,before[j],now[j],q.special==='lance'?.38:q.kind==='bolt'?.1:.33)
    let splash=false
    const radius=q.special==='salvo'?16:q.special==='lance'?9:q.card==='nova'?novaRadius:q.card==='twin'&&s.p[q.owner].zf?(s.config.boss==='elite'?15:11):0
    if(!body.hit&&j===q.target&&radius){
      const start=from.clone().sub(point(before[j]))
      const delta=to.clone().sub(point(b)).sub(start)
      const t=Math.max(0,-start.dot(delta)/Math.max(1e-9,delta.lengthSq()))
      if(t<=1&&start.addScaledVector(delta,t).lengthSq()<=radius**2){
        const center=point(before[j]).lerp(point(b),t)
        if(!sweepScene(from.clone().lerp(to,t),center,b.map,1)){
          splash=true;body.time=t;body.hit='body'
        }
      }
    }
    if(body.hit&&(!first||body.time<first.body.time))first={body,splash,target:j}
  }
  return first
}

function advance(s:World,before:Pose[],now:Pose[]){
  const survivors:RaidRound[]=[]
  for(const a of s.p){a.nearest=-1;a.flight=0;a.tagged=false;a.diverted=false}
  for(const q of s.projectiles){
    const length=since(s.config.rules,3)&&q.kind==='bolt'?Math.min(q.remaining,q.pace):undefined
    const a=s.p[q.owner],from=point(q),to=next(s,q,from)
    const fuse=since(s.config.rules,6)&&q.special==='fence'
    const hit=fuse?undefined:firstHull(s,q,from,to,before,now),h=hit?.body
    const scene=sweepScene(from,to,a.map,Math.min(1,h?.time??1),length)
    const surface=scene?.surface??h?.hit
    if(!surface&&q.special==='fence'&&q.pop!==undefined&&s.tick>=q.pop){
      detonate(s,q,q.burst?new Vector3(...q.burst):to);continue
    }
    const touched=!!hit&&!scene
    const splash=touched&&!!hit?.splash
    if(surface){
      const pos=from.clone().lerp(to,scene?.time??h!.time)
      const part:Component|undefined=!touched?undefined:h!.hit==='wing'?(h!.side<0?'port':'starboard'):
        h!.hit==='tail'?'tail':!splash&&h!.powerBay?'engine':'hull'
      s.contacts.push({id:q.id,owner:q.owner,target:touched?hit!.target:-1,kind:q.kind,
        gun:q.gun,card:q.card,beat:q.beat,surface,splash,side:touched?h!.side:0,...(q.special?{special:q.special}:{}),
        x:pos.x,y:pos.y,z:pos.z,fromX:from.x,fromY:from.y,fromZ:from.z,
        ...(part?{part,power:splash?(q.card==='twin'||q.special?Math.round(q.power*.53):grazePoints):q.power,
          ...(!splash?{lx:h!.lx,ly:h!.ly,lz:h!.lz}:{})}:{})})
    }
    if(!surface&&q.remaining>0){
      q.x=to.x;q.y=to.y;q.z=to.z
      survivors.push(q)
      if(q.kind==='chaser'){
        a.flight=Math.max(a.flight,q.remaining)
        if(!q.passed){
          const distance=to.distanceTo(point(s.p[q.target]))
          a.nearest=a.nearest<0?distance:Math.min(distance,a.nearest)
        }
      }
    }else if(q.kind==='chaser'){
      resolveRound(s,q,touched&&hit!.target===q.target,splash,!!scene,to.distanceTo(point(s.p[q.target])))
    }else if(touched){a.hits++;a.tagged=true}
  }
  s.projectiles=survivors
  for(const a of s.p)a.diverted=!!a.flight&&a.nearest<0
}

// E8's beam resolves instantaneous exposure, heat and fractional dose. Give
// the emitter the nearest intersected aircraft, independent of lock-on.
function beam(s:World,i:number,now:Pose[]){
  const a=s.p[i],c=s.actions[i]
  let id=s.target[i],time=Infinity
  if(c.fire&&!a.overheat){
    const origin=muzzle(a,-1,'laser')
    const end=origin.clone().addScaledVector(new Vector3(0,0,-1).applyQuaternion(frameOf(a)),guns.laser.range)
    for(let j=0;j<s.p.length;j++)if(i!==j&&s.p[j].life){
      const h=trace(s.p[j],origin,end,now[j],now[j],.045)
      if(h.hit&&h.time<time){id=j;time=h.time}
    }
  }
  const v=pair(s,i,id)
  // The boss can be in clear air to one shooter and hidden to another.
  // A crossing friendly has its own line of sight, independent of both locks.
  const prior=a.clouded
  if(since(s.config.rules,2)&&c.fire){
    const clouded=s.network&&friendly(s,i,id)?cloudClarity(a.map,a,s.p[id],s.tick/60,sightRange)<.02:s.network?.lines[i][id].clouded??(i&&id?cloudClarity(a.map,a,s.p[id],s.tick/60,sightRange)<.02:s.tracks[i||id].clouded)
    a.clouded=clouded
    if(v.p[1].clouded!==clouded)v.p[1]={...v.p[1],clouded}
  }
  illuminate(v,0,c,{gun:0,heavy:0,port:0,starboard:0,body:0,tail:0,engine:0},sweepScene)
  a.clouded=prior
  const hit=v.contacts[0]
  if(hit){
    s.contacts.push({...hit,id:s.tick*(s.network?128:64)+i*16,owner:i,target:hit.part?id:-1})
  }
}

function shoot(s:World,i:number){
  const target=s.target[i],v=pair(s,i,target)
  const a=s.p[i],b=s.p[target]
  // Visibility of the boss can differ across the team's lines of sight.
  const wasClouded=b.clouded
  b.clouded=s.network?.lines[i][target].clouded??s.tracks[i||target].clouded
  if(!b.life){a.lock=0;v.free=true}
  const oldLock=a.lock
  fire(v,0,s.actions[i])
  if(a.tactical15&&a.lock>oldLock&&a.lock<missiles[a.missile].lock)
    a.lock=Math.min(missiles[a.missile].lock,a.lock+sharedTrack(s,i))
  b.clouded=wasClouded
  for(const piece of v.projectiles){
    const q:RaidRound={...piece,id:s.tick*(s.network?128:64)+i*16+piece.id%16,owner:i,target}
    tuneRound(s,q)
    inherit(q,a)
    if(a.aceMark===2){
      const station=q.kind==='bolt'?(a.relic?X01_Muzzle:a.duel?X39_Muzzle:XF_Muzzle):q.special==='frost'?
        (a.relic?X01_Special:a.duel?X39_Special:XF_Special)[(q.beat??1)-1]:(a.relic?X01_Racks:a.duel?X39_Racks:XF_Racks)[q.lane]
      const p=new Vector3(...station).applyQuaternion(frameOf(a)).add(point(a))
      q.x=p.x;q.y=p.y;q.z=p.z
      if(q.kind==='chaser')q.closest=p.distanceTo(point(b))
    }
    s.projectiles.push(q)
    if(q.card&&q.beat===1)s.events.push({type:'launch',tick:s.tick,actor:i,target,
      detail:q.special==='frost'?'霜刃':missiles[q.card].name,value:missiles[q.card].cost,...(q.special?{weapon:q.special}:{})})
  }
}

function resolve(s:World){
  if(!s.contacts.length)return
  const parts:Partial<Record<Component,number>>[]=s.p.map(()=>({}))
  const hp=s.p.map(a=>a.life),groups:Contact[][]=s.p.map(()=>[])
  for(const h of s.contacts){
    const {target:j,owner:i,part,power}=h
    if(!part||!power||j<0)continue
    const r10=since(s.config.rules,10)&&j===0&&s.p[0].relic&&i>0
    const vent=s.p[j].relic&&s.p[j].vent&&(part==='engine'||part==='hull')
    // Direct engine hits reach the exposed turbine. The opening in the
    // spine reveals radiator fins, not the entire length of the fuselage.
    // A glancing splash still hits the outer plating.
    // The beam integrates fractional exposure before hits. Do not round
    // every one-point heat tick up to half a point on the reinforced skin.
    const heating=since(s.config.rules,9)&&j===0&&s.p[0].relic&&h.gun==='laser'
    const dose=heating?heatPanel(s.p[0],s.tick,part,h.lx??0,h.lz??0,power):1
    const skin=armor(s,j,vent?power:power*dose,heating)
    const exposed=!vent?0:!since(s.config.rules,7)?1:h.splash?0:part==='engine'?1:.55
    const v=h.power=Math.min(hp[j],exposed===1?power:skin+Math.round(4*(power-skin)*exposed)/4)
    if(v<=0)continue
    hp[j]-=v
    const hit=parts[j]
    hit[part]=(hit[part]??0)+v
    const a=s.p[i],b=s.p[j]
    if(friendly(s,i,j))s.friendly[i]+=v
    else s.damage[i]+=v
    b.hitAge=0;b.impact=h.kind==='chaser'?2:1
    a.scoreAge=0;a.scoreKind=hp[j]<=35&&hp[j]+v>35?3:b.impact
    if(h.kind==='bolt')a.feedback=undefined
    groups[j].push({...h,owner:0})
    const event:RaidEvent&{weapon?:string}={tick:s.tick,type:'hit',actor:i,target:j,value:v,
      detail:partName[part],weapon:h.special??h.card??h.gun}
    s.events.push(event)
    if(r10&&!h.splash){
      const cf=crossfireStatus(s,i)
      if(cf.active&&s.tick-(b.flankTick??-999)>=60){
        b.flankTick=s.tick
        s.events.push({tick:s.tick,type:'flank',actor:i,target:0,value:cf.angle,detail:cf.angle+'°'})
      }
    }
    if(r10&&b.arsenal&&b.arsenal.fired===0&&(b.arsenal.kind==='lance'||b.arsenal.kind==='salvo')){
      const keyHit=part==='engine'||(part==='hull'&&(h.lz??0)< -5)
      if(i!==b.arsenal.target||keyHit){
        const sup=v*(h.splash?.4:1)*(keyHit?1:.6)
        b.arsenal.suppress=(b.arsenal.suppress??0)+sup
        const limit=b.arsenal.kind==='lance'?(s.config.boss==='elite'?5.5:4.5):(s.config.boss==='elite'?5:4)
        if(b.arsenal.suppress>=limit){
          const kindName=b.arsenal.kind==='lance'?'贯星':'赤潮'
          s.events.push({type:'burst',tick:s.tick,actor:i,target:0,weapon:'interrupt',detail:'协同打断·'+kindName})
          b.vent=Math.max(b.vent??0,s.config.boss==='elite'?96:114)
          b.ventStart=s.tick
          if(b.powerUnit)b.powerUnit.ready=Math.max(b.powerUnit.ready,s.tick+135)
          b.moduleStun=Math.max(b.moduleStun??0,30)
          b.rollVelocity+=(h.side||1)*.55
          b.pitchVelocity-=.22
          delete b.arsenal
        }
      }
    }
    if(hp[j]<=0)s.events.push({...event,type:'kill',value:undefined})
  }
  // Impacts are simultaneous. A killing shot does not erase another
  // barrel's release or remove a missile that was already in the air.
  groups.forEach((hits,i)=>{
    if(!hits.length)return
    const a=s.p[i]
    if(a.aceMark===2&&a.modules){
      const r10Mod=since(s.config.rules,10)&&i===0&&a.relic
      const zoneSpec=a.relic?relicZones:aceZones
      for(const h of hits){
        if(!h.part||!h.power)continue
        const key=h.part==='engine'?'vector':h.part==='tail'?'control':h.part==='hull'&&h.lz!==undefined&&h.lz< -5?'radar':null
        if(!key)continue
        const result=strikeZone(zoneSpec,a.modules,key,h.power)
        if(result.disabledNow){
          s.events.push({type:'module',actor:i,target:i,tick:s.tick,weapon:key,
            detail:({vector:'喷口作动器',control:'尾舵',radar:'测距雷达'})[key]+'失效'})
          if(r10Mod){
            a.moduleStun=Math.max(a.moduleStun??0,36)
            if(key==='radar'){a.pitchVelocity-=.28;a.yawVelocity+=(h.side||1)*.24}
            else if(key==='vector'){a.rollVelocity+=(h.side||1)*.72;a.pitchVelocity+=.25}
            else{a.yawVelocity+=(h.side||1)*.45;a.rollVelocity+=(h.side||1)*.58}
          }
        }
      }
    }
    applyWear(s.p[i],parts[i])
    respondToImpact(s.p[i],0,hits)
  })
}

export function combat(s:World,active:number[],before:Pose[]){
  const now=before.length||active.some(i=>s.p[i].gun==='laser')?s.p.map(capturePose):[]
  advance(s,before,now)
  if(since(s.config.rules,8)&&s.p[0].relic)shoulderFire(s)
  if(s.p[0].relic)relicWeapons(s)
  else if(s.p[0].duel)weapons(s)
  for(const i of active)if(s.p[i].life){
    if(s.p[i].gun==='laser')beam(s,i,now)
    shoot(s,i)
  }
  resolve(s)
}

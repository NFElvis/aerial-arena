import {eject} from './departure.ts'
import {since} from './rules.ts'
import {Vector3 as V} from 'three'
import {ahead,position,skyDist,clamp} from '../core.ts'
import {inSight} from '../sight.ts'
import {frameOf} from '../projectiles.ts'
import {sweepScene} from 'arena:e8'
import {X01_Muzzle,X01_Salvo,X01_Fence} from './aceModel01Layout.ts'
import {fixFence,burstFlight,burstRadius} from './escape.ts'
import type {Raid,RaidPlane,Arsenal,Aim,RaidRound} from './types.ts'

const xyz=(v:V):Aim=>[v.x,v.y,v.z]
const at=(p:RaidPlane,station:Aim)=>new V(...station).applyQuaternion(frameOf(p)).add(p)
const speed=142,reach=5520
const size=66
export const fenceLane=[0,-1,1,-2,2]
const names={fence:'断层空爆弹',lance:'贯星电磁炮',salvo:'赤潮齐射'}
type NewKind=keyof typeof names
const visible=(a:RaidPlane,p:RaidPlane)=>p.life>0&&inSight({...a,clouded:p.clouded},p)
const hard=(s:Raid)=>s.config.boss==='elite'
// Aim stops following before launch. Keep the same clock on the pilot's HUD.
const modern=(s:Raid)=>since(s.config.rules,5)
export const commitTicks=(s:Raid)=>s.p[0].drive?(hard(s)?52:64):modern(s)?(hard(s)?32:38):hard(s)?43:56

// R7. The barrel vents for a fixed thermal cycle after discharge. A fast
// airstream helps the radiator and damaged cooling hardware slows it down.
// No target state, input, distance after release or camera enters this clock.
export function coolingTicks(speed:number,wear:number,elite:boolean){
  return Math.round(clamp(182+(190-speed)*.22+clamp(wear,0,1)*37-(elite?22:0),139,207))
}

// R4. A firing run has a declared wind-up, a committed line, then recoil.
// Acquisition only reads the same visible pose that a player can see.
// Weapon entry is disabled while the new wing spars are still in motion.
function select(s:Raid){
  const a=s.p[0],bank=a.powerUnit!,final=a.stage===3
  const duel=since(s.config.rules,7)
  if(a.drive&&(a.tactics?.mode??0)>=15)return
  if(s.phase?.six&&s.phase.six.action!=='break'||a.shoulder?.locking||a.tactics?.mode===13||a.stage===1||s.tick<bank.ready||s.tick%6||a.arsenal||a.talonBurst)return
  let best=-1
  for(const [i,p] of s.p.entries()){
    if(!i||!visible(a,p))continue
    const d=skyDist(a,p),ray=position(p).sub(a).normalize(),front=ahead(a).dot(ray)
    if(s.projectiles.some(q=>q.owner===0&&q.target===i&&q.kind==='chaser'&&!q.passed))continue
    const crossing=-ahead(p).dot(ray)
    const dash=modern(s)&&final
    // Keep the first firing run clear for the rail rather than launching a
    // fence while the wings are still deploying for the head-on intercept.
    const justOpened=since(s.config.rules,9)&&final&&s.tick-s.phase!.since<(a.inertial?490:345)&&bank.lance>0
    const closing=(a.vx-p.vx)*ray.x+(a.vy-p.vy)*ray.y+(a.vz-p.vz)*ray.z
    const ready=a.inertial?d>Math.max(456,108+closing*(a.drive?(hard(s)?1.35:1.68):1.18))&&d<2880&&front>.74&&crossing>.63&&closing>111:duel?d>Math.max(530,118+closing*1.24)&&d<2670&&front>.748&&crossing>.736&&closing>123:
      d>177+Math.max(0,closing)*1.20&&d<2810&&front>.749&&crossing>.757&&closing>128
    let kind:NewKind
    const separated=duel&&s.tick>bank.ready+208&&s.p.some((b,j)=>j>0&&j!==i&&visible(a,b)&&
      skyDist(a,b)<2700&&ahead(a).dot(position(b).sub(a).normalize())>.42)
    const volley=!final?((s.config.rules!=='R6'&&!duel)||bank.previous!=='salvo'||separated):
      dash&&s.p.length>2&&!a.run&&(bank.previous!=='salvo'||since(s.config.rules,9)&&hard(s)&&separated)
    const pursuit=since(s.config.rules,9)?!final&&front<-.25&&crossing>.88&&d>310&&d<1340:
      duel&&!final&&s.p.length>2&&bank.previous==='salvo'&&front<-.62&&crossing>.95&&d>375&&d<1020
    if(duel&&dash&&bank.lance>0&&ready)kind='lance'
    // A charging shot is worth more than a second layer of warning icons.
    // Keep the rail free while a viable head-on approach is forming.
    else if(duel&&dash&&bank.lance&&d>530&&d<2850&&front>.54&&crossing>.54&&closing>113)continue
    else if(justOpened)continue
    else if(volley&&bank.salvo>0&&!a.modules?.radar.disabled&&front>.17&&d>510&&d<3520){
      if(duel&&s.p.length>2&&a.lock>5&&i===s.target[0]&&front>.94&&d<1700&&!a.recycle)continue
      kind='salvo'
    }
    else if(dash&&bank.lance>0&&ready)kind='lance'
    else if(dash&&a.run&&(a.run.leg==='reverse'||a.run.leg==='attack'&&s.tick-a.run.since<115||a.run.leg==='extend'&&d>1370))continue
    else if(!dash&&final&&bank.lance>0&&d>340&&d<4570&&front>.80)kind='lance'
    else if((final||pursuit)&&bank.fence&&d>330&&d<2300&&!(since(s.config.rules,6)&&front>.86&&d<1230)&&
      (bank.previous!=='fence'||!bank.lance||s.tick>bank.ready+220)&&
      (!dash||bank.fence>=s.config.team.length||s.config.limit-s.tick<3420))kind='fence'
    else continue
    const alignment=duel&&kind==='lance'?front+.92*crossing-.00029*Math.abs(d-1420)+(i===a.run?.target ? .47 : 0):0
    const adaptive=since(s.config.rules,9)&&hard(s)&&s.p.length>2
    const exposure=adaptive?s.phase?.pursuit?.contacts[i]?.threat??0:0
    const score=front+exposure*.82+(kind==='lance'?2+.84*crossing:0)+(i===s.target[0]?.51:0)+(i===1&&!adaptive?.26:0)+alignment
    if(score<=best)continue
    best=score
    const sign=(s.config.seed+(bank.fence??0)+bank.lance)%2?1:-1
    const axis=new V().crossVectors(ray,new V(0,1,0))
    if(axis.lengthSq()<.001)axis.set(1,0,0)
    axis.normalize().multiplyScalar(sign);axis.y=sign*.42;axis.normalize()
    const charge=kind==='lance'?(a.drive?(hard(s)?78:98):dash?(hard(s)?64:74):hard(s)?76:94):kind==='salvo'?68:49
    a.arsenal={kind,age:0,target:i,side:sign,charge,duration:kind==='salvo'?49:kind==='lance'?22:28,
      origin:xyz(position(a)),end:xyz(position(p)),axis:xyz(axis),velocity:[p.vx,p.vy,p.vz],aim:xyz(position(p)),fired:0}
  }
  const r=a.arsenal as Arsenal|undefined
  // Split the same six rails across a formation. Never turn one volley
  // into a six-round stack on the lead jet while wingmen are in arc.
  if(r?.kind==='salvo'&&since(s.config.rules,6)&&s.p.length>2){
    const ids=[r.target]
    for(let id=1;id<s.p.length;id++){
      const p=s.p[id],d=skyDist(a,p)
      if(id!==r.target&&visible(a,p)&&d>545&&d<3100&&ahead(a).dot(position(p).sub(a).normalize())>(since(s.config.rules,8)?.17:.4)&&
        !(duel&&id===s.target[0]&&a.lock>5&&!a.recycle&&d<1700)&&
        (!duel||!s.projectiles.some(q=>q.owner===0&&q.target===id&&q.kind==='chaser'&&!q.passed)))ids.push(id)
    }
    // One pass per side of the bay. Keep the second half on its rails
    // while the first group forces a break. It must still have sight
    // and a valid firing arc at the moment of release.
    if(ids.length>1&&since(s.config.rules,8)){
      r.charge=48
      r.duration=76
    }
    if(ids.length>1)r.spread=Array.from({length:6},(_,i)=>{
      const id=ids[i%ids.length]
      return {id,offset:0,aim:xyz(position(s.p[id]))}
    })
  }
  if(r&&a.interceptor&&r.kind==='fence'&&s.p.length>2&&!a.modules?.radar.disabled){
    // Mount the same five tubes, but pair the outboard shells against
    // exposed wingmen. Concentration is the price for splitting the salvo.
    const others=s.p.map((p,i)=>({p,i})).filter(({p,i})=>i&&i!==r.target&&visible(a,p)&&
      skyDist(a,p)<2400&&skyDist(a,p)>305&&!s.projectiles.some(q=>q.target===i&&q.owner===0&&q.kind==='chaser'&&!q.passed))
    if(others.length){
      const second=others[0].i,third=others[1]?.i
      const ids=third?[r.target,second,third,second,third]:[r.target,r.target,r.target,second,second]
      r.spread=ids.map((id,j)=>({id,aim:xyz(position(s.p[id])),offset:(third?[0,0,0,-1,1]:[0,-1,1,0,-1])[j]}))
    }
  }
  if(r?.kind==='fence'&&since(s.config.rules,6))fixFence(s,r,fenceLane)
  if(r?.kind==='salvo'&&a.inertial)r.charge=hard(s)?91:114
  if(r)s.events.push({type:'warning',tick:s.tick,actor:0,target:r.target,weapon:r.kind,value:r.charge,
    detail:r.kind==='lance'?'电磁炮充能':r.kind==='fence'?'断层布设':'赤潮开舱'})
}

function fire(s:Raid,r:Arsenal){
  const a=s.p[0],rail=r.fired,kind=r.kind as NewKind
  const point=r.spread?.[rail],target=point?.id??r.target,b=s.p[target]
  const origin=at(a,kind==='lance'?X01_Muzzle:kind==='salvo'?X01_Salvo[rail]:X01_Fence[rail])
  const aim=new V(...(point?.aim??r.aim))
  const salvo=kind==='salvo',fence=kind==='fence'
  const lateral=rail%2?1:-1
  const fixed=fence&&since(s.config.rules,6)
  if(fence&&!fixed)aim.addScaledVector(new V(...r.axis),(point?.offset??fenceLane[rail])*101)
  // The new screen buys time to set up a crossing pass. Lead the next
  // conventional salvo with the visible track, rather than walking the
  // timed airburst onto a player who already reacted to the warning.
  const lead=salvo&&since(s.config.rules,6)
  if(lead){
    if(point&&target!==r.target&&(!visible(a,b)||ahead(a).dot(aim.clone().sub(origin).normalize())<-.04)){r.fired++;return}
    if(a.inertial){
      const plan=r.railPlan?.[target]
      const v=plan?new V(...plan.velocity):new V(b.vx,b.vy,b.vz)
      const observation=plan?new V(...plan.position).addScaledVector(v,(r.age-18)/60):aim.clone()
      for(let n=0;n<3;n++){
        const transit=.79+origin.distanceTo(aim)/950
        aim.copy(observation).addScaledVector(v,Math.min(3.8,transit))
      }
    }else aim.addScaledVector(new V(b.vx,b.vy,b.vz),clamp(origin.distanceTo(aim)/670,.21,1.12))
  }
  const ray=aim.clone().sub(origin)
  const d=ray.length()
  ray.normalize()
  if(salvo){
    const fan=new V(lateral*(.33-.045*(rail>>1)),[.19,.36,.04][rail>>1],0).applyQuaternion(frameOf(a))
    const width=a.inertial?.09:r.spread&&since(s.config.rules,8)?(rail<3?.29:.11):r.spread ? .34 : since(s.config.rules,7)?(s.p.length>2?(since(s.config.rules,8)?.21:.51):.85):.51
    ray.addScaledVector(fan,lead?width:1).normalize()
  }
  // Staggered canisters share a burst time. Once released they fly on
  // straight segments. The pilot can cross the marked volume before it fires.
  const delay=(fixed?(r.fuse??burstFlight):a.interceptor?79:96)-(r.age-r.charge)
  const q:RaidRound={owner:0,target,id:-(s.tick*8+1),born:s.tick,lane:rail,rail,
    x:origin.x,y:origin.y,z:origin.z,dx:ray.x,dy:ray.y,dz:ray.z,kind:salvo?'chaser':'bolt',
    special:kind,power:a.interceptor?(salvo?18:fence?(hard(s)?46:s.p.length>2?40:30):(hard(s)?79:66)):salvo?(hard(s)?13:10):fence?(hard(s)?31:24):hard(s)?67:51,
    pace:salvo?5.4:fence?d/delay:speed,remaining:salvo?267:fence?d+1:reach,
    lured:false,steered:false,closest:origin.distanceTo(position(b)),
    ...(salvo?{card:'standard' as const,beat:1,modern:true}:{gun:'heavy' as const}),
    ...(fence?{pop:s.tick+delay,burst:xyz(aim),radius:fixed?(r.radius??burstRadius):size}:{})}
  if(salvo&&a.inertial)eject(q,a,hard(s))
  s.projectiles.push(q)
  if(since(s.config.rules,7)&&salvo){
    // A lone contact draws a short pair off each wing instead of the
    // full six-round anti-formation fan. A split volley still has six.
    if(!r.spread&&s.p.length===2)q.power=hard(s)?17:14
    else if(since(s.config.rules,8))q.power=r.spread?(hard(s)?34:29):(hard(s)?26:24)
    else q.power=hard(s)?26:23
    if(a.inertial)q.power=Math.min(q.power,hard(s)?23:20)
  }
  if(!r.fired){
    const bank=a.powerUnit!
    if(kind==='lance'){
      a.vent=since(s.config.rules,7)?coolingTicks(a.speed,a.engine,hard(s)):a.interceptor?(hard(s)?68:89):hard(s)?92:144
      if(since(s.config.rules,7))a.ventStart=s.tick
    }
    bank[kind]=(bank[kind]??1)-1;bank.previous=kind
    s.events.push({tick:s.tick,type:'launch',actor:0,target:r.target,weapon:kind,detail:names[kind]})
  }
  r.fired++
}

export function relicWeapons(s:Raid){
  const a=s.p[0],bank=a.powerUnit
  if(!a.life||!bank)return
  if(a.vent)a.vent--
  if(a.arsenal)a.arsenal.age++
  else select(s)
  const r=a.arsenal
  if(!r)return
  const p=s.p[r.target],dt=r.age-r.charge,kind=r.kind
  const abort=(reason:string)=>{
    if(!r.fired)s.events.push({tick:s.tick,type:'burst',actor:0,target:r.target,weapon:'abort',detail:reason})
    bank.ready=s.tick+(r.fired?(modern(s)?(hard(s)?151:178):hard(s)?287:355):85)
    if(since(s.config.rules,7)&&kind==='lance')bank.ready=Math.max(bank.ready,s.tick+(a.vent??0))
    delete a.arsenal
  }
  if(dt>=r.duration||!p.life){abort('脱离射界');return}
  if(kind==='salvo'&&a.modules?.radar.disabled){abort('雷达损毁');return}
  if(kind==='salvo'&&a.inertial&&r.age===18){
    // The six launch tubes share one programming cycle. A turn after
    // that cycle must be recovered by the individual missile, not a
    // fresh launch solution during the second wave.
    r.railPlan={}
    for(const id of [r.target,...(r.spread??[]).map(x=>x.id)]){
      const b=s.p[id]
      if(b.life&&visible(a,b))r.railPlan[id]={position:xyz(position(b)),velocity:[b.vx,b.vy,b.vz]}
    }
  }
  const o=at(a,kind==='lance'?X01_Muzzle:kind==='salvo'?X01_Salvo[0]:X01_Fence[0])
  r.origin=xyz(o)
  const transit=kind==='lance'?o.distanceTo(position(p))/speed:kind==='fence'?(a.interceptor?79:96):0
  const freeze=kind==='lance'?commitTicks(s):kind==='fence'?13:0
  if((dt<=-freeze||kind==='salvo')&&!(since(s.config.rules,6)&&kind==='fence')){
    if(!visible(a,p)){abort('目标脱离视线');return}
    const dv=new V(p.vx,p.vy,p.vz).sub(new V(...r.velocity))
    r.velocity=[p.vx,p.vy,p.vz]
    r.aim=xyz(position(p).addScaledVector(new V(...r.velocity),(transit+Math.max(-dt,0))/60))
    if(r.spread)for(const x of r.spread){
      const plane=s.p[x.id]
      if(visible(a,plane))x.aim=kind==='salvo'?xyz(position(plane)):xyz(position(plane).addScaledVector(new V(plane.vx,plane.vy,plane.vz),(transit-dt)/60))
    }
    if(a.interceptor&&kind==='lance'&&!a.modules?.radar.disabled){
      // Use observed curvature, capped to a fraction of the coast interval.
      // The fixed solution still cannot follow a reversal after commitment.
      const coast=(transit+Math.max(-dt,0))/60
      r.aim=xyz(new V(...r.aim).add(dv.multiplyScalar(10*coast*coast).clampLength(0,13)))
    }
  }
  const dir=new V(...r.aim).sub(o).normalize()
  if(kind==='lance'){
    if(!r.fired&&dir.dot(ahead(a))<(a.interceptor&&dt< -24?.48:.64)){abort('炮口失去射界');return}
    const end=o.clone().addScaledVector(dir,reach),scene=sweepScene(o,end,a.map,1,reach)
    r.end=xyz(scene?end.lerpVectors(o,end,scene.time):end)
    if(dt===0)fire(s,r)
  }else if(kind==='salvo'){
    if(dir.dot(ahead(a))<-.04){abort('弹舱失去射界');return}
    const group=since(s.config.rules,7)&&!r.spread?4:6
    const split=since(s.config.rules,8)&&r.spread
    const release=split?dt===r.fired*7+(r.fired>=3?29:0):dt>=0&&dt%7===0
    if(release&&r.fired<group)fire(s,r)
  }else if(dt>=0&&dt%4===0&&r.fired<5)fire(s,r)
}

export function detonate(s:Raid,q:RaidRound,at:V){
  const radius=q.radius??size
  const center={id:q.id,owner:q.owner,kind:'bolt' as const,gun:'heavy' as const,special:'fence' as const,
    surface:'body' as const,side:0,x:at.x,y:at.y,z:at.z,fromX:q.x,fromY:q.y,fromZ:q.z}
  s.contacts.push({...center,airburst:true,radius,target:-1})
  for(const [j,p] of s.p.entries()){
    if(j===q.owner||!p.life)continue
    const distance=position(p).distanceTo(at)
    if(distance>=radius||sweepScene(at,position(p),p.map,1))continue
    const power=Math.round(q.power*clamp(1-distance/radius,0,1))
    if(power>0)s.contacts.push({...center,id:q.id-j,part:'hull',target:j,power,splash:true,x:p.x,y:p.y,z:p.z})
  }
}

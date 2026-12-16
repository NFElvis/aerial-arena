import {mountRest,moveMount,type Mount} from './ride.ts'
import {applyWear,type Component} from './damage.ts'
import {aeroRest,advanceFlight,aimRequest,maxRollRate,trimStart,type AeroState} from './aero.ts'
import {valleyPilot} from './valley.ts'
import {falconFlight,standardPair} from './falconPilot.ts'
import {cloneSight,observeRival,recordSight,type Sighting} from './sight.ts'
import {Quaternion,Vector3,Euler} from 'three'
import {racks} from './stage.ts'
import {advancePieces,capturePose,spawnPiece,type Contact,type Piece,type Loss} from './projectiles.ts'
import {aboveSkyline,ground,obstacle,obstructionAhead,skyline} from './terrain.ts'
import {fleet,rollTicks,response,type Airframe} from './fleet.ts'
import {MIN_SPEED,climbRatio,hardPull,liftLoss,loadScale,pathPitch,settleNose,turnDrag,turningPower} from './flight.ts'
import {nearPair,separate,type Collision} from './separation.ts'
import {roof} from './regions.ts'
import {arenas,capacity,channelWidth,minimumRange,rangeStatus,LINK_TICKS,CHARGE_TICKS,HEAT_PAUSE,configure,guns,missiles,type Gun,type Missile,type Arena,type Setup,type Selection,type Kit} from './catalog.ts'
export const HZ=60, STEP=1/HZ, BRAIN=6, LIMIT=HZ*150, EDGE=7000, CEILING=3650
export const clamp=(v:number,min=-1,max=1)=>Math.max(min,Math.min(max,v))
export const angle=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v))
export const toDeg=180/Math.PI
export type Slot=0|1
export type Plane=Mount&AeroState&{
  map:Arena,jet:Airframe,gun:Gun,missile:Missile,burst:number,drain:number,
  heat:number,overheat:number,charge:number,chain:number,chainPending:string,channel:number,splashAge:number,
  x:number,y:number,z:number,yaw:number,pitch:number,bank:number,spin:number,
  speed:number,turn:number,lift:number,boost:number,life:number,cd:number,flash:number,shots:number,hits:number,hitAge:number,boosting:boolean,
  rollTimer:number,rollDir:number,manual:boolean,crashed:boolean,respawned:boolean,clouded:boolean,
  ammo:number,reload:number,rockets:number,rocketHits:number,recycle:number,flight:number,lock:number,
  diverted:boolean,flares:number,flareAge:number,flareCD:number,
  exitFrame:number,evadeKind:number,dodges:number,nearest:number,waveHits:number,missedBy:number,
  style:number,gunAssist:boolean,load:number,rollInput:number,rollHold:number,
  stall:number,speedRate:number,touchAge:number,sustained:number,
  lowAssist:boolean,lever:number,savedLever:number|null,rudder:number,bodyTicks:number,horizon:number,returnTurn:number,returnDive:boolean,
  engine:number,wing:number,port:number,starboard:number,tail:number,hull:number,hitPart:Component,impact:number,tagged:boolean,scoreAge:number,evadeAge:number,scoreKind:number,
  vx:number,vy:number,vz:number,zoom:number,throttle:number,lookX:number,lookY:number,mouseAim:boolean, surge:number
}
export type Match={tick:number,projectiles:Piece[],contacts:Contact[],collision?:Collision,p:[Plane,Plane],sight:Sighting|null,clarity:number,free:boolean,seed:number,winner:Slot|2|null,reason:string}
export type Action={right?:number,up?:number,thrust?:number,lever?:number,savedLever?:number,boost?:boolean,fire?:boolean,
  roll?:number,manual?:boolean,level?:boolean,missile?:boolean,flare?:boolean,reload?:boolean,
  lowAssist?:boolean,gunAssist?:boolean,cursorX?:number,cursorY?:number,cursorLimit?:number,skyTarget?:boolean,
  zoom?:boolean,bankKey?:number,rudder?:number,bodyAxes?:boolean}
export type Pilot='rookie'|'hunter'|'ace'|'custom'|'user'
export const calls:Record<Pilot,string>={rookie:'雏燕',hunter:'游隼',ace:'夜枭',custom:'自编程序',user:'你'}
type Location=Pick<Plane,'x'|'y'|'z'>
export const skyDist=(a:Location,b:Location)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
export const position=(a:Plane)=>new Vector3(a.x,a.y,a.z)
export const orientation=(a:Plane,roll=a.bank+a.spin)=>new Quaternion().setFromEuler(new Euler(a.pitch,a.yaw,roll,'YXZ'))
const direction=(yaw:number,pitch:number)=>new Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
export const ahead=(a:Plane)=>direction(a.yaw,a.pitch)
function spawn(x:number,y:number,z:number,yaw:number,map:Arena,kit:Kit):Plane {
  return {heat:0,overheat:0,charge:CHARGE_TICKS,chain:0,chainPending:'',channel:0,splashAge:20,map,jet:kit.jet,gun:kit.gun,missile:kit.missile,burst:0,drain:0,x,y,z,yaw,pitch:0,bank:0,spin:0,speed:185,turn:0,lift:0,boost:100,
    life:100,cd:0,ammo:guns[kit.gun].clip,reload:0,rockets:capacity(kit.gun),rocketHits:0,recycle:0,flight:0,lock:0,
    diverted:false,flares:MAX_DECOYS,flareAge:20,flareCD:0,
    exitFrame:0,evadeKind:0,dodges:0,nearest:-1,waveHits:0,missedBy:0,
    style:0,gunAssist:false,load:0,rollInput:0,rollHold:0,stall:0,speedRate:0,touchAge:20,sustained:0,...mountRest,...aeroRest,
    lowAssist:false,returnTurn:0,returnDive:false,
    lever:0,savedLever:null,rudder:0,bodyTicks:0,horizon:0,
    engine:0,wing:0,port:0,starboard:0,tail:0,hull:0,hitPart:'engine',impact:0,tagged:false,scoreAge:20,evadeAge:20,scoreKind:0,
    vx:0,vy:0,vz:0,throttle:0,zoom:0,lookX:0,lookY:0,mouseAim:false,surge:0,flash:0,shots:0,hits:0,hitAge:20,boosting:false,
    rollTimer:0,rollDir:0,manual:false,crashed:false,respawned:false,clouded:false}
}
export function setupOf(s:Match):Setup{
  const kit=(a:Plane)=>({jet:a.jet,gun:a.gun,missile:a.missile})
  const config:Setup={map:s.p[0].map,blue:kit(s.p[0]),red:kit(s.p[1])}
  if(s.p[0].realistic)config.physics='realistic'
  return config
}
export function create(free=false,seed=0,config:Selection={}):Match {
  const {map,blue:left,red:right,physics}=configure(config)
  const alt=arenas[map].alt
  const variation=seed===0?0:Math.sin(seed*37.12)
  const blue=spawn(0,alt,free?(map==='pillars'?2900:1370):3370,0,map,left)
  const red=spawn(-265+variation*670,alt+120+variation*185,-3520+variation*310,Math.PI+.115*variation,map,right)
  if(physics==='realistic'){trimStart(blue);trimStart(red)}
  const mix=.5+.5*Math.sin((1+seed)*137.19)
  blue.style=mix;red.style=1-mix
  const s:Match={tick:0,projectiles:[],contacts:[],p:[blue,red],sight:null,clarity:1,free,seed,winner:null,reason:''}
  recordSight(s)
  return s
}
export function clone(s:Match):Match {return {...s,sight:cloneSight(s.sight),p:[{...s.p[0]},{...s.p[1]}],projectiles:s.projectiles.map(p=>({...p})),contacts:s.contacts.map(c=>({...c}))}}
export function relative(a:Plane,b:Location){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,range=skyDist(a,b)
  const right=angle(a.yaw-Math.atan2(-dx,-dz))
  const up=Math.atan2(dy,Math.hypot(dx,dz))-a.pitch
  return {right,up,range}
}
export function sense(s:Match,i:Slot) {
  const a=s.p[i],b=s.p[1-i]
  const rival=observeRival(s,i)
  // Keep target numeric for existing programs. With no contact these
  // neutral values mean "no direction, out of reach", not a position.
  const point=rival.visible?rival.other:rival.lastSeen
  const rel=point?relative(a,point):{right:0,up:0,range:2*EDGE}
  const d=ahead(a)
  const gun=guns[a.gun],m=missiles[a.missile]
  let terrainAhead=Math.max(ground(a.x+d.x*185,a.z+d.z*185,a.map),ground(a.x+d.x*340,a.z+d.z*340,a.map))
  // On steep courses, sample across the path too. This keeps a controller
  // aware of the inside of a turn even when the nose points almost down.
  if(a.map!=='coast'){
    const yaw=a.yaw,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    const look=a.realistic&&a.map==='fjord'?[.45,1.1,1.85,2.48,3.24,4.1]:[.45,1.1,1.85,2.48]
    for(const t of look){
      const lead=t*(.42*a.speed+.58*Math.hypot(a.vx,a.vz))
      for(const side of [-1,0,1]){
        const offset=side*(a.map==='city'?50:lead*.38)
        const x=a.x+dx*lead+dz*offset,z=a.z+dz*lead-dx*offset
        terrainAhead=Math.max(terrainAhead,ground(x,z,a.map),a.map==='city'?roof(x,z,5):0)
      }
    }
  }
  return {map:a.map,loadout:{jet:a.jet,gun:a.gun,missile:a.missile,clip:gun.clip,rounds:m.cost,capacity:capacity(a.gun),minRange:minimumRange(a.missile),maxRange:m.range},
    linked:a.missile==='relay'&&a.flight>0&&a.channel>0,
    time:s.tick/HZ,incoming:!s.free&&!b.diverted&&b.flight>0,locked:rival.visible&&a.lock>=m.lock,
    incomingRange:b.nearest<0?null:b.nearest,evasion:0,inRange:rival.visible&&inZone(a,b),self:{...a},...rival,target:rel,
    clearance:a.y-ground(a.x,a.z,a.map),edge:EDGE-Math.hypot(a.x,a.z),obstacleAhead:obstructionAhead(a),
    terrainAhead}
}
export type Observation=ReturnType<typeof sense>
export type VisibleObservation=Extract<Observation,{visible:true}>
export function assist(r:ReturnType<typeof relative>):Action{
  // The virtual instructor leaves the most abrupt movements to the player.
  return {right:clamp(r.right*2.55,-.9,.9),up:clamp(r.up*2.8,-.9,.9)}
}
function breakDuration(a:Plane){return a.jet==='volt'?4.75:3.2+.93*a.style}

// A straight leg can finish before turnArc decays. In quiet matches an old
// circle then triggers another break almost immediately. Consume it once at
// the decision boundary. This lives in the snapshot, never in a bot closure.
function finishBreak(s:Match){
  if(s.tick%BRAIN||s.tick<30*HZ||!s.p[0].realistic)return
  if(s.p.some(p=>p.hitAge<30-1e-8))return
  for(const a of s.p)if(a.straightTime>=breakDuration(a))a.postBreakArc=0
}

export function bot(o:Observation,skill:Pilot):Action{
  if(!o.visible)return searchFlight(o)
  const {self:a,time:t,target:r}=o
  const novice=skill==='rookie'
  const gesture=(a.style+.37*(capacity(o.other.gun)-o.other.rockets-1))%1
  const dance=!novice&&o.incoming&&gesture<(skill==='ace'?(a.flares?.47:.68):.22)
  const flight=standardPair(o)&&(skill==='ace'||skill==='hunter'||skill==='rookie')
    ?falconFlight(o,skill,dance,gesture):legacyFlight(o,skill,dance,gesture)
  const lure=o.other.missile!=='relay'
  const canFire=!a.overheat&&(a.gun!=='heavy'||novice||a.charge>=CHARGE_TICKS)
  if(novice)return {...flight,
    fire:canFire&&Math.sin(t*1.83+.4)>.18&&r.range<920&&Math.abs(r.right)<.18&&Math.abs(r.up)<.18,
    missile:t>11&&a.rockets>capacity(a.gun)/2&&Math.sin(t*1.2)>.26,
    flare:lure&&o.incoming&&gesture>.83&&a.flares===MAX_DECOYS}
  return {...flight,
    fire:canFire&&r.range<guns[a.gun].range+10&&Math.abs(r.right)<.123&&Math.abs(r.up)<.13,
    missile:skill==='ace'||(t>5&&Math.sin(t*1.53)>.12),
    flare:lure&&!dance&&o.incoming&&o.incomingRange!==null&&o.incomingRange<(skill==='ace'?860:1560)&&
      (skill==='ace'||Math.cos(t*.91)>.4)}
}
// Lost sight: keep flying to the last known area, then rejoin the
// centre of the arena. No live opponent fields enter this decision.
function searchFlight(o:Observation):Action{
  const a=o.self,point=o.lastSeen
  // In the stone forest, search from a different side of the central
  // skyline depending on the pilot's own position and temperament.
  const side=a.map==='pillars'?.12+.38*a.style:0
  const home={x:a.z*side,y:side?1780:1250,z:-a.x*side}
  const near=point&&Math.hypot(point.x-a.x,point.z-a.z)<410
  const dest=point&&!near&&o.edge>1050?point:home
  const bearing=relative(a,dest).right
  let right=Math.abs(bearing)>2.7&&Math.abs(a.turn)>.45?Math.sign(a.turn):clamp(bearing*1.6,-.83,.83)
  // Avoid endlessly turning around an empty point. Leave the last
  // curve before trying another one, unless the boundary is near.
  if(a.realistic&&o.edge>1550&&Math.abs(a.recentTurn)>1.85&&a.recentTurn*right>0)right=0
  const height=clamp(dest.y+130,1150,1920)
  let up=clamp((height-a.y)*.0015-1.65*a.pitch,-.4,.56)
  if(a.map==='pillars'){
    const route=valleyPilot(a,right,up)
    right=route.right;up=route.up
  }else if(o.obstacleAhead||Math.min(o.clearance,a.y-o.terrainAhead)<345+Math.max(0,-a.vy)*1.8){
    right*=.1;up=1
  }
  return {right,up,thrust:clamp(.18+(204-a.speed)*.022+.37*a.load),boost:a.speed<145}
}
function legacyFlight(o:VisibleObservation,skill:Pilot,dance:boolean,gesture:number):Action{
  const {self:a,time:t,target:r}=o
  const novice=skill==='rookie'
  const phase=t+o.other.x*.00012+a.z*.0005+6.22*a.style
  const rhythm=t+a.z*.0003+a.x*.0004+o.other.x*.00015+9.4*a.style
  let right=clamp(r.right*2.7),up=clamp(r.up*3.1),boost=false
  if(novice || (skill==='hunter' && rhythm%8.9<=2.5)){
    const sway=Math.sin(phase*1.31)*(novice?.094:.024)
    right=clamp((r.right+sway)*2.6)*(novice?.71:1)
    up=clamp((r.up+Math.sin(phase*1.7)*(novice?.061:.009))*3.1)*(novice?.72:1)
    const beat=(t+a.x*.00022+a.z*.00038+1.81)%10.3
    if (r.range<300 || (beat>(novice?6.4:7.45) && r.range<1320)){
      up=clamp(Math.sin(phase*.82)*.68-a.pitch*1.3+(900-a.y)*.00045)
      right=clamp(.41*right+.43*Math.sin(phase*1.1))
    }
  }
  // Break long, symmetric circles with a change in height and speed.
  if(!a.realistic&&!novice && ((a.hitAge>3.5 && o.other.hitAge>3.5 && t>6) || (r.range<420 && t>3) || (a.life<86 && rhythm%12.2<1.4)) && rhythm%6.1<1.85){
    up=Math.sin(t*.68+a.z*.0008)*.94
    right*=.59
    boost=a.speed<175
  }
  // Give each pilot an independent stretch of level flight after a lull.
  // Otherwise two identical controllers can spend the match circling in sync.
  const period=novice?11.7:skill==='ace'?8.85:10.71
  const phrase=(t+a.style*period)%period
  if((!a.realistic||novice)&&t>18&&a.hitAge>3.6&&o.other.hitAge>3.6&&phrase<(skill==='ace'?2.24:3.15)){
    const side=Math.sin(t*.31+6*a.style)>0?1:-1
    if(skill==='ace'){
      right=.56*side*Math.cos(phrase*1.81)
      up=clamp(.88*Math.cos(phrase*1.65)-a.pitch*.92)
    }else{
      right=novice?.11*Math.sin(phase):side*.32
      const band=novice?920:1050+side*275
      up=clamp((band-a.y)*.0014-a.pitch*1.8)
    }
    boost=!novice&&a.speed<232
  }
  // In an open turn, follow a moving waypoint just ahead of the other
  // avatar. This is only a flight input. AI players get no special contacts.
  if(r.range<1500&&r.range>140&&o.clearance>300&&Math.abs(r.right)<.65&&Math.abs(r.up)<.65){
    const b=o.other,d=.55*Math.min(1,.88+r.range/6200)
    const marker=relative(a,{x:b.x+b.vx*d,y:b.y+b.vy*d,z:b.z+b.vz*d})
    if(novice){
      right=right*.55+marker.right*1.85
      up=up*.55+marker.up*1.85
    }else{
      right+=2.7*(marker.right-r.right)+marker.right*1.2
      up+=3.1*(marker.up-r.up)+marker.up*1.2
    }
    right=clamp(right);up=clamp(up)
  }
  // Don't orbit on a timer. A sustained turn without progress lets one
  // pilot straighten out and trade height for separation. The lighter
  // airframes keep the corner longer. Terrain and warnings still win.
  const sprint=a.jet==='volt'
  const arc=(sprint?1.75:a.jet==='wisp'?3.45:2.35)+a.style*1.8
  // Near the boundary an inward leg is still safe. Requiring free room
  // on all sides strands both pilots in a common circle against the rim.
  const lane=o.edge>1550||o.edge>0&&a.x*a.vx+a.z*a.vz<-.48*EDGE*a.speed
  // In a wide stalemate only one pilot opens the circle. The style
  // belongs to the saved aircraft and survives swaps and replay forks.
  const canBreak=a.realistic&&!novice&&!o.incoming&&lane
  const sameWay=Math.sign(a.turnArc)*o.observed.arc
  const lull=Math.min(a.hitAge,o.other.hitAge)
  const split=a.jet==='falcon'&&a.style<.5&&t>22&&lull>14&&
    r.range<3150&&sameWay>2.3&&Math.abs(r.right)>.38
  // If neither arc unwinds, the other pilot reverses until the two
  // paths separate. A fresh hit, a warning or the arena edge ends it.
  const cut=canBreak&&a.jet==='falcon'&&a.style>.5&&t>24&&lull>17&&
    r.range<3000&&sameWay>2.4&&Math.abs(a.turnArc)>2.4&&Math.abs(r.right)>.7
  const stretch=canBreak&&
    Math.abs(a.postBreakArc??a.turnArc)>arc&&a.straightTime<breakDuration(a)&&
    (split||r.range<(sprint?1930:1610)&&Math.abs(r.right)>.56&&o.other.hitAge>2.2&&a.hitAge>1.2)
  if(cut){
    right=-Math.sign(a.turnArc)
    up=clamp(((a.y<1550?.24:-.16)-a.pitch)*1.4,-.55,.72)
    boost=a.speed<175
  }else if(stretch){
    const rise=a.y<1250||a.y<1880&&a.style>.49||a.y-o.terrainAhead<880
    const target=rise?(.34+.32*a.style)*(1-.65*a.engine-.26*a.hull):-.26-.21*a.style
    right=0
    up=clamp((target-a.pitch)*1.65,-.68,.8)
    boost=a.speed<(sprint?310:245)
  }
  if(dance){
    right=(gesture<.27||gesture>.74?-1:1)*(skill==='ace'?1:.73)
    up=clamp((skill==='ace'?.74*Math.sin(phase*1.48):.33)-a.pitch*1.18)
  }
  const margin=a.map==='coast'?285:234+Math.max(0,-a.vy)*(a.map==='fjord'?1.72:1.28)+Math.max(0,a.speed-175)*.79
  if(a.map==='pillars'){
    if(novice||!a.realistic){
      const path=valleyPilot(a,right,up)
      right=path.right;up=path.up
    }
  }else if (a.y<395 || o.clearance<(a.map==='coast'?205:margin) || a.y-o.terrainAhead<margin||o.obstacleAhead) up=1
  if(a.realistic){
    // The classic pilot assumes it can pitch out of a dive almost immediately.
    // Budget for leveling the wings and arresting the actual descent instead.
    const sink=Math.max(0,-a.vy)
    const bankTime=Math.abs(a.bank)/maxRollRate(a)
    const reserve=135+sink*(.85+bankTime+sink/74)
    const gap=Math.min(o.clearance,a.y-o.terrainAhead)
    if(a.map==='pillars'&&a.speed<172&&gap<reserve+320)boost=true
    if(a.y>2500&&gap>reserve+270)up=clamp((-.28-a.pitch)*1.45,-.67,.8)
    if(a.map!=='pillars'&&gap<reserve+130){
      const urgency=clamp((reserve+130-gap)/240,0,1)
      up=Math.max(up,urgency)
      right*=1-.83*urgency
      if(a.speed<145)boost=true
    }
    if(a.speed<125&&a.pitch>.26&&gap>reserve+200)up=Math.min(up,-.34)
  }else if(a.y>2500&&(a.map==='coast'||a.y-o.terrainAhead>420))up=-.65
  if(novice)return {right,up,thrust:r.range>1240?.32:Math.abs(r.right)>.9?-.3:0}
  // At the lower roll rate, a pilot that only reacts to nose error keeps
  // reversing too late. Use the cursor's path damping on clear-air turns.
  // Leave terrain guidance in control near ridges, the ceiling and steep dives.
  // A damaged airframe can hover around the old single speed threshold
  // and switch between climb and recovery on every controller update.
  const worn=a.realistic&&a.life<100
  const room=Math.min(o.clearance,a.y-o.terrainAhead)
  const recover=a.realistic&&room>580&&(a.speed<132||worn&&a.lowEnergy)
  if(recover){
    right=0;up=clamp((-.22-a.pitch)*1.65,-.75,.58);boost=true
  }else if(a.realistic&&!cut&&!stretch&&o.clearance>=320&&a.y-o.terrainAhead>=245&&!o.obstacleAhead&&a.y<=2400&&Math.abs(a.pitch)<=1.05){
    const corrected=aimRequest(a,right/2.7,up/3.1)
    right=corrected.right
    up=corrected.up
  }
  // Plan the valley after cursor correction, so the chosen safe bend is
  // actually the one sent to the aircraft. Never start a flourish here.
  if(a.realistic&&a.map==='pillars'){
    const path=valleyPilot(a,right,up)
    right=path.right;up=path.up
  }
  const climbOut=worn&&room<440&&a.speed<177
  const roomToRoll=!a.realistic||!recover&&a.map!=='pillars'&&room>540+3*Math.max(0,-a.vy)
  return {right,up,boost:boost||climbOut,thrust:stretch||recover||climbOut?1:r.range>1450?.16:a.speed<159?.62:-.21,
    roll:roomToRoll&&a.hitAge<.09&&a.life>10&&Math.sin(t*2)>.1?(Math.sin(t*3)>0?1:-1):0}
}
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?clamp(v):0
// Assist a descent only near the water or approaching rising ground. The
// earlier fixed climb below 155 m pushed even a level aircraft off course.
export function recoveryMargin(a:Plane){
  const down=Math.max(0,-a.vy,-a.speed*Math.sin(a.pitch))
  return a.realistic?21+down*(.48+Math.abs(a.bank)*.37+down/94):19+down*(.3+1.1*down/a.speed)
}
function floorCommand(a:Plane,clearance:number){
  const margin=recoveryMargin(a)
  let effort=clamp((margin-clearance)/23-4.35*a.pitch-.26*a.lift)
  const horizontal=Math.hypot(a.vx,a.vz)
  const ridge=a.realistic&&a.mouseAim&&a.map==='fjord'
  if(horizontal<20||!ridge&&a.y>1550)return effort
  // Match the slope ahead, allowing for the time the nose and velocity
  // take to catch up. Do not release at the first sign of a climb.
  const wait=.25+clamp((a.speed-170)/600,0,.24)
  // Fjord ridges can climb hundreds of metres within the old 1.86 s
  // lookahead. Extend only for terrain rising above the current altitude.
  const samples=ridge?[.28,.54,.82,1.14,1.49,1.86,2.24,2.62,3,3.38,3.76]:[.28,.54,.82,1.14,1.49,1.86]
  for(const t of samples){
    const x=a.x+a.vx*t,z=a.z+a.vz*t
    const height=Math.max(ground(x,z,a.map),a.map==='city'?roof(x,z,5):0)
    if(!height||t>1.86&&height<=a.y)continue
    const rise=height+22-a.y
    const desired=Math.atan2(rise,horizontal*(rise>0?Math.max(.15,t-wait):t))
    effort=Math.max(effort,clamp((desired-a.pitch)*4.25-a.lift*.45))
  }
  return effort
}
// The centre alone can clear a vertical face while a banked wing clips it.
// Match the visual span and sweep of each airframe in body coordinates.
export function touchesRock(a:Plane){
  const {tip,trailZ,distance}=fleet[a.jet]
  const q=orientation(a),v=new Vector3()
  function strike(x:number,z:number){
    v.set(x,0,z).applyQuaternion(q)
    return a.y+v.y<ground(a.x+v.x,a.z+v.z,'pillars')+.35
  }
  return strike(-tip,trailZ)||strike(tip,trailZ)||strike(0,-8.7*distance)||
    strike(-tip*.52,trailZ*.5)||strike(tip*.52,trailZ*.5)||strike(0,6.3*distance)
}
// Lock a turn direction only while the trajectory is unsafe. Fly a chord
// into the play area, then hand back outside it. Crossing the same tangent
// on roll-out must not repeatedly seize the controls.
function airspace(a:Plane){
  const radius=Math.hypot(a.x,a.z)
  const excess=a.y-CEILING
  const slope=clamp(.11+excess/4800,.11,.45)
  a.returnDive=excess>0&&a.vy>=(a.returnDive?-slope*a.speed:0)
  // During an existing ceiling recovery, leave enough horizontal room for
  // the descent as well. Otherwise a grazing exit triggers a second takeover.
  const room=a.returnDive?clamp(120+excess+2*a.vy,0,1550):0
  if(radius<=EDGE-room){a.returnTurn=0;return}
  const moving=Math.hypot(a.vx,a.vz)>1
  const vx=moving?a.vx:-Math.sin(a.yaw)
  const vz=moving?a.vz:-Math.cos(a.yaw)
  const radial=(a.x*vx+a.z*vz)/Math.max(1,radius*Math.hypot(vx,vz))
  const inset=room+(a.returnTurn?375:0)
  const inbound=radial<0&&radius*Math.sqrt(Math.max(0,1-radial*radial))<EDGE-inset
  if(inbound)a.returnTurn=0
  else if(!a.returnTurn){
    const side=(a.x*vz-a.z*vx)/radius
    a.returnTurn=Math.sign(Math.abs(side)>.035?side:-a.bank)||1
  }
}
function fly(a:Plane,c:Action,free:boolean) {
  a.respawned=false
  const spec=fleet[a.jet]
  let right=num(c.right),up=num(c.up)
  const oldYaw=a.yaw,oldPitch=a.pitch,oldSpeed=a.speed
  // The selected lever position is immediate. Power still spools up or
  // down according to the airframe. AI and authored flights use thrust.
  a.throttle+=(num(c.lever??c.thrust)-a.throttle)*.066*spec.response
  a.lever=c.lever===undefined?a.throttle:num(c.lever)
  // A temporary power request must not replace the wheel setting in a
  // snapshot. On takeover the new pilot may have no boost button held.
  a.savedLever=c.savedLever===undefined?null:num(c.savedLever)
  a.gunAssist=c.gunAssist===true
  // Last frame's lookY already subtracts the aircraft's own pitch change.
  const drop=a.mouseAim&&c.cursorY!==undefined?a.lookY-c.cursorY:0
  const sweep=a.mouseAim&&c.cursorX!==undefined?angle(c.cursorX-a.lookX):0
  a.mouseAim=c.cursorX!==undefined
  a.lookX=c.cursorX??0;a.lookY=c.cursorY??0
  a.zoom+=((c.zoom?1:0)-a.zoom)*.25
  const thrust=a.throttle
  airspace(a)
  const border=!!a.returnTurn,top=a.returnDive
  const clearance=a.y-ground(a.x,a.z,a.map)
  const level=!!c.level||border||top
  const manual=!!c.manual&&!level
  // The turn channel is roll rate in expert mode and yaw demand in assist.
  // Carry the attitude across a handoff, never reinterpret the old input.
  const rollEffort=a.manual?a.turn:a.rollInput
  if(a.manual!==manual)a.turn=0
  a.manual=manual
  if(border||top){a.mouseAim=false;a.lookX=a.lookY=0}
  if(level){
    right=a.returnTurn
    const descend=top||border&&a.y>CEILING
    const pitchDown=descend?clamp(.72+(a.y-CEILING)/1450,.72,1.93):0
    up=clamp((a.realistic?-3*a.vy/Math.max(40,a.speed):-3*a.pitch)-pitchDown)
  }
  a.lowAssist=false
  a.boosting=!!c.boost&&a.boost>0&&!a.drain&&(!a.realistic||a.engine<1)
  a.boost=clamp(a.boost+STEP*(a.boosting?-spec.drain:!c.boost?spec.charge:0),0,100)
  a.surge+=((a.boosting?1:0)-a.surge)*(a.boosting?.095:.071)*spec.response
  if(a.realistic){
    const direct=!!(manual||c.bodyAxes)&&!level
    if(!direct&&!top&&c.lowAssist!==false&&(a.mouseAim||up>-.5)){
      const protect=floorCommand(a,clearance)
      a.lowAssist=protect>up+.025&&protect>-.2
      up=Math.max(up,protect)
    }
    advanceFlight(a,{right,up,direct,level,bank:num(c.bankKey),rudder:level?0:num(c.rudder),flip:num(c.roll),
      cursorLimit:c.cursorLimit,skyTarget:!!c.skyTarget,drop,sweep},STEP)
  }else{
    const drive=thrust*44*spec.thrust+(185-22*a.engine-a.speed)*.34
    const accel=drive+(88*spec.power*(1-.32*a.engine)-drive)*a.surge
    const weight=clamp((a.speed-115)/194,0,1)
    classicFlight(a,c,right,up,manual,level,top,clearance,accel,weight,rollEffort,oldSpeed)
  }
  if(a.mouseAim){
    a.lookX=angle(a.lookX+angle(a.yaw-oldYaw))
    a.lookY-=a.pitch-oldPitch
  }
  // Camera motion and presentation never feed back into the simulator.
  const motion=new Vector3(a.vx,a.vy,a.vz).multiplyScalar(1/Math.max(.01,a.speed)).applyQuaternion(orientation(a,a.horizon).invert())
  moveMount(a,motion.x,motion.y,oldSpeed,STEP)
  if(!a.realistic){a.x+=a.vx*STEP;a.y+=a.vy*STEP;a.z+=a.vz*STEP}
  checkGround(a,free,c.lever!==undefined)
  expire(a)
}
function classicFlight(a:Plane,c:Action,right:number,up:number,manual:boolean,level:boolean,top:boolean,
  clearance:number,accel:number,weight:number,rollEffort:number,oldSpeed:number){
  const spec=fleet[a.jet]
  const induced=turnDrag(a,weight)
  const storeDrag=(a.gun==='pod'?3.6:0)+(a.missile==='comet'?a.rockets*.58:0)
  const drag=induced+storeDrag+3.6*rollEffort**2+3.4*a.wing+1.9*a.tail
  const net=accel-46*climbRatio(a)-drag
  // Ease into the numerical lower bound while lift gives way to descent.
  const braking=net<0?clamp((a.speed-MIN_SPEED)/30,0,1):1
  a.speed=clamp(a.speed+net*braking*STEP,MIN_SPEED,spec.top-a.engine*32)
  a.speedRate+=((a.speed-oldSpeed)/STEP-a.speedRate)*.12
  a.stall=liftLoss(a)
  const blend=response(a.jet,a.speed,a.mouseAim)
  function steer(current:number,target:number){
    const hard=clamp((Math.abs(target)-.55)/.45,0,1)
    const rate=blend+hard*(current*target<0?.265:.075)*spec.response
    return current+(target-current)*rate
  }
  // Direct keyboard yaw is independent of automatic bank-to-turn steering.
  // Keep a short response time, including when releasing or switching sides.
  a.rudder+=((level?0:num(c.rudder))-a.rudder)*.215*spec.response
  if(Math.abs(a.rudder)<.0001)a.rudder=0
  const rudderYaw=a.rudder*.88*spec.yaw*STEP*(1-.28*a.tail)
  // Manual pitch acts about the current wing axis, including after an
  // assisted roll. Keep its release inertial in that frame as well.
  const bankKey=num(c.bankKey)
  const direct=!level&&(a.manual||!!c.bodyAxes)
  // Ramp into a roll, coast briefly, and hold the chosen plane of
  // rotation when the player goes straight from a bank into a pull.
  if(level||a.manual||c.roll||!bankKey&&direct){
    a.rollInput=0;a.rollHold=0
  }else{
    const rate=clamp((bankKey?.245-.065*weight:.34)*spec.response,.12,.53)
    a.rollInput+=(bankKey-a.rollInput)*rate
    if(Math.abs(a.rollInput)<.001)a.rollInput=0
    a.rollHold=bankKey?10:a.mouseAim?0:Math.max(0,a.rollHold-1)
  }
  const rollResponse=spec.roll*(a.gun==='pod'?.84:1)
  const rollSpeed=2.92*rollResponse*a.rollInput*(1-.17*a.wing)
  const elevator=spec.pitch*(1-.2*a.tail)
  a.bodyTicks=direct?23:level||a.mouseAim||right||up||c.roll?0:Math.max(0,a.bodyTicks-1)
  if (a.bodyTicks>0) {
    const previousUp=new Vector3(0,1,0).applyQuaternion(orientation(a,a.horizon))
    a.turn+=((a.manual?right:0)-a.turn)*blend
    a.lift=steer(a.lift,up)
    const authority=turningPower(a,0)
    const q=orientation(a)
    const roll=a.manual?a.turn*2.85*rollResponse*(1-.17*a.wing):rollSpeed
    q.multiply(new Quaternion().setFromEuler(new Euler(a.lift*elevator*authority*1.42*STEP,-rudderYaw*authority,-roll*STEP,'YXZ')))
    const e=new Euler().setFromQuaternion(q,'YXZ')
    a.bank=e.z;a.pitch=e.x;a.yaw=e.y;a.rollTimer=0;a.spin=0
    // The Euler heading flips at a vertical nose. Transport the camera up
    // vector across that change of coordinates without rolling the lens 180°.
    previousUp.applyQuaternion(orientation(a,0).invert())
    a.horizon=Math.atan2(-previousUp.x,previousUp.y)
  }else{
    // Pointing assistance and manual controls share speed, drag, altitude and limits.
    if(!top&&(level||c.lowAssist!==false&&(a.mouseAim||up>-.5))&&a.y<1650){
      const floor=floorCommand(a,clearance)
      a.lowAssist=floor>up+.025&&floor>-.2
      up=Math.max(up,floor)
    }
    a.turn=steer(a.turn,right)
    a.lift=steer(a.lift,up)
    if(a.rollHold&&!level){
      a.bank=angle(a.bank-rollSpeed*STEP)
      a.rollTimer=0
    }else{
      const list=level?0:(a.port-a.starboard)*.145
      const delta=angle(-a.turn*1.31-a.bank+list)
      const rate=(3.68-weight*.74)*rollResponse*STEP
      a.bank=angle(a.bank+clamp(delta*.094*spec.roll,-rate,rate))
    }
    // Let the bank settle into the corner. Preserve enough authority to
    // fine-tune the cursor and to recover immediately from a reversal.
    const carry=clamp(-Math.sign(a.turn)*Math.sin(a.bank),-.75,1)
    const bend=1-.25*Math.abs(a.turn)*(1-carry)
    const authority=turningPower(a,a.turn)
    a.yaw=angle(a.yaw-(a.turn*1.31*bend*spec.yaw*STEP+rudderYaw)*authority)
    a.pitch=clamp(a.pitch+a.lift*elevator*authority*1.275*STEP,-1.535,1.535)
    const span=rollTicks(a.jet)
    if(Math.abs(num(c.roll))>.4&&a.rollTimer===0&&!level){a.rollDir=Math.sign(num(c.roll));a.rollTimer=span+26}
    if(level)a.rollTimer=0
    const f=clamp((span+14-a.rollTimer)/span,0,1)
    a.spin=a.rollTimer>0?-a.rollDir*2*Math.PI*f*f*(3-2*f):0
    if(a.rollTimer>0)a.rollTimer--
  }
  settleNose(a,STEP)
  if(!a.bodyTicks||Math.abs(a.pitch)<1.24&&Math.abs(a.horizon)<.75){
    a.horizon-=clamp(a.horizon*.092,-.045,.045)
    if(Math.abs(a.horizon)<.00001)a.horizon=0
  }
  // A stalled wing cannot sustain full turn load, even with the stick held.
  // Unloading progressively relieves induced drag and allows recovery.
  const demand=Math.hypot(a.bodyTicks?0:a.turn,a.lift,.65*a.rudder)
  const load=Math.min(1.27,demand*loadScale(a.speed))*(1-.56*a.stall)
  a.load+=(load-a.load)*(load>a.load?.12:.062)
  // A filtered record of hard turns, with a time constant of 1.84 s at 60 Hz.
  const hard=hardPull(a)
  a.sustained+=(hard-a.sustained)*.009
  // Preserve momentum for a few frames. The nose can lead the direction of travel.
  const dir=direction(a.yaw,pathPitch(a))
  const grip=clamp(.165-.000255*a.speed,.085,.15)+.025*hard*(1-weight)
  const blendVelocity=a.vx||a.vy||a.vz?grip*spec.grip:1
  a.vx+=(dir.x*a.speed-a.vx)*blendVelocity
  a.vy+=(dir.y*a.speed-a.vy)*blendVelocity
  a.vz+=(dir.z*a.speed-a.vz)*blendVelocity
  const correction=a.speed/Math.max(.1,Math.hypot(a.vx,a.vy,a.vz))
  a.vx*=correction;a.vy*=correction;a.vz*=correction
}
function checkGround(a:Plane,free:boolean,keepLever=false){
  if(a.y<ground(a.x,a.z,a.map)+5||obstacle(a.x,a.y,a.z,a.map)||(a.map==='pillars'&&touchesRock(a))){
    a.crashed=true;a.life=0
    if(free){
      let floor=Math.max(ground(a.x,a.z,a.map),a.map==='city'?roof(a.x,a.z,5):0)
      if(a.map==='pillars'||a.map==='fjord'){
        // Leave a few seconds of open flight after a practice reset.
        for(let r=20;r<=810;r+=20){
          floor=Math.max(floor,ground(a.x-Math.sin(a.yaw)*r,a.z-Math.cos(a.yaw)*r,a.map))
        }
      }
      const fresh=spawn(a.x,floor+420,a.z,a.yaw,a.map,a)
      fresh.respawned=true
      fresh.zoom=a.zoom
      if(a.realistic)trimStart(fresh)
      if(keepLever){fresh.lever=a.lever;fresh.savedLever=a.savedLever;fresh.throttle=a.throttle}
      Object.assign(a,fresh)
    }
  }
}
// The flight counter is a lifetime ceiling only. Only contacts award damage.
export const CLIP=guns.classic.clip, MAX_ROCKETS=racks.length, MAX_DECOYS=2
export const LOCK_TICKS=missiles.standard.lock, FLIGHT_TICKS=missiles.standard.flight
export const REARM=guns.classic.reload, RECYCLE=missiles.standard.cycle, DECOY_CD=HZ*6, LOCK_RANGE=missiles.standard.range
function expire(a:Plane) {
  if(a.reload>0 && --a.reload===0)a.ammo=guns[a.gun].clip
  if(a.drain>0)a.drain--
  a.cd=Math.max(0,a.cd-1);a.flash=Math.max(0,a.flash-1)
  a.splashAge+=STEP
  a.touchAge+=STEP
  if(a.overheat)a.overheat--
  a.heat=Math.max(0,a.heat-(a.overheat?1.55:.83))
  a.charge=Math.min(CHARGE_TICKS,a.charge+1)
  a.recycle=Math.max(0,a.recycle-1);a.flareCD=Math.max(0,a.flareCD-1)
  a.hitAge+=STEP;a.evadeAge+=STEP;a.scoreAge+=STEP;a.flareAge+=STEP
}
// Visibility and reticle hints are evaluated separately from contacts.
export function openView(a:Plane,b:Plane){
  if(a.clouded||b.clouded)return false
  const city=a.map==='city'
  const low=a.map==='pillars'||Math.min(a.y,b.y)<(city?780:310)
  const n=low?Math.max(15,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/(city?30:15))):15
  const cells=skyline(a.map)
  for(let j=1;j<n;j++){
    const f=j/n,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f,y=a.y+(b.y-a.y)*f
    if(cells&&aboveSkyline(cells,x,y,z))continue
    if(ground(x,z,a.map)>y||(low&&obstacle(x,y,z,a.map)))return false
  }
  return true
}
export function inZone(a:Plane,b:Plane){
  const r=relative(a,b)
  if(r.range>=guns[a.gun].range||r.range<1)return false
  const radius=Math.max(.014,Math.min(.25,9/r.range))
  return Math.hypot(r.right*Math.cos(a.pitch),r.up)<radius&&openView(a,b)
}
function deploy(a:Plane,c:Action){
  if(c.flare&&a.flares>0&&a.flareCD===0&&!a.crashed){
    a.flares--;a.flareCD=DECOY_CD;a.flareAge=0
  }
}
function inFocus(a:Plane,b:Plane,r=relative(a,b)){
  if(a.missile==='relay')return ahead(a).dot(position(b).sub(position(a)))>Math.cos(channelWidth(a.missile))*r.range&&openView(a,b)
  return Math.hypot(r.right*Math.cos(a.pitch),r.up)<channelWidth(a.missile)&&openView(a,b)
}
function fire(s:Match,i:Slot,c:Action) {
  const a=s.p[i],b=s.p[1-i],free=s.free
  if(!a.crashed){
    const g=guns[a.gun],m=missiles[a.missile]
    if(c.reload&&a.ammo<g.clip&&!a.reload){a.reload=g.reload;a.burst=0}
    if((c.fire||a.burst>0)&&a.cd===0&&!a.reload&&!a.overheat){
      if(a.gun==='burst'&&!a.burst)a.burst=Math.min(3,a.ammo)
      if(a.burst)a.burst--
      a.cd=a.burst?3:g.beat;a.flash=Math.min(3,a.cd);a.shots++;a.ammo--
      spawnPiece(s,i,-1)
      if(a.gun==='pod'&&a.ammo>0){a.shots++;a.ammo--;spawnPiece(s,i,-2)}
      if(a.gun==='heavy')a.charge=0
      if(a.gun==='stream'){
        a.heat=Math.min(100,a.heat+4.8)
        if(a.heat>=100)a.overheat=HEAT_PAUSE
      }
      if(!a.ammo){a.reload=g.reload;a.burst=0}
    }
    if(!free&&a.rockets>=m.cost&&!a.recycle&&!a.flight){
      const r=relative(a,b)
      const seen=rangeStatus(a.missile,r.range)===0&&inFocus(a,b,r)
      a.lock=clamp(a.lock+(seen?1:-4),0,m.lock)
      if(c.missile&&a.lock===m.lock){
        for(let lane=0;lane<m.cost;lane++)spawnPiece(s,i,MAX_ROCKETS-a.rockets+lane)
        a.waveHits=a.missedBy=0;a.exitFrame=0
        a.channel=a.missile==='relay'?LINK_TICKS:0
        a.rockets-=m.cost;a.flight=m.flight;a.recycle=m.cycle;a.diverted=false;a.lock=0
      }
    }else a.lock=0
  }
}
function damage(a:Plane,b:Plane,d:Loss){
  const loss=d.gun+d.heavy
  if(loss===0||a.crashed)return
  const before=a.life
  a.hitAge=0;a.impact=d.heavy>0?2:1
  b.scoreAge=0;b.scoreKind=a.impact
  if(a.realistic)applyWear(a,{port:d.port,starboard:d.starboard,tail:d.tail,engine:d.engine,hull:d.body})
  else classicDamage(a,d,loss)
  if(before>35&&a.life<=35)b.scoreKind=3
}
function classicDamage(a:Plane,d:Loss,loss:number){
  // Keep the historical four-zone rules for the authored classic clips.
  a.life=Math.max(0,a.life-loss)
  const most=Math.max(d.port,d.starboard,d.body,d.tail)
  a.hitPart=most===d.port?'port':most===d.starboard?'starboard':most===d.tail?'tail':'engine'
  a.port=clamp(a.port+d.port/40,0,1)
  a.starboard=clamp(a.starboard+d.starboard/40,0,1)
  a.wing=clamp(a.port+a.starboard,0,1)
  a.tail=clamp(a.tail+d.tail/50,0,1)
  a.engine=clamp(a.engine+d.body/72,0,1)
}
export function step(s:Match,inputs:[Action,Action]){
  if(s.winner!==null)return
  s.tick++
  const [a,b]=s.p
  const before=s.projectiles.length?s.p.map(capturePose):[]
  const pair=s.free?undefined:nearPair(a,b)
  let collisionEnd=false
  fly(a,inputs[0],s.free)
  if(!s.free){
    fly(b,inputs[1],false)
    const contact=pair&&separate(a,b,pair,s.tick)
    if(contact){
      if(contact.event){
        s.collision=contact.event
        collisionEnd=!a.life||!b.life
      }
      checkGround(a,false);checkGround(b,false)
    }
    if(s.collision&&s.tick-s.collision.tick>HZ*1.2)delete s.collision
    recordSight(s)
  }
  deploy(a,inputs[0]);if(!s.free)deploy(b,inputs[1])
  if(!s.free)for(const i of [0,1]){
    const p=s.p[i]
    if(p.flight&&p.channel>0)p.channel=inFocus(p,s.p[1-i])?LINK_TICKS:p.channel-1
  }
  const losses=advancePieces(s,before)
  fire(s,0,inputs[0])
  if(s.free)return
  fire(s,1,inputs[1])
  damage(a,b,losses[0]);damage(b,a,losses[1])
  finishBreak(s)
  if(a.life<=0||b.life<=0||s.tick>=LIMIT){
    s.winner=a.life===b.life?2:a.life>b.life?0:1
    const lost=a.crashed?a:b.crashed?b:null
    const hit=lost&&obstacle(lost.x,lost.y,lost.z,lost.map)
    s.reason=collisionEnd?'空中相撞':lost?(hit?'撞上'+hit:lost.map==='pillars'&&lost.y>12?'撞上石峰':'触地坠毁'):a.life*b.life===0?'战机被击毁':'时间结束'
  }
}

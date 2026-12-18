import type {Observation,Plane} from './core.ts'

// Only value fields. Never spread the simulated aircraft, the referee or the
// pilot's private search/aim state into a submitted program's observation.
export const selfFields=[
  'map','jet','gun','missile','realistic','life','x','y','z','vx','vy','vz','speed','speedRate',
  'yaw','pitch','bank','spin','rollVelocity','pitchVelocity','yawVelocity','alpha','beta','normalG',
  'surfaceRoll','surfacePitch','surfaceYaw','lever','throttle','boost','boosting','surge','drain',
  'lowAssist','lowEnergy','manual','flaps','flapPosition','stalled','stall','load','sustained',
  'turn','turnArc','recentTurn','straightTime','rollTimer','returnTurn','returnDive',
  'port','starboard','wing','tail','engine','hull','hitPart','hitAge','crashed','touchAge',
  'ammo','reload','shots','hits','cd','burst','heat','overheat','charge','spinUp','focusHits','restTicks',
  'pack','stock','queued','podLinked','podCd','podBurst','podShots','spareAmmo','spareReload',
  'rockets','rocketHits','lock','recycle','flight','salvo','channel','departure','warming','longRest',
  'followUp','retryRest','diverted','flares','flareCD','flareAge','evadeAge','evadeKind','dodges'
] as const satisfies readonly (keyof Plane)[]

export function contestView(v:Observation){
  const self=Object.fromEntries(selfFields.map(k=>[k,v.self[k]]))
  const {map,time,round,visible,lastSeen,observed,closeTime,target,other,loadout,
    locked,inRange,incoming,incomingRange,clearance,terrainAhead,terrainLanes,obstacleAhead,edge}=v
  // other and loadout are already projections, not simulation objects.
  return {map,time,round,self,other,loadout,visible,lastSeen,observed,closeTime,target,
    incomingTime:v.incomingTime,incomingCount:v.incomingCount,incomingType:v.incomingType,
    locked,inRange,incoming,incomingRange,clearance,terrainAhead,terrainLanes,terrainFan:v.terrainFan,obstacleAhead,edge}
}

// Sent only to the competition VM, before any top-level pilot code. Each
// seat receives a different stream, independent of either starting position.
export function contestPrelude(seed:number){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('随机序列编号无效')
  return `(()=>{
    let n=${seed}
    const imul=Math.imul
    Object.defineProperty(Math,'random',{writable:false,configurable:false,value:()=>{
      n=(n+0x6d2b79f5)>>>0
      let x=imul(n^(n>>>15),n|1)
      x^=x+imul(x^(x>>>7),x|61)
      return ((x^(x>>>14))>>>0)/4294967296
    }})
    for(const k of ['Date','performance'])Object.defineProperty(globalThis,k,{value:undefined,writable:false,configurable:false})
  })();\n`
}

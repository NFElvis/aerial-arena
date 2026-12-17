import {hitSites,type Scars} from './impactResponse.ts'
import type {Match,Plane,Slot} from './core.ts'
import {components,damageNotice,partName,severeWear,type Component} from './damage.ts'

// A read-only receipt belongs to the match, outside the data pilots can read.
// Replace it on contact. A seek, a clone and a take-over may share old receipts.
type Zone=Readonly<{part:Component,points:number,change:number}>
type Wear=Pick<Plane,Component|'life'>
export type Strike=Readonly<{
  tick:number,gun:boolean,graze:boolean,critical:boolean,fatal:boolean,classic:boolean,
  loss:number,total:number,part:Component,zones:readonly Zone[],sites:Scars
}>
export type Strikes=Readonly<Partial<Record<Slot,Strike>>>
const level=(wear:number)=>wear>=1?3:wear>=severeWear?2:wear>=damageNotice?1:0

export function recordStrike(s:Match,id:Slot,before:Wear,points:Record<Component,number>,gun:boolean,graze:boolean){
  const target=s.p[1-id],loss=before.life-target.life
  if(loss<=0)return
  const previous=s.strikes?.[id]
  // Join only closely spaced gun hits. A finishing blow always has its own
  // part and actual final loss, even if the previous round broke another part.
  const burst=gun&&previous?.gun&&target.life>0&&s.tick-previous.tick<=12?previous:undefined
  const zones:Zone[]=[]
  for(const part of components){
    const old=burst?.zones.find(z=>z.part===part)
    if(!points[part]&&!old)continue
    const next=level(target[part])
    const crossed=points[part]&&next>level(before[part])?next:0
    zones.push(Object.freeze({part,points:points[part]+(old?.points??0),change:Math.max(crossed,old?.change??0)}))
  }
  // A newly failed control surface matters more than a larger hit elsewhere.
  zones.sort((a,b)=>b.change-a.change||b.points-a.points)
  const hit:Strike=Object.freeze({
    tick:s.tick,gun,graze,critical:!!burst?.critical||s.p[id].scoreKind===3,
    fatal:target.life===0,classic:!target.realistic,part:target.hitPart,
    loss,total:(burst?.total??0)+loss,zones:Object.freeze(zones),
    sites:hitSites(previous?.sites,s.contacts,id,s.tick)
  })
  s.strikes=Object.freeze({...s.strikes,[id]:hit})
}

export function zoneName(hit:Strike,part=hit.part){
  return part==='engine'?(hit.classic?'机身与动力':'动力舱'):partName[part]
}

export function describeHit(hit:Strike){
  const {fatal,critical,graze,loss,zones}=hit
  const result=fatal?'击毁':critical?'重创':graze?'擦伤':loss>=30?'重击':'命中'
  const change=zones[0]?.change??0
  const names=zones.map(z=>zoneName(hit,z.part))
  const area=names.join('、')
  const state=result!=='命中'||names.length>1||!change?'':change>=2?'重损':'受损'
  const major=fatal||critical||change===3||(!graze&&(change>=2||loss>=30))
  return {result,area:area+state,major,change}
}

export function finalDamage(hit:Strike){
  const areas=hit.zones.map(z=>zoneName(hit,z.part)).join('、')
  return areas+(hit.graze?'擦伤':'中弹')
}

// End cards and the last frame must never credit a recent hit for a crash,
// a time decision or a collision.
export function finishingHit(s:Match){
  if(s.reason!=='战机被击毁'||s.winner===null||s.winner===2)return
  const hit=s.strikes?.[s.winner]
  if(hit?.fatal&&hit.tick===s.tick)return hit
}

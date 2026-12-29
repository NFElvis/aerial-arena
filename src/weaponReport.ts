import type {Emitter} from './e6/laser.ts'
import {gunIds,guns,missileIds,missiles,type Gun,type Missile} from './catalog.ts'
import {activeCount,hasPod,specials} from './payload.ts'
import type {Match,Plane,Slot} from './core.ts'
import type {Contact,Piece} from './projectiles.ts'

// A strike is the authoritative life loss after plane collisions and before
// combined damage from earlier rounds in a burst. Terrain has no strike.
// The caller chooses how to group weapons (e.g. reserve ammo in trials).
export function weaponReceipt<K extends string>(s:Match,i:Slot,source:(c:Contact)=>K){
  const hit=s.strikes?.[i]
  if(hit?.tick!==s.tick||hit.loss<=0)return
  const contacts=s.contacts.filter(c=>c.owner===i&&c.part&&(c.power??0)>0)
    .map(c=>({key:source(c),graze:!!c.splash,points:c.power!}))
  const sum=contacts.reduce((n,c)=>n+c.points,0)
  if(!contacts.length||sum<hit.loss)return
  const one=contacts.every(c=>c.key===contacts[0].key)
  const shared=!one&&sum>hit.loss
  // Hits always belong to their weapon. If only one weapon was involved,
  // credit its capped damage once. Never guess which of several killed.
  if(sum>hit.loss)contacts.forEach((c,j)=>c.points=one&&j===0?hit.loss:0)
  return {key:one?contacts[0].key:'joint',loss:hit.loss,fatal:hit.fatal,shared,contacts}
}

type Weapon=Gun|Missile
const count=()=>({shots:0,hits:0,graze:0,points:0,shared:false})
type Count=ReturnType<typeof count>
function sheet(a:Plane){
  const byWeapon:Partial<Record<Weapon,Count>>={}
  byWeapon[a.initialGun??a.gun]=count()
  if(hasPod(a.pack))byWeapon.pod=count()
  if(a.pack){
    for(const id of specials)if(activeCount(a.pack,id))byWeapon[id]=count()
  }else byWeapon[a.missile]=count()
  // This file also supplies weaponReceipt to the frozen first-cup worker.
  // Keep runtime display dependencies local to the tree-shaken UI code.
  const model=(a as {flightModel?:string}).flightModel
  const beam=(model==='E6'||model==='E7'||model==='E8')&&a.gun==='laser'
  return {byWeapon,beam,total:count(),joint:0,prior:count(),mixed:0,collision:0,terrain:0}
}
type Sheet=ReturnType<typeof sheet>
export type WeaponReport=[Sheet,Sheet]
const line=(p:Sheet,w:Weapon)=>p.byWeapon[w]??=count()
// Older single-weapon clips do not tag bolts. Their gun never changes.
const source=(s:Match,p:Contact|Piece)=>p.gun??p.card??(p.kind==='bolt'?s.p[p.owner].gun:s.p[p.owner].missile)

// Called only for finished replays. Keep bullets already airborne at the
// boundary out of both pilots' new firing statistics, even if they land later.
export function weaponLedger(start:Match){
  const airborne=new Set(start.projectiles.map(p=>p.id))
  const sides:WeaponReport=[sheet(start.p[0]),sheet(start.p[1])]
  function record(s:Match,previous:Match){
    for(const p of s.projectiles)if(p.born===s.tick){
      const owner=sides[p.owner]
      line(owner,source(s,p)).shots++
      owner.total.shots++
    }
    for(const i of [0,1] as const){
      const side=sides[i]
      const beam=(s.p[i] as Emitter).laserBeam
      if(beam){
        const exposure=line(side,'laser')
        exposure.shots++
        if(beam.hit)exposure.hits++
      }
      const collision=s.collision?.tick===s.tick?s.collision.loss[i]:0
      side.collision+=collision
      if(s.p[i].crashed&&!previous.p[i].crashed)
        side.terrain+=Math.max(0,previous.p[i].life-collision)
      if(!s.contacts.length)continue
      const hit=weaponReceipt(s,i,c=>airborne.has(c.id)?'prior':source(s,c))
      if(!hit)continue
      for(const c of hit.contacts){
        const row=c.key==='prior'?side.prior:line(side,c.key)
        if(!beam||c.key!=='laser')row.hits++
        if(c.graze)row.graze++
        row.points+=c.points
        if(hit.shared)row.shared=true
        if(c.key!=='prior'){
          if(!beam||c.key!=='laser')side.total.hits++
          if(c.graze)side.total.graze++
          side.total.points+=c.points
        }
      }
      if(hit.shared&&hit.contacts.some(c=>c.key==='prior'))side.mixed+=hit.loss
      else if(hit.shared){side.joint+=hit.loss;side.total.points+=hit.loss}
    }
  }
  return {sides,record}
}

function cells(row:Count|undefined,time=false){
  if(!row)return '<td colspan="3" aria-label="未装备">—</td>'
  const value=(n:number)=>time?(n/60).toFixed(2)+' 秒':String(n)
  return '<td>'+value(row.shots)+'</td><td>'+value(row.hits)+'</td><td class="dealt" style="--points:'+row.points+'%">'+
    row.points+(row.shared?'<sup>*</sup>':'')+'</td>'
}

// Only game-defined names and numerical results enter this markup. Blue
// and red use identical scales, including rows where only one was equipped.
export function weaponTable(sides:WeaponReport,partial:boolean){
  const [blue,red]=sides
  let body=''
  const row=(id:Weapon,name:string)=>{
    const a=blue.byWeapon[id],b=red.byWeapon[id]
    if(a||b)body+='<tr><th scope="row">'+name+'</th>'+cells(a,blue.beam&&id==='laser')+cells(b,red.beam&&id==='laser')+'</tr>'
  }
  for(const id of gunIds)row(id,guns[id].name)
  for(const id of missileIds)row(id,missiles[id].name)
  const notes=[(partial?'仅统计本段发射的弹药，':'逐发统计，')+'伤害只计实际扣除的机况。']
  if(blue.beam||red.beam)notes.push('星弦按出光与照中时长统计，合计只累加实体弹药的发数和所有武器的伤害。')
  if(blue.joint||red.joint){
    body+='<tr><th scope="row">合击</th>'+sides.map(s=>'<td colspan="2"></td><td class="dealt">'+(s.joint||'—')+'</td>').join('')+'</tr>'
    notes.push('* 多件武器同时命中，超出剩余机况时，无法拆分的伤害单列为合击。')
  }
  sides.forEach((s,i)=>{
    const who=i?'红方':'蓝方',graze=s.total.graze
    if(graze)notes.push(who+'碎云命中含 '+graze+' 次近炸。')
    if(s.prior.hits)notes.push(who+'段前发射的弹药另命中 '+s.prior.hits+' 发'+
      (s.prior.graze?'（含 '+s.prior.graze+' 次近炸）':'')+(s.prior.points?'，造成 '+s.prior.points+' 点伤害':'')+'。')
    if(s.mixed)notes.push('* '+who+'段前与段内弹药同帧合击 '+s.mixed+' 点，无法拆分，未计入表内。')
    if(s.collision||s.terrain)notes.push(who+'另因'+[s.collision?'相撞损失 '+s.collision+' 点':'',
      s.terrain?'撞击地形损失 '+s.terrain+' 点':''].filter(Boolean).join('、')+'。')
  })
  const headings='<th scope="col">发射</th><th scope="col">命中</th><th scope="col">伤害</th>'
  return '<table aria-label="双方武器明细"><thead><tr><th rowspan="2" scope="col">武器</th>'+
    '<th colspan="3" scope="colgroup">蓝方</th><th colspan="3" scope="colgroup">红方</th></tr>'+
    '<tr>'+headings+headings+'</tr></thead><tbody>'+body+'</tbody><tfoot><tr><th scope="row">合计</th>'+
    cells(blue.total)+cells(red.total)+'</tr></tfoot></table><p>'+notes.join(' ')+'</p>'
}

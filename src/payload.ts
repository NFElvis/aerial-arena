// Match equipment is an immutable eight-character board. A snapshot can
// share its strings with the replay, but never a mutable inventory array.
import type {Gun,Kit,Missile} from './catalog.ts'

export const slots=8
export const primaryIds=['classic','stream','heavy','laser'] as const
export const specials=['standard','swift','horizon','nova','twin','comet'] as const
export type Special=typeof specials[number]
// A slot, a trigger press and a flying piece are different units.
// D is a two-beat pair, R one heavy piece using a double reservation.
export const glyph={standard:'M',swift:'S',horizon:'L',nova:'N',twin:'D',comet:'R'} as const
export const pointsByCard={standard:34,swift:24,horizon:38,nova:32,twin:24,comet:56}
export const grazePoints=16
export const secondBeat=22
export const rows=[
  {key:'M',name:'青隼',tag:'通用',color:'#9cdfff',note:'单次离架，节奏稳定。想把注意力放在飞行上，从这款开始。'},
  {key:'S',name:'雨燕',tag:'近身追击',color:'#86dbb6',note:'宽角快锁，首枚落空后可提前补射一次。仍要重新锁定，换组即放弃补射。'},
  {key:'L',name:'长空',tag:'远距起手',color:'#c4adff',note:'开局预热 9 秒，只在远距离可用。独立恢复，飞行结束后即可换组接战。'},
  {key:'N',name:'碎云',tag:'近炸补伤',color:'#f6c681',note:'贴身掠过也能擦伤，适合追击残血目标。正中只算直接伤害，地形可以挡住近炸。'},
  {key:'D',name:'叠羽',tag:'错拍双发',color:'#dea6a2',note:'一次锁定打两拍。首枚离架后继续跟住对手，让第二枚从新角度追击。两次命中独立结算。'},
  {key:'R',name:'岩鹰',tag:'重载单发',color:'#eb9971',note:'两格换一次重击。每枚在机时滚转上限降低 2.5 个百分点并增加阻力，离架即卸重。'},
  {key:'P',name:'双岚',tag:'机炮吊舱',color:'#ffc184',note:'默认随主炮齐射，一次三对，弹道在 430 米交汇。主炮装填或过热时仍可开火。关闭联动不卸重。'},
  {key:'F',name:'诱饵舱',tag:'额外储备',color:'#dbada0',note:'每舱多一次诱饵，最多两舱。适合想要多一次脱身机会的飞行员。'},
  {key:'B',name:'加力舱',tag:'持续机动',color:'#f5df84',note:'每舱增加 25% 加力储量，最多两舱。峰值推力不变，适合长时间高速飞行。'}
] as const
export type Module=typeof rows[number]['key']
export const plans=[
  {name:'均衡',pack:'MMMMSSLB'},
  {name:'炮战',pack:'PPMMSSSS'},
  {name:'长航',pack:'MMSLFFBB'},
  {name:'纯净',pack:'MMMMMMMM'}
] as const
// Featured hangar recipes include a preferred group. Choosing one never
// changes the primary or the airframe.
export const recipes=[
  {name:'均衡',pack:plans[0].pack,first:'standard'},
  {name:'缠斗',pack:'MMSSSSNF',first:'swift'},
  {name:'双发',pack:'DDDDMSNB',first:'twin'},
  {name:'重载',pack:'RRMSLLNB',first:'comet'},
  {name:'擦击',pack:'MMSSNNFB',first:'nova'},
  {name:'远巡',pack:'MMSSLLBB',first:'horizon'},
  {name:'炮战',pack:plans[1].pack,first:'standard'},
  {name:'长航',pack:plans[2].pack,first:'standard'}
] as const
export const defaultPack=plans[0].pack
export const isSpecial=(id:Missile):id is Special=>Object.hasOwn(glyph,id)
export const isPrimary=(id:Gun)=>primaryIds.some(k=>k===id)
export const copies=(pack:string,key:Module)=>{
  let n=0
  for(const c of pack)if(c===key)n++
  return n
}
export const widthOf=(key:Module)=>key==='P'||key==='D'||key==='R'?2:1
export const maxGroups=(key:Module)=>key==='P'?1:'NDRFB'.includes(key)?2:8
export const units=(pack:string,key:Module)=>Math.floor(copies(pack,key)/widthOf(key))
export const cardFor=(key:string)=>specials.find(id=>glyph[id]===key)
export const singlePack=(id:Special)=>glyph[id].repeat(maxGroups(glyph[id])*widthOf(glyph[id])).padEnd(slots,'-')
export const heavyCount=(stock?:string)=>stock?units(stock,'R'):0
export const rollFactor=(stock?:string)=>1-.025*heavyCount(stock)
export const occupied=(pack:string)=>pack.replaceAll('-','').length
export const totalStores=(pack:string)=>copies(pack,'M')+copies(pack,'S')+copies(pack,'L')+copies(pack,'N')+copies(pack,'D')+heavyCount(pack)
export const nextType=(pack:string,current?:Missile)=>{
  const start=current&&isSpecial(current)?specials.indexOf(current)+1:0
  for(let i=0;i<specials.length;i++){
    const id=specials[(start+i)%specials.length]
    if(units(pack,glyph[id]))return id
  }
  return undefined
}
// P uses the outer pair. The rest of the board is packed in a fixed
// order, independent of the sequence of edits, with empty slots last.
export function parsePack(value:unknown):string|undefined{
  if(typeof value!=='string'||!value.length||value.length>slots)return
  const s=value.toUpperCase()
  if(!/^[PDRMSLNFB-]+$/.test(s))return
  const order=['P','D','R','M','S','L','N','F','B'] as const
  let result=''
  for(const key of order){
    const n=copies(s,key),size=widthOf(key)
    if(n%size||n>maxGroups(key)*size)return
    result+=key.repeat(n)
  }
  return result.padEnd(slots,'-')
}
export function adjust(pack:string,key:Module,by:-1|1){
  const group=key.repeat(widthOf(key))
  const source=by===1?'-'.repeat(group.length):group
  if(!pack.includes(source))return pack
  return parsePack(pack.replace(source,by===1?group:'-'.repeat(group.length)))??pack
}
export function packed(kit:Kit,value:string):Kit{
  const pack=parsePack(value)??defaultPack
  const missile=isSpecial(kit.missile)&&pack.includes(glyph[kit.missile])?kit.missile:nextType(pack)??'standard'
  return {jet:kit.jet,gun:isPrimary(kit.gun)?kit.gun:'classic',missile,pack}
}
export function describePack(pack:string){
  return rows.flatMap(({key,name})=>{
    const n=units(pack,key)
    return n?[name+(key==='P'?'':'×'+n)]:[]
  }).join(' · ')||'空载'
}
export const packReserve=(pack?:string)=>pack?1+copies(pack,'B')*.25:1
export const packFlares=(pack?:string)=>pack?copies(pack,'F'):0
export const hasPod=(pack?:string)=>!!pack?.includes('P')
export const activeCount=(stock:string,id:Missile)=>isSpecial(id)?units(stock,glyph[id]):0
// Order seen from the hangar's nose-on view. The R marker on the opposite
// wing reserves budget, not an additional object. Empty slots never shift.
export const wingOrder=[1,3,5,7,6,4,2,0] as const
export const wingName=(i:number)=>(i%2?'右':'左')+(4-(i>>1))
export const reserved=(slot:number)=>slot%2!==((slot>>1)%2)
export const START_EMPTY='--------'

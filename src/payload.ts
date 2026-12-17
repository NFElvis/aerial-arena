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
export const pointsByCard={standard:34,swift:26,horizon:38,nova:24,twin:22,comet:48}
export const grazePoints=8
export const secondBeat=22
export const rows=[
  {key:'M',name:'青隼',tag:'通用',color:'#9cdfff',note:'单次离架，节奏稳定。想把注意力放在飞行上，从这款开始。'},
  {key:'S',name:'雨燕',tag:'近身追击',color:'#86dbb6',note:'首枚落空，下一枚雨燕可提前接上。每次追击只有一次补发机会，换组即放弃。'},
  {key:'L',name:'长空',tag:'远距起手',color:'#c4adff',note:'开局预热 9 秒，只在远距离可用。独立恢复，飞行结束后即可换组接战。'},
  {key:'N',name:'碎云',tag:'擦伤判定',color:'#f6c681',note:'掠过可能造成轻伤，正中与擦伤只算一次。擦伤只有一小簇火星，正中的冲击更重。'},
  {key:'D',name:'叠羽',tag:'错拍双发',color:'#dea6a2',note:'一次按键，两翼先后离架。第二枚跟随此时的机身姿态，两次结果独立，整组共用一次冷却。'},
  {key:'R',name:'岩鹰',tag:'重载单发',color:'#eb9971',note:'两格只带一枚。每枚在机时滚转上限降低 4 个百分点，并增加阻力。离架即卸重，保留鼠标响应。'},
  {key:'P',name:'双岚',tag:'机炮吊舱',color:'#ffc184',note:'两翼各一门机炮，点一次打完三对，弹仓独立。切回主武器仍有滚转和阻力代价。'},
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
export const rollFactor=(stock?:string)=>1-.04*heavyCount(stock)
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

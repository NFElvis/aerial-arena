// Match equipment is an immutable eight-character board. A snapshot can
// share its strings with the replay, but never a mutable inventory array.
import type {Gun,Kit,Missile} from './catalog.ts'

export const slots=8
export const primaryIds=['classic','stream','heavy','laser'] as const
export const specials=['standard','swift','horizon'] as const
export type Special=typeof specials[number]
export const glyph={standard:'M',swift:'S',horizon:'L'} as const
// Arcade condition points for the 0.31 board only. Historical fixtures
// use the previous scoring table to keep the comparison reproducible.
export const pointsByCard={standard:34,swift:26,horizon:38}
export const rows=[
  {key:'M',name:'青隼',tag:'通用',color:'#9cdfff',note:'常规主力。兼顾不同距离，适合第一次试飞。'},
  {key:'S',name:'雨燕',tag:'格斗',color:'#65e4c5',note:'近身交锋型，适合喜欢贴身缠斗的飞行员。'},
  {key:'L',name:'长空',tag:'远距',color:'#c4adff',note:'远距离专用。可以只带一枚，把空间留给其他选择。'},
  {key:'P',name:'双岚',tag:'吊舱 · 占两格',color:'#ffc184',note:'成对安装，弹仓独立。会增加阻力、降低滚转速度，切回主武器后仍然生效。'},
  {key:'F',name:'诱饵舱',tag:'每舱 +1 次',color:'#ff9378',note:'额外增加 1 次诱饵储备。最多安装两舱。'},
  {key:'B',name:'加力舱',tag:'每舱 +25%',color:'#f5df84',note:'每舱增加 25% 加力储量，恢复速度和最大推力不变。最多安装两舱。'}
] as const
export type Module=typeof rows[number]['key']
export const plans=[
  {name:'均衡',pack:'MMMMSSLB'},
  {name:'双岚',pack:'PPMMSSSS'},
  {name:'长航',pack:'MMSLFFBB'},
  {name:'纯净',pack:'MMMMMMMM'}
] as const
export const defaultPack=plans[0].pack
export const isSpecial=(id:Missile):id is Special=>Object.hasOwn(glyph,id)
export const isPrimary=(id:Gun)=>primaryIds.some(k=>k===id)
export const copies=(pack:string,key:Module)=>{
  let n=0
  for(const c of pack)if(c===key)n++
  return n
}
export const units=(pack:string,key:Module)=>copies(pack,key)/(key==='P'?2:1)
export const occupied=(pack:string)=>pack.replaceAll('-','').length
export const totalStores=(pack:string)=>copies(pack,'M')+copies(pack,'S')+copies(pack,'L')
export const nextType=(pack:string,current?:Missile)=>{
  const start=current&&isSpecial(current)?specials.indexOf(current)+1:0
  for(let i=0;i<specials.length;i++){
    const id=specials[(start+i)%specials.length]
    if(pack.includes(glyph[id]))return id
  }
  return undefined
}
// P uses the outer pair. The rest of the board is packed in a fixed
// order, independent of the sequence of edits, with empty slots last.
export function parsePack(value:unknown):string|undefined{
  if(typeof value!=='string'||!value.length||value.length>slots)return
  const s=value.toUpperCase()
  if(!/^[PMSLFB-]+$/.test(s)||![0,2].includes(copies(s,'P'))||copies(s,'F')>2||copies(s,'B')>2)return
  return (['P','M','S','L','F','B'] as const).map(k=>k.repeat(copies(s,k))).join('').padEnd(slots,'-')
}
export function adjust(pack:string,key:Module,by:-1|1){
  const group=key==='P'?'PP':key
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
export const activeCount=(stock:string,id:Missile)=>isSpecial(id)?copies(stock,glyph[id]):0
export const START_EMPTY='--------'

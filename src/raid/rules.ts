import {arenaIds,type Arena} from '../catalog.ts'
import type {RaidConfig,EntryPlan} from './types.ts'

// The new formation rules are independent of the R12 ace scenario.
// Never let optional metadata silently change an archived map.
export const formations:Record<EntryPlan,string>={cruise:'并列进场',cover:'高低掩护',pincer:'两翼展开',trail:'前后梯次'}
export function isEntry(x:unknown):x is EntryPlan{return typeof x==='string'&&Object.hasOwn(formations,x)}
export const battleLimit=360*60
export function battleMap(c:RaidConfig):Arena{
  for(const [plan,count] of [[c.entry,c.team?.length],[c.redEntry,c.rivals?.length]] as const)
    if(plan!==undefined&&(c.rules!=='R15B'||!c.rivals||!count||count<2||!isEntry(plan)))throw Error('进场队形限 R15B 普通战的多机编队')
  if(!since(c.rules,13))return 'coast'
  if(since(c.rules,14)&&!c.rivals){
    if(c.limit>14400||c.map&&c.map!=='coast'||c.redPaints!==undefined)throw Error(c.rules+' 王牌挑战限云岬群岛，时限不超过 240 秒')
    return 'coast'
  }
  const map=c.map===undefined?'coast':c.map
  if(!c.rivals||c.boss!=='spar'||!arenaIds.includes(map)||c.limit>battleLimit)
    throw Error(c.rules+' 仅支持六战区普通对战，时限不超过 360 秒')
  if(c.redPaints!==undefined&&(!Array.isArray(c.redPaints)||c.redPaints.length!==c.rivals.length||
    !c.redPaints.every(id=>Number.isInteger(id)&&id>=0&&id<=0xffffffff+256)))
    throw Error('红队涂装与机位不匹配')
  return map
}

// Unversioned practice recordings use the original R1 simulation.
export function since(rules:RaidConfig['rules'],revision:number){
  return rules!==undefined&&(rules==='R15B'?15:Number(rules.slice(1)))>=revision
}

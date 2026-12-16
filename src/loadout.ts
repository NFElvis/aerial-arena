import {configure,fromLink,type Arena,type Kit,type Setup} from './catalog.ts'
import {packed,parsePack} from './payload.ts'

export type Side='blue'|'red'

// Each editor owns just one part of the saved setup. Even if a trial changes
// the simulation's copy, cancelling still leaves both seats and the map intact.
export function loadout(saved:string,onChange:(config:Setup)=>void){
  let current=configure()
  try{current=configure(JSON.parse(saved))}catch{/* first visit */}
  const active=()=>configure(current)
  const commit=(next:Setup)=>{current=configure(next);onChange(active())}
  return {
    active,
    selectMap:(map:Arena)=>commit({...current,map}),
    equip:(side:Side,kit:Kit)=>commit({...current,[side]:kit}),
    preview(side:Side,kit:Kit,duel:boolean){
      const result=active()
      result[duel?side:'blue']={...kit}
      result.physics='realistic'
      return result
    }
  }
}

export function linkedDraft(kit:Kit,query?:URLSearchParams){
  const draft={...kit}
  if(query){
    const linked=fromLink(query)
    for(const k of ['jet','gun','missile'] as const)
      if(query.get(k)===linked.blue[k])Object.assign(draft,{[k]:linked.blue[k]})
    const pack=parsePack(query.get('pack'))
    if(pack)return packed({...draft,missile:linked.blue.missile},pack)
    if(query.has('missile')&&draft.pack&&query.get('missile')===linked.blue.missile)delete draft.pack
  }
  return draft
}

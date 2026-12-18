import {arenas,arenaIds,type Arena} from './catalog.ts'
import {climateBands} from './weather.ts'
import {EDGE,CEILING} from './core.ts'

declare const CARD_PHOTOS:Record<Arena,{photo:string,chart:string}>
const artwork=CARD_PHOTOS
export const airspacePhoto=(id:Arena)=>artwork[id].photo
const el=(id:string)=>document.getElementById(id)!

// The panorama and print share a map key with the simulation. Reuse the
// same six images as the list, without decoding or reloading on confirmation.
let selected:Arena|undefined
const pictures=new Map<Arena,HTMLImageElement>()
export function showAirspace(id:Arena){
  if(id===selected)return
  selected=id
  let picture=pictures.get(id)
  if(!picture){
    picture=new Image()
    picture.alt=''
    picture.src=artwork[id].photo
    el('sortieArt').append(picture)
    pictures.set(id,picture)
  }
  for(const [key,img] of pictures)img.classList.toggle('active',key===id)
}

export function arenaPicker(confirm:(id:Arena)=>void){
  let picked:Arena=arenaIds[0]
  const list=el('mapChoices')
  const cards=arenaIds.map((id,i)=>{
    const spec=arenas[id],card=document.createElement('button')
    card.type='button'
    card.setAttribute('aria-label',spec.name)
    card.innerHTML='<span class="mapPicture"></span><span class="mapIndex">0'+(i+1)+'</span>'+
      '<span class="mapNames"><b>'+spec.name+'</b><small>'+spec.tag+'</small></span>'+
      '<svg aria-hidden="true"><use href="#tick"/></svg>'
    card.querySelector<HTMLElement>('.mapPicture')!.style.backgroundImage='url("'+artwork[id].photo+'")'
    card.onclick=()=>select(id,false)
    list.append(card)
    return card
  })
  function select(id:Arena,focus:boolean){
    picked=id
    showAirspace(id)
    for(const [i,b] of cards.entries()){
      const current=arenaIds[i]===picked
      b.setAttribute('aria-pressed',String(current))
      b.tabIndex=current?0:-1
      if(current&&focus)b.focus({preventScroll:true})
    }
    if(focus)cards[arenaIds.indexOf(picked)].scrollIntoView({block:'nearest'})
    el('mapName').textContent=arenas[id].name
    el('mapNote').textContent=arenas[id].note
    const ordinal=(i:number)=>String(i).padStart(2,'0')
    el('mapCount').textContent=ordinal(arenaIds.indexOf(id)+1)+'  /  '+ordinal(arenaIds.length)
    el('mapInfo').textContent=arenas[id].tag+'　 /　起飞 '+arenas[id].alt+' m　 /　云底 '+climateBands[id].base+' m'
    el('zonePrint').style.backgroundImage='url("'+artwork[id].chart+'")'
    el('zonePrint').title='空域半径 '+EDGE/1000+' 公里 · 高度上限 '+CEILING+' 米'
  }
  const apply=()=>confirm(picked)
  el('useMap').onclick=apply
  el('randomMap').onclick=()=>{
    const choices=arenaIds.filter(id=>id!==picked)
    select(choices[Math.floor(Math.random()*choices.length)],false)
  }
  return {
    open:(id:Arena)=>select(id,false),
    key(e:KeyboardEvent){
      if(e.metaKey||e.ctrlKey||e.altKey)return false
      const cols=getComputedStyle(list).gridTemplateColumns.split(' ').length
      const n=arenaIds.length,i=arenaIds.indexOf(picked)
      const vertical=cols===arenaIds.length?1:cols
      const step=({ArrowRight:1,ArrowLeft:-1,ArrowUp:-vertical,ArrowDown:vertical} as Record<string,number>)[e.code]
      if(step)select(arenaIds[(i+step+n)%n],true)
      else if((e.code==='Enter'||e.code==='NumpadEnter')&&
          (document.activeElement===document.body||list.contains(document.activeElement))){
        if(!e.repeat)apply()
      }else return false
      e.preventDefault()
      return true
    }
  }
}

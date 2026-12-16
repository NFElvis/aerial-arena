import {HORIZON_FAR_DAMAGE,capacity,configure,gunIds,guns,missileIds,missiles,type Kit,type Setup} from './catalog.ts'
import {fleet,jetIds,jetName,type Airframe} from './fleet.ts'
import {iconPaths} from './planform.ts'
import {linkedDraft,type Side} from './loadout.ts'
import {performancePanel} from './performancePanel.ts'
import type {Parking} from './parking.ts'

const el=(id:string)=>document.getElementById(id)!
const tabs=['jet','gun','missile'] as const
const ids={jet:jetIds,gun:gunIds,missile:missileIds}
const buttons={jet:'chooseJet',gun:'chooseGun',missile:'chooseMissile'}
const sample=<T>(items:T[])=>items[Math.floor(Math.random()*items.length)]
const seconds=(frames:number)=>+(frames/60).toFixed(2)+' 秒'
type Actions={
  read:()=>Setup
  finish:(side:Side,kit?:Kit)=>void
  inspect:(kit:Kit,side:Side,query?:URLSearchParams)=>void
  fly:(kit:Kit,side:Side,duel:boolean)=>void
  cancelExport:()=>void
}

export function preparation(scene:Parking,actions:Actions){
  const panel=el('prep'),lobby=el('lobby'),list=el('prepChoices')
  let base=actions.read().blue,draft={...base},side:Side='blue',tab:keyof Kit='jet',comparing=false
  const perf=performancePanel((id:Airframe)=>{draft.jet=id;display()})
  const reveal=()=>{
    const choices=comparing?el('fleetRows'):list
    choices.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  function display(){
    scene.show(draft,side==='red')
    const spec=fleet[draft.jet],g=guns[draft.gun],m=missiles[draft.missile]
    el('prepTitle').textContent=tab==='jet'?spec.name:tab==='gun'?g.name:m.name
    el('prepType').textContent=tab==='jet'?spec.code+'  ·  '+spec.role+'  ·  '+spec.design:
      tab==='gun'?g.tag:m.tag
    el('prepNote').textContent=tab==='jet'?spec.note:tab==='gun'?g.note:m.note
    el('prepLoad').textContent=jetName(draft.jet)+'　/　'+g.name+'　/　'+m.name
    for(const child of list.querySelectorAll('button'))child.setAttribute('aria-pressed',String(child.dataset.id===draft[tab]))
    if(tab==='jet')perf.show(draft.jet,base.jet)
    else{
      const damage=tab==='gun'?(draft.gun==='pod'?'2 × 2':g.damage):
        (m.cost===2?m.damage/2+' × 2':draft.missile==='nova'?'26 / 44':
          draft.missile==='horizon'?HORIZON_FAR_DAMAGE+' / '+m.damage:m.damage)
      const stats=tab==='gun'?[['伤害',damage],['弹量',g.clip],['装填',seconds(g.reload)]]:
        [['伤害',damage],['携带',capacity(draft.gun)/m.cost+(m.cost>1?' 组':' 枚')],['锁定',seconds(m.lock)],['冷却',seconds(m.cycle)]]
      el('gearStats').innerHTML=stats.map(([name,value])=>'<div><span>'+name+'</span><b>'+value+'</b></div>').join('')
    }
  }
  function compare(on:boolean){
    comparing=on&&tab==='jet'
    if(!comparing)actions.cancelExport()
    panel.classList.toggle('comparing',comparing)
    list.hidden=comparing
    el('compareSheet').hidden=!comparing
    el('compareLabel').textContent=comparing?'机型列表':'五机对比'
    el('compareFleet').setAttribute('aria-expanded',String(comparing))
    reveal()
  }
  function page(target:keyof Kit,opening=false){
    if(opening||(target==='jet')!==(tab==='jet'))scene.move(true,target!=='jet')
    tab=target
    panel.dataset.category=tab
    for(const key of tabs)el(buttons[key]).setAttribute('aria-pressed',String(key===tab))
    el('performance').hidden=tab!=='jet'
    el('gearStats').hidden=tab==='jet'
    list.replaceChildren()
    const row=(id:string,icon:string,title:string,tag:string)=>{
      const b=document.createElement('button')
      b.dataset.id=id
      b.innerHTML=icon+'<b>'+title+'</b><small>'+tag+'</small>'
      b.onclick=()=>{Object.assign(draft,{[target]:id});display()}
      list.append(b)
    }
    if(tab==='jet'){
      for(const id of jetIds){
        const p=iconPaths(id)
        row(id,'<svg viewBox="-11 -13 22 23" aria-hidden="true">'+[p.wing,p.body,p.fin].map(d=>'<path d="'+d+'"/>').join('')+'</svg>',
          '<span>'+fleet[id].code+'</span>'+fleet[id].name,fleet[id].role)
      }
    }else{
      const items=tab==='gun'?gunIds.map(id=>[id,guns[id]] as const):missileIds.map(id=>[id,missiles[id]] as const)
      for(const [i,[id,spec]] of items.entries())row(id,'<i>0'+(i+1)+'</i>',spec.name,spec.tag)
    }
    display()
    list.scrollTop=0
    compare(false)
  }
  function leave(){
    actions.cancelExport()
    panel.hidden=true
    lobby.classList.remove('preparing')
    scene.move(false)
  }
  function end(commit=false){
    leave()
    actions.finish(side,commit?{...draft}:undefined)
    scene.show(actions.read().blue)
  }
  function inspect(query?:URLSearchParams){
    actions.cancelExport()
    actions.inspect({...draft},side,query)
  }
  for(const key of tabs)el(buttons[key]).onclick=()=>page(key)
  // A mouse selection followed by Enter means "confirm". Preserve focus
  // for native keyboard and assistive activation (click detail is zero).
  panel.addEventListener('click',event=>{
    const active=document.activeElement
    if(event.detail&&active instanceof HTMLButtonElement&&panel.contains(active))active.blur()
  })
  el('leavePrep').onclick=()=>end()
  el('savePrep').onclick=()=>end(true)
  el('compareFleet').onclick=()=>compare(!comparing)
  el('inspectModel').onclick=()=>inspect()
  el('manualJet').onclick=()=>{actions.cancelExport();actions.fly({...draft},side,false)}
  el('previewKit').onclick=()=>{actions.cancelExport();actions.fly({...draft},side,true)}
  el('copyKit').onclick=()=>{draft={...actions.read()[side==='blue'?'red':'blue']};display();reveal()}
  el('defaultKit').onclick=()=>{draft=configure().blue;display();reveal()}
  el('randomKit').onclick=()=>{
    const choices=(ids[tab] as readonly string[]).filter(id=>id!==draft[tab])
    if(!choices.length)return
    Object.assign(draft,{[tab]:sample(choices)})
    display();reveal()
  }
  return {
    open(target:Side,watch:boolean,query?:URLSearchParams){
      side=target
      base=actions.read()[side]
      draft=linkedDraft(base,query)
      el('prepHeading').textContent=watch?(target==='blue'?'蓝方整备':'红方整备'):target==='blue'?'战机整备':'对手整备'
      el('copyKit').hidden=side==='blue'&&!watch
      el('copyKit').textContent=watch?(target==='blue'?'沿用红方':'沿用蓝方'):'沿用我的配置'
      panel.hidden=false;lobby.classList.add('preparing')
      page(query?.get('hangar')==='arms'?(query.has('missile')?'missile':'gun'):'jet',true)
      if(query?.get('hangar')==='chart')compare(true)
      if(query?.has('pose'))inspect(query)
    },
    close(){if(!panel.hidden)end()},
    key(ev:KeyboardEvent){
      if(panel.hidden)return false
      if(ev.altKey||ev.ctrlKey||ev.metaKey)return true
      const {code}=ev
      if(code==='Escape'){if(!ev.repeat)comparing?compare(false):end()}
      else if(code==='KeyC'&&tab==='jet'){if(!ev.repeat)compare(!comparing)}
      else if(['ArrowLeft','ArrowRight'].includes(code))
        page(tabs[(tabs.indexOf(tab)+(code==='ArrowLeft'?2:1))%3])
      else if(['ArrowUp','ArrowDown'].includes(code)){
        const options=ids[tab] as readonly string[]
        const i=(options.indexOf(draft[tab])+(code==='ArrowUp'?options.length-1:1))%options.length
        Object.assign(draft,{[tab]:options[i]})
        display();reveal()
      }else if(code==='Enter'||code==='NumpadEnter'){
        if(ev.repeat){ev.preventDefault();return true}
        const active=document.activeElement
        if(lobby.contains(active)&&active?.matches('button')&&
          !active.matches('#prepChoices [aria-pressed=true],#fleetRows [aria-pressed=true]'))return true
        end(true)
      }else return true
      ev.preventDefault()
      if(panel.contains(document.activeElement))(document.activeElement as HTMLElement).blur()
      return true
    }
  }
}

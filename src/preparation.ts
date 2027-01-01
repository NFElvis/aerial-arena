import {roleNote} from './e7/aircraft.ts'
import {heavyDamage} from './e5/weapons.ts'
import {guns as trialGuns,laser,weaponNote} from './e8/weapons.ts'
import {envelopePanel} from './e2/panel.ts'
import type {TestPoint} from './e2/entry.ts'
import {paintRack} from './paintRack.ts'
import {playerPaint} from './paint.ts'
import {configure,guns,kitName,type Gun,type Kit,type Setup} from './catalog.ts'
import {HZ} from './core.ts'
import {defaultPack,singlePack,isSpecial,packed,primaryIds,specials} from './payload.ts'
import {packEditor} from './packEditor.ts'
import {fleet,jetIds,jetName,type Airframe} from './fleet.ts'
import {iconPaths} from './planform.ts'
import {linkedDraft,type Side} from './loadout.ts'
import {performancePanel} from './performancePanel.ts'
import type {Parking} from './parking.ts'

const el=(id:string)=>document.getElementById(id)!
const tabs=['jet','gun','missile','paint'] as const
type Tab=typeof tabs[number]
const ids={jet:jetIds,gun:primaryIds,missile:specials}
const buttons={jet:'chooseJet',gun:'chooseGun',missile:'chooseMissile',paint:'choosePaint'}
const sample=<T>(items:T[])=>items[Math.floor(Math.random()*items.length)]
export function gunStats(id:Gun,trial:boolean|'E6'=false){
  const g=(trial==='E6'?trialGuns:guns)[id]
  if(trial==='E6'&&id==='laser')return [
    ['近距每秒',laser.dps+' 点'],['射程',g.range+' m'],
    ['持续照射',laser.ticks/HZ+' 秒'],['过热恢复',laser.pause/HZ+' 秒']]
  const damage=id==='laser'?'1 → 3':trial===true&&id==='heavy'?heavyDamage:g.damage
  return [['单发',damage],['射程',g.range+' m'],['容量',g.clip],
    id==='laser'?['回充','自动']:['装填',+(g.reload/HZ).toFixed(2)+' 秒']]
}
export type PaintTarget={scope:string,kit:Kit,name:string}
import {united} from './missionHost.ts'
type Actions={
  mission?:()=>boolean
  redSeat?:()=>boolean
  firstCup:()=>boolean
  owner:(side:Side)=>string
  ephemeral:()=>void
  labels:()=>{cycleStore:string,swapPod:string}
  read:()=>Setup
  finish:(side:Side,kit?:Kit)=>void
  inspect:(kit:Kit,paint:number,query?:URLSearchParams)=>void
  fly:(kit:Kit,side:Side,duel:boolean,paint:number)=>void
  energy:(kit:Kit,paint:number,testPoint?:TestPoint)=>void
  target:(kit:Kit,paint:number,stores:boolean)=>void
  cancelExport:()=>void
}

export function preparation(scene:Parking,actions:Actions){
  const panel=el('prep'),lobby=el('lobby'),list=el('prepChoices')
  let base=actions.read().blue,draft={...base},side:Side='blue',tab:Tab='jet',comparing=false
  const rack=paintRack(display)
  let only:PaintTarget|undefined
  const editor=packEditor(el('packEditor'),()=>draft,kit=>{draft=kit;display()},actions.labels,(key,pin)=>scene.markStores(key,pin),actions.firstCup)
  const editKit=(kit:Kit)=>packed(kit,kit.pack??(isSpecial(kit.missile)?singlePack(kit.missile):defaultPack))
  const perf=performancePanel((id:Airframe)=>{draft.jet=id;display()})
  const reveal=()=>{
    if(tab==='missile')return
    if(tab==='paint'){rack.reveal();return}
    const choices=comparing?el('fleetRows'):list
    choices.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  // Keep the current aircraft visible when rotating a narrow screen.
  window.addEventListener('resize',()=>{if(!panel.hidden&&tab==='jet')reveal()})
  function display(){
    rack.sync(draft.jet)
    scene.show(draft,actions.redSeat?.()?1:rack.chosen())
    const cup=actions.firstCup()
    const spec=fleet[draft.jet],g=(cup?guns:trialGuns)[draft.gun]
    el('prepLoad').textContent=jetName(draft.jet)+'  /  '+kitName(draft)
    el('prepLoad').title=el('prepLoad').textContent!
    if(tab==='missile'){editor.show();return}
    if(tab==='paint'){rack.show();return}
    el('prepTitle').textContent=tab==='jet'?spec.name:g.name
    el('prepType').textContent=tab==='jet'?spec.code+'  ·  '+spec.role+'  ·  '+spec.design:g.tag
    el('prepNote').textContent=tab==='jet'?(cup?spec.note:roleNote[draft.jet]):cup?g.note:weaponNote(draft.gun)
    if(united&&!cup){
      if(tab==='jet')el('prepNote').textContent=spec.role+'　·　'+spec.design
      else if(tab==='gun'){
        const mission=actions.mission?.()
        el('prepNote').textContent={
          pod:g.note,burst:g.note,
          heavy:mission?'相对炮口速度 1,140 米/秒。发射间隔 0.73 秒。':'弹速 1,290 米/秒。发射间隔 0.73 秒。',
          laser:'持续照射，距离越远伤害越低。过热后冷却 2 秒。',
          classic:'每秒 15 发。前四发散布较小。'+(mission?'相对炮口速度 1,410 米/秒。':''),
          stream:'起转 0.30 秒，满速每秒 30 发。'+(mission?'相对炮口速度 1,410 米/秒。':'')
        }[draft.gun]
      }
    }
    for(const child of list.querySelectorAll('button'))child.setAttribute('aria-pressed',String(child.dataset.id===draft[tab]))
    if(tab==='jet')perf.show(draft.jet,base.jet)
    else{
      el('gearStats').innerHTML=gunStats(draft.gun,cup?false:'E6').map(([name,value])=>'<div><span>'+name+'</span><b>'+value+'</b></div>').join('')
    }
  }
  function compare(on:boolean){
    comparing=on&&tab==='jet'
    if(!comparing)actions.cancelExport()
    panel.classList.toggle('comparing',comparing)
    list.hidden=comparing||tab==='missile'||tab==='paint'
    el('compareSheet').hidden=!comparing
    el('compareLabel').textContent=comparing?'机型列表':'五机对比'
    el('compareFleet').setAttribute('aria-expanded',String(comparing))
    reveal()
  }
  function page(target:Tab,opening=false){
    if(only&&target!=='paint'||rack.busy()||actions.redSeat?.()&&target==='paint')return
    const body=(t:Tab)=>t==='jet'||t==='paint'
    if(opening||body(target)!==body(tab))scene.move(true,!body(target))
    if(target!=='missile')scene.markStores()
    tab=target
    panel.dataset.category=tab
    for(const key of tabs)el(buttons[key]).setAttribute('aria-pressed',String(key===tab))
    el('performance').hidden=tab!=='jet'
    const test=el('energyTest')
    test.hidden=tab==='paint'||tab!=='jet'&&actions.firstCup()||united&&tab==='jet'
    test.textContent=tab==='jet'?'急转对比':'靶场试射'
    test.title=tab==='jet'?'当前配置从 916 km/h 入弯，比较 E8 与 E6 的实际航迹':'驾驶当前配置攻击无武装靶机，不影响战绩'
    el('curveOpen').hidden=tab!=='jet'
    el('gearStats').hidden=tab!=='gun'
    el('packEditor').hidden=tab!=='missile'
    el('paintPanel').hidden=tab!=='paint'
    if(tab==='missile')editor.reset()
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
    }else if(tab==='gun'){
      const cards=actions.firstCup()?guns:trialGuns
      for(const [i,id] of primaryIds.entries())row(id,'<i>0'+(i+1)+'</i>',cards[id].name,cards[id].tag)
    }
    display()
    list.scrollTop=0
    compare(false)
  }
  function leave(){
    if(envelope.active)envelope.close()
    actions.cancelExport()
    scene.markStores()
    panel.hidden=true
    lobby.classList.remove('preparing')
    scene.move(false)
  }
  function end(commit=false){
    if(commit&&rack.busy())return
    const persistent=!commit||actions.redSeat?.()||rack.save()
    rack.close()
    leave()
    scene.show(actions.read().blue)
    actions.finish(side,commit&&!only?{...draft}:undefined)
    if(!persistent)actions.ephemeral()
    only=undefined
  }
  function inspect(query?:URLSearchParams){
    actions.cancelExport()
    actions.inspect({...draft},rack.chosen(),query)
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
  const trial=(point?:TestPoint)=>{actions.cancelExport();actions.energy({...draft},rack.chosen(),point)}
  const envelope=envelopePanel(trial)
  el('curveOpen').onclick=()=>envelope.show(draft)
  el('energyTest').onclick=()=>{
    if(tab==='jet')trial()
    else if((tab==='gun'||tab==='missile')&&!actions.firstCup()){
      actions.cancelExport()
      actions.target({...draft},rack.chosen(),tab==='missile')
    }
  }
  el('manualJet').onclick=()=>{actions.cancelExport();actions.fly({...draft},side,false,rack.chosen())}
  el('previewKit').onclick=()=>{actions.cancelExport();actions.fly({...draft},side,true,rack.chosen())}
  el('copyKit').onclick=()=>{draft=editKit(actions.read()[side==='blue'?'red':'blue']);editor.reset();display();reveal()}
  el('defaultKit').onclick=()=>{if(tab==='paint'){rack.clear();return}draft=packed({...configure().blue,jet:draft.jet},defaultPack);editor.reset();display();reveal()}
  el('randomKit').onclick=()=>{
    if(tab==='missile'){editor.random();return}
    if(tab==='paint'){rack.random();return}
    const field=tab,choices=(ids[field] as readonly string[]).filter(id=>id!==draft[field])
    Object.assign(draft,{[tab]:sample(choices)})
    display();reveal()
  }
  return {
    envelope,
    current:()=>({kit:{...draft},paint:rack.chosen()}),
    apply(kit:Kit,paint?:number){
      draft=editKit(kit);editor.reset();rack.sync(draft.jet)
      if(paint!==undefined&&!actions.redSeat?.())rack.choose(paint)
      display();reveal()
    },
    open(target:Side,watch:boolean,query?:URLSearchParams,owner?:PaintTarget){
      only=owner
      panel.classList.toggle('paintOnly',!!only)
      side=target
      base=only?.kit??actions.read()[side]
      draft=editKit(linkedDraft(base,query))
      rack.reset(only?.scope??(watch?actions.owner(side):playerPaint(side)),draft.jet,side==='red'?1:0)
      el('savePrep').firstChild!.textContent=only?'确认涂装 ':'确认整备 '
      el('prepHeading').textContent=only?only.name+' · 涂装':actions.firstCup()?(united?'首届整备':'首届整备 · 试飞用 E8'):watch?(target==='blue'?'蓝方整备':'红方整备'):target==='blue'?'战机整备':'对手整备'
      el('copyKit').hidden=!!only||side==='blue'&&!watch
      el('copyKit').textContent=watch?(target==='blue'?'沿用红方':'沿用蓝方'):'沿用我的配置'
      panel.hidden=false;lobby.classList.add('preparing')
      page(only||query?.get('hangar')==='paint'?'paint':query?.get('hangar')==='arms'?(query.has('gun')&&!query.has('pack')&&!query.has('missile')?'gun':'missile'):'jet',true)
      if(query?.get('hangar')==='chart')compare(true)
      if(query?.has('pose'))inspect(query)
      else if(!only&&query?.get('hangar')==='jets'&&query.get('curve')==='1')envelope.show(draft)
    },
    close(){if(!panel.hidden)end()},
    key(ev:KeyboardEvent){
      if(panel.hidden)return false
      if(ev.altKey||ev.ctrlKey||ev.metaKey)return true
      if(actions.mission?.()&&ev.code==='KeyC')return true
      const {code}=ev
      if(code==='Escape'){if(!ev.repeat)comparing?compare(false):end()}
      else if(code==='KeyC'&&tab==='jet'){if(!ev.repeat)compare(!comparing)}
      else if(rack.busy())return true
      else if(tab==='paint'&&['ArrowUp','ArrowDown'].includes(code))
        rack.move(code==='ArrowUp'?-1:1)
      else if(['ArrowLeft','ArrowRight'].includes(code)){
        const n=actions.redSeat?.()?tabs.length-1:tabs.length
        page(tabs[(tabs.indexOf(tab)+(code==='ArrowLeft'?n-1:1))%n])
      }
      else if(tab==='missile'&&['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(code))
        editor.edit(code==='Equal'||code==='NumpadAdd'?1:-1)
      else if(tab==='missile'&&['ArrowUp','ArrowDown'].includes(code))editor.move(code==='ArrowUp'?-1:1)
      else if(tab!=='paint'&&['ArrowUp','ArrowDown'].includes(code)){
        const options=ids[tab] as readonly string[]
        const i=(options.indexOf(draft[tab])+(code==='ArrowUp'?options.length-1:1))%options.length
        Object.assign(draft,{[tab]:options[i]})
        display();reveal()
      }else if(code==='Enter'||code==='NumpadEnter'){
        if(ev.repeat){ev.preventDefault();return true}
        const active=document.activeElement
        if(lobby.contains(active)&&active?.matches('button')&&
          !active.matches('#prepChoices [aria-pressed=true],#fleetRows [aria-pressed=true],#paintList [aria-pressed=true]'))return true
        end(true)
      }else return true
      ev.preventDefault()
      if(panel.contains(document.activeElement))(document.activeElement as HTMLElement).blur()
      return true
    }
  }
}

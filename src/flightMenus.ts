import type {Plane} from './core.ts'
import {arenas} from './venues.ts'
import {jetName} from './fleet.ts'
import {components,availableThrust,damageFocus,partName,remaining,statusLine} from './damage.ts'
import {conditionInk,diagramSvg} from './airframeDiagram.ts'
import {throttlePercent} from './flightInstruments.ts'

export function inspection(a:Plane,time:string,mode:string,root:Document|ShadowRoot=document){
  const get=(id:string)=>root.getElementById(id)!
  get('pauseZone').textContent=arenas[a.map].name+' / '+mode
  get('pauseTime').textContent=time
  get('inspectName').textContent=jetName(a.jet)
  get('inspectLife').textContent=Math.round(a.life)+'%'
  get('inspectLife').style.color=conditionInk(1-a.life/100)
  const parts=components.filter(id=>a.realistic||id!=='hull')
  const stats=parts.map(id=>{
    const name=id==='engine'?(a.realistic?'动力舱耐久':'机身与动力'):partName[id]
    return '<div><span>'+name+'</span><b style="color:'+conditionInk(a[id])+'">'+remaining(a,id)+'%</b></div>'
  })
  get('inspectParts').innerHTML='<div class="airframePlot">'+diagramSvg(a.jet,a)+'</div><div class="partStats">'+stats.join('')+'</div>'
  const faults=a.realistic?damageFocus(a).filter(id=>id!=='engine').map(id=>statusLine(a,id)):[]
  get('inspectFaults').textContent=faults.join('\n')
  const speed=Math.round(a.speed*3.6),height=Math.round(a.y),throttle=throttlePercent(a)
  const stat=(label:string,value:number,unit:string)=>'<span>'+label+'<b>'+value+' <small>'+unit+'</small></b></span>'
  get('inspectData').innerHTML=stat('速度',speed,'km/h')+stat('高度',height,'m')+stat('油门',throttle,'%')+
    (a.realistic?stat(a.engine>=1?'应急推力':'可用推力',availableThrust(a),'%'):'')
}

// Keep native Tab and Enter behaviour, including on remapped keyboards.
export function pauseArrow(e:KeyboardEvent,root:Document|ShadowRoot=document){
  if(root.activeElement instanceof HTMLInputElement)return false
  if(e.altKey||e.metaKey||e.ctrlKey||!['ArrowUp','ArrowDown','Home','End'].includes(e.code))return false
  const items=Array.from(root.getElementById('paused')!.querySelectorAll<HTMLButtonElement>('button:not([hidden]):enabled')).filter(b=>b.getClientRects().length)
  const index=items.findIndex(b=>b===root.activeElement)
  const next=e.code==='Home'?0:e.code==='End'?items.length-1:
    index<0?0:(index+(e.code==='ArrowUp'?-1:1)+items.length)%items.length
  e.preventDefault()
  items[next]?.focus()
  return true
}

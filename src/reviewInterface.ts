// Preferences describe overlays only. The simulation and live pilot's
// instruments never consume them.
const labels={
  frame:'目标框',name:'名称与机型',distance:'距离',health:'对手机况',
  edge:'画外提示',aim:'准星与指向',
  match:'计时与视角',flight:'飞行仪表',radar:'小地图',status:'本机状态',
  alerts:'告警与事件',hit:'命中反馈',guides:'边界与俯视航迹'
}
type Layer=keyof typeof labels
export type ReviewLayers=Record<Layer,boolean>
const keys=Object.keys(labels) as Layer[]
const compact:Layer[]=['name','health','distance','edge','match','hit']
export function reviewLayers(raw=''):ReviewLayers{
  let saved:Partial<ReviewLayers>={}
  try{if(raw)saved=JSON.parse(raw)??{}}catch{/* Ignore damaged browser preferences. */}
  return Object.fromEntries(keys.map(key=>[key,saved[key]!==false])) as ReviewLayers
}
export const hasOverlay=(layers:ReviewLayers)=>keys.some(k=>layers[k])

const rates=[.25,.5,1,2,4]
export function stepRate(speed:number,dir:-1|0|1){
  if(!dir)return 1
  return rates[Math.max(0,Math.min(rates.length-1,rates.indexOf(speed)+dir))]
}

export function reviewInterface(layers:ReviewLayers,update:()=>boolean,onToggle:()=>void){
  const get=(id:string)=>document.getElementById(id)!
  const button=get('openLayers'),panel=get('layerMenu'),bar=get('bar')
  const fields=new Map<Layer,HTMLInputElement>()
  function change(){
    get('layerWarning').hidden=update()
  }
  for(const key of keys){
    const input=document.createElement('input'),label=document.createElement('label')
    input.type='checkbox';input.checked=layers[key]
    input.onchange=()=>{layers[key]=input.checked;change()}
    label.append(input,labels[key])
    get('layerOptions').append(label)
    fields.set(key,input)
  }
  for(const mode of ['all','compact','none']){
    get('layers-'+mode).onclick=()=>{
      for(const [k,el] of fields)el.checked=layers[k]=mode==='all'||mode==='compact'&&compact.includes(k)
      change()
    }
  }
  function close(restore=false){
    if(panel.hidden)return
    panel.hidden=true
    button.setAttribute('aria-expanded','false')
    if(restore)button.focus({preventScroll:true})
    onToggle()
  }
  function place(){
    if(panel.hidden)return
    const strip=bar.getBoundingClientRect()
    const high=strip.top-16,low=innerHeight-strip.bottom-16
    const room=Math.max(high,low)
    panel.style.maxHeight=Math.max(72,room)+'px'
    const top=high>=low?strip.top-8-panel.offsetHeight:strip.bottom+8
    panel.style.right=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,innerWidth*.027))+'px'
    panel.style.top=Math.max(8,top)+'px'
  }
  button.onclick=()=>{
    if(!panel.hidden){close(true);return}
    panel.hidden=false;panel.scrollTop=0
    button.setAttribute('aria-expanded','true')
    place();onToggle()
    fields.get('frame')!.focus({preventScroll:true})
  }
  get('closeLayers').onclick=()=>close(true)
  function outside(e:Event){
    if(!panel.hidden&&!panel.contains(e.target as Node)&&!button.contains(e.target as Node))close()
  }
  document.addEventListener('pointerdown',outside,true)
  document.addEventListener('focusin',outside,true)
  window.addEventListener('resize',place)
  function key(e:KeyboardEvent){
    if(panel.hidden)return false
    if(e.code==='Escape'){e.preventDefault();close(true);return true}
    if(!panel.contains(e.target as Node))return false
    if(e.code==='Enter'&&e.target instanceof HTMLInputElement){
      e.preventDefault();if(!e.repeat)e.target.click()
      return true
    }
    return e.code==='Tab'||e.code==='Space'||e.code==='Enter'||e.code.startsWith('Arrow')
  }
  return {close,place,key,get active(){return !panel.hidden}}
}

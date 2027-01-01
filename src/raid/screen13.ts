import type {Instruments} from './hud.ts'
const key='aa1.r13.layers'
const names={score:'队伍机况',labels:'战机标记',events:'交火动态',radar:'态势雷达',radio:'无线电'}
export type Layers13=Record<keyof typeof names,boolean>
const keys=Object.keys(names) as (keyof Layers13)[]
export function readLayers13():Layers13{
  let saved:Partial<Layers13>|null=null
  try{saved=JSON.parse(localStorage.getItem(key)??'null')}catch{}
  return Object.fromEntries(keys.map(k=>[k,saved?.[k]!==false])) as Layers13
}
export function controls13(host:ShadowRoot,hud:Instruments,finish:()=>void,hide:()=>void,capture:(ink:boolean)=>void){
  const d=document.createElement('dialog')
  d.id='layers13'
  d.innerHTML='<header><h2>观战界面</h2><button id="layerClose">关闭</button></header>'+
    '<div class="toggles13">'+keys.map(k=>'<label><input type="checkbox" name="'+k+'">'+names[k]+'</label>').join('')+'</div>'+
    '<div><button id="layerAll">全部</button><button id="layerLess">精简</button><button id="layerNone">无标记</button><button id="layerHide">隐藏界面</button></div>'+
    '<div><button id="photoFlag">保存带标记照片</button><button id="photoClean">保存纯画面</button></div>'
  const get=(id:string)=>d.querySelector<HTMLButtonElement>('#'+id)!
  const state=hud.layers
  function refresh(){
    for(const k of keys)d.querySelector<HTMLInputElement>('[name='+k+']')!.checked=state[k]
    try{localStorage.setItem(key,JSON.stringify(state))}catch{}
  }
  const preset=(on:string[])=>{for(const k of keys)state[k]=on.includes(k);refresh()}
  for(const k of keys){
    const box=d.querySelector<HTMLInputElement>('[name='+k+']')!
    box.checked=state[k]
    box.onchange=()=>{state[k]=box.checked;refresh()}
  }
  get('layerAll').onclick=()=>preset(keys)
  get('layerLess').onclick=()=>preset(['score','labels'])
  get('layerNone').onclick=()=>preset([])
  get('layerClose').onclick=()=>d.close()
  get('layerHide').onclick=()=>{d.close();hide()}
  get('photoClean').onclick=()=>capture(false)
  get('photoFlag').onclick=()=>capture(true)
  d.onclose=()=>{d.remove();finish()}
  host.append(d);d.showModal()
}

export function savePhoto13(canvas:HTMLCanvasElement,overlay:HTMLCanvasElement|undefined,name:string,notice:(v:string)=>void){
  const target=document.createElement('canvas')
  target.width=canvas.width;target.height=canvas.height
  const c=target.getContext('2d',{alpha:false})!
  c.drawImage(canvas,0,0)
  if(overlay)c.drawImage(overlay,0,0,target.width,target.height)
  target.toBlob(blob=>{
    if(!blob){notice('照片保存失败');return}
    const link=document.createElement('a')
    link.download=name+'.png';link.href=URL.createObjectURL(blob);link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  },'image/png')
}

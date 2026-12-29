import {create} from '../core.ts'
import {fleet} from '../fleet.ts'
import type {Kit} from '../catalog.ts'
import type {TestPoint} from './entry.ts'
import {envelopeFor} from './envelope.ts'
import {massOf} from './model.ts'
import {revision} from '../e8/revision.ts'

// Compute only when requested, once per loadout/altitude. Each point is
// evaluated with the actual force model, never inferred from the nameplate.
export function envelopePanel(trial:(point?:TestPoint)=>void){
  const get=(id:string)=>document.getElementById(id)!
  const box=get('envelope') as HTMLDialogElement
  const slider=get('curveSpeed') as HTMLInputElement
  const plot=get('curvePlot')
  const levels=[500,1500,3000]
  const levelKeys=Array.from(box.querySelectorAll<HTMLButtonElement>('[data-alt]'))
  let selected:Kit,index=1,curve:ReturnType<typeof envelopeFor>
  const x=(v:number)=>45+660*(v-150)/1350
  const y=(n:number)=>253-223*n/35
  const fmt=(v:number)=>String(Math.round(v))
  const read=(id:string,value:string)=>get(id).textContent=value
  function setSpeed(kmh:number){
    const i=Math.max(0,Math.min(curve.points.length-1,Math.round((kmh-curve.points[0].speed)/5)))
    const {speed,instant,steady,ps,levelPs}=curve.points[i]
    slider.value=String(speed)
    read('curveKmh',fmt(speed))
    read('curveFly','以 '+fmt(speed)+' km/h 试飞')
    get('curveFly').title='在海拔 '+levels[index]+' 米以当前空速开始自由飞行，满油门、不开加力'
    read('curveBurst',instant.toFixed(1)+'°/秒')
    read('curveHold',steady===null?'无法保速':steady.toFixed(1)+'°/秒')
    const outOfRange=levelPs<0?'全油门平飞也会减速':'速度过低，无法同时保速和定高'
    read('curveHint',steady===null?outOfRange:ps< -1?'全力转弯会消耗速度':ps>1?'转弯仍有剩余推力':'接近保速转弯极限')
    const pos=x(speed)
    get('curveCursor').setAttribute('transform','translate('+pos+' 0)')
    get('instantDot').setAttribute('cy',String(y(instant)))
    get('steadyDot').setAttribute('visibility',steady===null?'hidden':'visible')
    if(steady!==null)get('steadyDot').setAttribute('cy',String(y(steady)))
  }
  function update(previous?:number){
    const a=create(true,0,{blue:selected,physics:'realistic'}).p[0]
    a.y=levels[index]
    curve=envelopeFor(Object.assign(a,{flightModel:revision}))
    const {points,peak,best}=curve
    if(!points.length)throw Error('此配置没有可用的飞行数据')
    slider.min=String(points[0].speed)
    slider.max=String(points.at(-1)!.speed)
    // Account for the range thumb so the handle tracks the chart cursor.
    const left=x(points[0].speed),right=x(points.at(-1)!.speed)
    slider.style.marginLeft='calc('+left*100/740+'% - 8px)'
    slider.style.width='calc('+(right-left)*100/740+'% + 16px)'
    levelKeys.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)))
    read('curveJet',fleet[a.jet].code+' '+fleet[a.jet].name)
    read('curveLoad',revision+'  /  当前挂载  ·  '+(massOf(a)/1000).toFixed(2)+' 吨')
    read('curveTop',fmt(curve.top)+' km/h')
    read('instantPeak',fmt(peak.speed))
    read('steadyPeak',fmt(best.speed))
    const path=(key:'instant'|'steady')=>{
      let pen=false,line=''
      for(const p of points){
        const value=p[key]
        if(value===null){pen=false;continue}
        line+=(pen?'L':'M')+x(p.speed).toFixed(1)+' '+y(value).toFixed(2)
        pen=true
      }
      return line
    }
    get('instantPath').setAttribute('d',path('instant'))
    get('steadyPath').setAttribute('d',path('steady'))
    for(const [id,p] of [['peakA',peak],['peakB',best]] as const){
      get(id).setAttribute('cx',String(x(p.speed)))
      get(id).setAttribute('cy',String(y(p.rate)))
    }
    setSpeed(previous??peak.speed)
  }
  function close(){box.close()}
  function altitude(i:number){index=i;update(Number(slider.value))}
  levelKeys.forEach((el,i)=>el.onclick=()=>altitude(i))
  get('curveExit').onclick=close
  get('curveDemo').onclick=()=>{close();trial()}
  get('curveFly').onclick=()=>{close();trial({height:levels[index],kmh:Number(slider.value)})}
  get('seekInstant').onclick=()=>setSpeed(curve.peak.speed)
  get('seekSteady').onclick=()=>setSpeed(curve.best.speed)
  slider.oninput=()=>setSpeed(Number(slider.value))
  const grid=get('curveGrid')
  for(const [axis,values] of [['x',[300,600,900,1200,1500]],['y',[0,5,10,15,20,25,30,35]]] as const)
    for(const v of values){
      const px=axis==='x'?x(v):45,py=axis==='x'?253:y(v)
      const stroke=axis==='x'?'V30':'H705'
      grid.insertAdjacentHTML('beforeend','<path d="M'+px+' '+py+stroke+'"/><text x="'+
        (axis==='x'?px:32)+'" y="'+(axis==='x'?278:py+5)+'" text-anchor="'+
        (axis==='x'?'middle':'end')+'">'+v+'</text>')
    }
  function seek(e:PointerEvent){
    const b=plot.getBoundingClientRect()
    if(b.width)setSpeed(150+((e.clientX-b.left)*740/b.width-45)*1350/660)
  }
  plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);seek(e)}
  plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))seek(e)}
  box.onkeydown=e=>e.stopPropagation()
  box.onclick=e=>{if(e.target===box)close()}
  return {
    show(kit:Kit){
      selected={...kit};index=1
      update()
      box.showModal()
      slider.focus({preventScroll:true})
    },
    get active(){return box.open},
    close,
    pad(key?:string){
      if(key==='Escape'||key==='Start')close()
      else if(key==='Enter')get('curveFly').click()
      else if(key==='Previous'||key==='Next')altitude((index+(key==='Next'?1:2))%3)
      else if(key==='ArrowUp'||key==='ArrowDown')setSpeed(key==='ArrowUp'?curve.peak.speed:curve.best.speed)
      else if(key==='ArrowLeft'||key==='ArrowRight')setSpeed(Number(slider.value)+(key==='ArrowLeft'?-20:20))
    }
  }
}

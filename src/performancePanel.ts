import {fleet,jetIds,jetName,type Airframe} from './fleet.ts'
import {readout,ratingLimits} from './ratings.ts'
import {flightComparison} from './flightComparison.ts'

export function differences(jet:Airframe,base:Airframe){
  const selected=readout(jet,true),reference=readout(base,true),limits=ratingLimits(true)
  return selected.map((stat,i)=>({
    ...stat,ratio:stat.value/limits[i],mark:reference[i].value/limits[i],
    delta:+(stat.value-reference[i].value).toFixed(1)
  }))
}

export function performancePanel(pick:(id:Airframe)=>void){
  const el=(id:string)=>document.getElementById(id)!
  const bars=el('perfRows'),table=el('fleetRows')
  let built=false
  function build(){
    if(built)return
    built=true
    for(const {label,unit} of readout('falcon',true)){
      const row=document.createElement('div')
      row.innerHTML='<span>'+label+'</span><i><em></em><s></s></i><strong></strong><small>'+unit+'</small><b></b>'
      bars.append(row)
    }
    const head=el('testColumns')
    for(const {heading,unit,hint} of flightComparison('falcon')){
      const title=document.createElement('span')
      title.title='海拔 1,500 米，均衡挂载，全油门、不开加力。'+hint
      title.innerHTML=heading+'<small>'+unit+(unit==='秒'?' ↓':' ↑')+'</small>'
      head.append(title)
    }
    for(const id of jetIds){
      const row=document.createElement('button')
      const stats=flightComparison(id)
      row.dataset.id=id
      row.innerHTML='<span>'+fleet[id].name+'</span>'+stats.map(({text,peak,hint})=>
        '<span title="'+hint+'"'+(peak?' class="peak"':'')+'>'+text+'</span>').join('')
      row.setAttribute('aria-label',jetName(id)+'，'+stats.map(v=>v.label+v.value+v.unit).join('，'))
      row.onclick=()=>pick(id)
      table.append(row)
    }
  }
  function show(jet:Airframe,base:Airframe){
    build()
    const same=jet===base
    el('baseline').textContent=(same?'已装备 ':'对比 ')+fleet[base].name
    bars.classList.toggle('solo',same)
    for(const [i,stat] of differences(jet,base).entries()){
      const row=bars.children[i] as HTMLElement
      row.querySelector('strong')!.textContent=String(stat.value)
      row.querySelector('em')!.style.transform='scaleX('+stat.ratio+')'
      row.querySelector('s')!.style.left=stat.mark*100+'%'
      const change=row.querySelector('b')!
      change.className=stat.delta>0?'rise':stat.delta<0?'fall':''
      change.textContent=stat.delta>0?'+'+stat.delta:stat.delta<0?'−'+Math.abs(stat.delta):'—'
      const delta=stat.delta===0?'相同':(stat.delta>0?'增加':'减少')+Math.abs(stat.delta)+stat.unit
      row.setAttribute('aria-label',stat.label+stat.value+stat.unit+(same?'':'，相对'+fleet[base].name+delta))
    }
    for(const row of table.querySelectorAll('button')){
      row.setAttribute('aria-pressed',String(jet===row.dataset.id))
      row.classList.toggle('equipped',base===row.dataset.id)
    }
  }
  return {show}
}

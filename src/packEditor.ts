import {adjust,copies,describePack,glyph,isSpecial,occupied,packed,plans,pointsByCard,rows,specials,slots,START_EMPTY,units,type Module} from './payload.ts'
import {missiles,type Kit} from './catalog.ts'

export function packEditor(root:HTMLElement,read:()=>Kit,commit:(kit:Kit)=>void,labels:()=>{cycleStore:string,swapPod:string}){
  let selected:Module='M'
  const labelsFor=(key:Module)=>rows.find(r=>r.key===key)!
  const board=()=>read().pack??START_EMPTY
  const presets=[...plans.slice(0,3),{name:'清空',pack:START_EMPTY}]
  root.innerHTML=`<div class="packSummary"><b>挂载槽</b><span></span><strong></strong></div>
    <div class="packMeter"></div>
    <div class="packPresets" role="group" aria-label="快捷配置">${presets.map(p=>'<button>'+p.name+'</button>').join('')}</div>
    <div class="packRows">${rows.map(r=>`<div class="packRow" style="--chip:${r.color}" data-part="${r.key}">
      <button class="partInfo" aria-label="${r.name}详情"><i></i><b>${r.name}</b><small>${r.tag}</small></button>
      <button class="sub" aria-label="减少${r.name}">−</button>
      <output aria-label="${r.name}数量"></output>
      <button class="plus" aria-label="增加${r.name}">+</button>
    </div>`).join('')}</div>
    <div class="packTip"></div>`
  const controls=Array.from(root.querySelectorAll<HTMLElement>('.packRow'))
  const scheme=Array.from(root.querySelectorAll<HTMLButtonElement>('.packPresets button'))
  const meter=root.querySelector<HTMLElement>('.packMeter')!
  const detail=(part:Module)=>{selected=part;show()}
  function change(key:Module,by:-1|1){
    selected=key
    const kit=read()
    commit(packed(kit,adjust(board(),key,by)))
  }
  controls.forEach((row,i)=>{
    const key=rows[i].key
    row.querySelector<HTMLButtonElement>('.sub')!.onclick=()=>change(key,-1)
    row.querySelector<HTMLButtonElement>('.plus')!.onclick=()=>change(key,1)
    const info=row.querySelector<HTMLButtonElement>('.partInfo')!
    info.onclick=()=>{
      const id=key==='M'?'standard':key==='S'?'swift':key==='L'?'horizon':null
      if(id&&board().includes(key)){
        selected=key
        commit({...read(),missile:id})
      }else detail(key)
    }
  })
  function choose(pack:string){
    const kit=packed({...read(),missile:'standard'},pack)
    selected=isSpecial(kit.missile)?glyph[kit.missile]:'M'
    commit(kit)
  }
  scheme.forEach((b,i)=>b.onclick=()=>choose(presets[i].pack))
  function show(){
    const kit=read(),s=board(),amount=occupied(s),part=labelsFor(selected)
    const first=isSpecial(kit.missile)&&s.includes(glyph[kit.missile])?glyph[kit.missile]:undefined
    root.querySelector('.packSummary strong')!.textContent=amount+' / '+slots
    root.querySelector('.packSummary span')!.textContent=amount===slots?'已满 · 先减再加':'余 '+(slots-amount)+' 格'
    meter.setAttribute('aria-label',describePack(s))
    meter.innerHTML=Array.from(s,key=>key==='-'?'<i></i>':'<i style="--chip:'+labelsFor(key as Module).color+'"></i>').join('')
    scheme.forEach((b,i)=>b.setAttribute('aria-pressed',String(presets[i].pack===s)))
    controls.forEach((row,i)=>{
      const {key,name}=rows[i],n=units(s,key)
      row.classList.toggle('included',n>0)
      row.classList.toggle('picked',selected===key)
      row.querySelector('output')!.textContent=String(n)
      row.querySelector<HTMLButtonElement>('.sub')!.disabled=n===0
      row.querySelector<HTMLButtonElement>('.plus')!.disabled=adjust(s,key,1)===s
      const info=row.querySelector<HTMLButtonElement>('.partInfo')!
      info.title=(n&&'MSL'.includes(key)?'设为首选 · ':'查看 · ')+name
      info.setAttribute('aria-label',info.title)
      info.setAttribute('aria-pressed',String(first===key))
    })
    const k=labels()
    root.querySelector('.packTip')!.textContent=first?'首选 '+missiles[kit.missile].name+'　点击名称更改':'可保留空位，主武器始终可用'
    document.getElementById('prepTitle')!.textContent=part.name
    const card=specials.find(id=>glyph[id]===part.key)
    document.getElementById('prepType')!.textContent=part.tag+(part.key==='P'?'':'  ·  1 格')+(card?'  ·  单次 '+pointsByCard[card]+' 点':'')
    document.getElementById('prepNote')!.textContent=part.note
    document.getElementById('packShortcut')!.textContent=k.cycleStore+'  切换挂载'+(copies(s,'P')?'     /     '+k.swapPod+'  切换吊舱':'')
  }
  return {
    show,
    reset(){const id=read().missile;selected=isSpecial(id)?glyph[id]:'M'},
    move(by:number){
      const row=controls.findIndex(r=>r.contains(document.activeElement))
      if(row>=0)selected=rows[row].key
      const i=(rows.findIndex(r=>r.key===selected)+by+rows.length)%rows.length
      detail(rows[i].key)
      controls[i].scrollIntoView({block:'nearest'})
    },
    edit(by:-1|1){change(selected,by)},
    random(){
      const options=plans.filter(p=>p.pack!==board())
      choose(options[Math.floor(Math.random()*options.length)].pack)
    }
  }
}

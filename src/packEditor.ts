import {adjust,copies,describePack,glyph,isSpecial,occupied,packed,recipes,pointsByCard,rows,cardFor,slots,START_EMPTY,units,widthOf,wingOrder,wingName,reserved,maxGroups,grazePoints,type Module,type Special} from './payload.ts'
import {guns,minimumRange,missiles,type Kit} from './catalog.ts'
import {HZ} from './core.ts'
import {podPause} from './e5/weapons.ts'
import * as e6 from './e6/weapons.ts'
import * as e8 from './e8/weapons.ts'
import {runs} from './inbound.ts'

export function packDetail(key:Module,firstCup:boolean|'E6'|'E8'=false){
  const part=rows.find(r=>r.key===key)!,card=cardFor(key),limit=maxGroups(key)
  const cost=widthOf(key)+' 格'+(limit<slots?' / 上限 '+limit+' 组':'')
  const trial=typeof firstCup==='string',rules=firstCup==='E8'?e8:e6
  const points=trial?rules.pointsByCard:pointsByCard,pod=trial?rules.guns.pod:guns.pod
  const feel=card==='twin'?(trial?'每枚 ':'两拍各 ')+points.twin+' 点':
    card==='nova'?'正中 '+points.nova+' / 擦伤 '+(trial?rules.grazePoints:grazePoints):
    card?'单次 '+points[card]+' 点':key==='P'?'每对 '+2*pod.damage+' 点':''
  const tag=trial&&card?rules.missiles[card].tag:part.tag
  const type=[tag,cost,feel].filter(Boolean).join(' · ')
  let note:string=part.note
  if(card){
    if(trial){
      const m=rules.missiles[card],flight=rules.runs[card]
      const lock=+(m.lock/HZ).toFixed(2)
      note=m.note+'射程 '+m.range+' 米，锁定 '+lock+' 秒，峰速 '+Math.round(flight.pace*HZ)+' 米/秒。'
      if(firstCup==='E8')note+='各弹种共用 '+m.cycle/HZ+' 秒挂架恢复，再重新锁定。'
      return {type,note}
    }
    const m=missiles[card],min=minimumRange(card)
    const range=min?min+' 至 '+m.range+' 米':m.range+' 米内'
    const lock=+(m.lock/HZ).toFixed(2)
    note+=range+'，锁定需 '+lock+' 秒。巡航 '+runs[card].pace*HZ+' 米/秒。'
  }else if(key==='P')note+='射程 '+pod.range+' 米。'
  if(firstCup===true)return {type,note}
  if(trial){
    if(key==='P')note+='每轮结束后等待 '+(rules.podPause/HZ).toFixed(2)+' 秒。'
    if(key==='P'&&firstCup==='E8')note+='两枚小点表示左右炮的提前量，星弦直瞄时可关闭联动省弹。'
    if(key==='F')note+='额外挂载会增加重量和阻力。'
    return {type,note}
  }
  if(key==='P')note+='E5 每轮最后一对打出后等待 '+(podPause/HZ).toFixed(2)+' 秒。'
  if(key==='F')note+='E5 每舱重 55 千克，会增加阻力。'
  if(key==='R')note+='E5 减轻挂重，转向更快，受诱饵干扰时间缩短。'
  if(key==='L')note+='E5 转向较慢，受诱饵干扰更久。'
  return {type,note}
}

export function packEditor(root:HTMLElement,read:()=>Kit,commit:(kit:Kit)=>void,labels:()=>{cycleStore:string,swapPod:string},mark:(key:Module,index:number)=>void,firstCup=()=>false){
  let selected:Module='M',pin=-1
  const labelsFor=(key:Module)=>rows.find(r=>r.key===key)!
  const board=()=>read().pack??START_EMPTY
  const presets=recipes
  root.innerHTML=`<div class="packSummary"><b>挂载槽</b><span></span><strong></strong><button class="clearPack">清空</button></div>
    <div class="packMeter"></div>
    <div class="packPresets" role="group" aria-label="快捷配置">${presets.map(p=>'<button title="'+describePack(p.pack)+'">'+p.name+'</button>').join('')}</div>
    <div class="packPages"><button>导弹</button><button>吊舱与储备</button><button class="compactRandom">随机</button><button class="compactReset">默认</button></div>
    <div class="packRows">${rows.map(r=>`<div class="packRow" style="--chip:${r.color}" data-part="${r.key}">
      <button class="partInfo" aria-label="${r.name}详情"><i></i><b>${r.name}</b><small>${r.tag}${widthOf(r.key)===2?' · 2 格':''}</small></button>
      <button class="sub" aria-label="减少${r.name}">−</button>
      <output aria-label="${r.name}数量"></output>
      <button class="plus" aria-label="增加${r.name}">+</button>
    </div>`).join('')}</div>
    <div class="packTip"></div>`
  const controls=Array.from(root.querySelectorAll<HTMLElement>('.packRow'))
  const scheme=Array.from(root.querySelectorAll<HTMLButtonElement>('.packPresets button'))
  const pages=Array.from(root.querySelectorAll<HTMLButtonElement>('.packPages button:nth-child(-n+2)'))
  root.querySelector<HTMLButtonElement>('.compactRandom')!.onclick=()=>document.getElementById('randomKit')!.click()
  root.querySelector<HTMLButtonElement>('.compactReset')!.onclick=()=>document.getElementById('defaultKit')!.click()
  pages.forEach((b,i)=>b.onclick=()=>detail(i?'P':'M'))
  root.querySelector<HTMLButtonElement>('.clearPack')!.onclick=()=>choose(START_EMPTY)
  const meter=root.querySelector<HTMLElement>('.packMeter')!
  const detail=(part:Module)=>{pin=-1;selected=part;show()}
  const sockets=wingOrder.map(i=>{
    const b=document.createElement('button')
    b.onclick=()=>{
      const tile=board()[i]
      if(tile==='-')return
      selected=tile as Module;pin=i;show()
      controls.find(c=>c.dataset.part===selected)?.scrollIntoView({block:'nearest'})
    }
    meter.append(b)
    return b
  })
  function change(key:Module,by:-1|1){
    pin=-1;selected=key
    const kit=read()
    commit(packed(kit,adjust(board(),key,by)))
  }
  controls.forEach((row,i)=>{
    const key=rows[i].key
    row.querySelector<HTMLButtonElement>('.sub')!.onclick=()=>change(key,-1)
    row.querySelector<HTMLButtonElement>('.plus')!.onclick=()=>change(key,1)
    const info=row.querySelector<HTMLButtonElement>('.partInfo')!
    info.onclick=()=>{
      const id=cardFor(key)
      if(id&&board().includes(key)){
        pin=-1;selected=key
        commit({...read(),missile:id})
      }else detail(key)
    }
  })
  function choose(pack:string,first:Special='standard'){
    pin=-1
    const kit=packed({...read(),missile:first},pack)
    if(pack!==START_EMPTY)selected=isSpecial(kit.missile)?glyph[kit.missile]:'M'
    commit(kit)
  }
  scheme.forEach((b,i)=>b.onclick=()=>choose(presets[i].pack,presets[i].first))
  function show(){
    const kit=read(),s=board(),amount=occupied(s),part=labelsFor(selected)
    const first=isSpecial(kit.missile)&&s.includes(glyph[kit.missile])?glyph[kit.missile]:undefined
    root.querySelector('.packSummary strong')!.textContent=amount+' / '+slots
    root.querySelector('.packSummary span')!.textContent=amount===slots?'已满 · 先减再加':'余 '+(slots-amount)+' 格'
    const page=cardFor(selected)?0:1
    pages.forEach((b,i)=>b.setAttribute('aria-pressed',String(page===i)))
    root.querySelector<HTMLButtonElement>('.clearPack')!.disabled=!amount
    meter.setAttribute('aria-label','从机头看左右翼。'+describePack(s))
    sockets.forEach((b,j)=>{
      const i=wingOrder[j],key=s[i] as Module|'-',empty=key==='-'
      const slot=empty?null:labelsFor(key)
      b.disabled=empty
      b.style.setProperty('--chip',slot?.color??'#7b95a6')
      b.setAttribute('aria-pressed',String(key===selected&&(pin<0||pin===i||key==='R'&&(pin>>1)===(i>>1))))
      const name=key==='R'&&reserved(i)?'岩鹰占位':slot?.name??'空'
      b.title=wingName(i)+' '+name
      b.setAttribute('aria-label',b.title)
      b.innerHTML='<span>'+wingName(i)+'</span><b>'+(name==='岩鹰占位'?'占位':name.slice(0,2))+'</b>'
    })
    mark(selected,pin)
    scheme.forEach((b,i)=>b.setAttribute('aria-pressed',String(presets[i].pack===s&&presets[i].first===kit.missile)))
    controls.forEach((row,i)=>{
      const {key,name}=rows[i],n=units(s,key)
      row.hidden=!!cardFor(key)!==(page===0)
      row.classList.toggle('included',n>0)
      row.classList.toggle('picked',selected===key)
      row.querySelector('output')!.textContent=String(n)
      row.querySelector<HTMLButtonElement>('.sub')!.disabled=n===0
      row.querySelector<HTMLButtonElement>('.plus')!.disabled=adjust(s,key,1)===s
      const info=row.querySelector<HTMLButtonElement>('.partInfo')!
      const card=cardFor(key)
      if(card)info.querySelector('small')!.textContent=(firstCup()?rows[i].tag:e6.missiles[card].tag)+(widthOf(key)===2?' · 2 格':'')
      info.title=(n&&cardFor(key)?'设为首选 · ':'查看 · ')+name
      info.setAttribute('aria-label',info.title)
      info.setAttribute('aria-pressed',String(first===key))
    })
    const k=labels()
    root.querySelector('.packTip')!.textContent=first?'首选 '+missiles[kit.missile].name+'　点名称更改，点翼位查看':'可保留空位，主武器不占挂载槽'
    document.getElementById('prepTitle')!.textContent=part.name
    const {type,note}=packDetail(part.key,firstCup()?true:'E8')
    document.getElementById('prepType')!.textContent=type
    document.getElementById('prepNote')!.textContent=note
    document.getElementById('packShortcut')!.textContent=k.cycleStore+'  换组'+(copies(s,'P')||part.key==='P'?'   /   '+k.swapPod+'  双岚联动':'')
  }
  return {
    show,
    reset(){pin=-1;const id=read().missile;selected=isSpecial(id)?glyph[id]:'M'},
    move(by:number){
      const row=controls.findIndex(r=>r.contains(document.activeElement))
      if(row>=0)selected=rows[row].key
      const i=(rows.findIndex(r=>r.key===selected)+by+rows.length)%rows.length
      detail(rows[i].key)
      controls[i].scrollIntoView({block:'nearest'})
    },
    edit(by:-1|1){change(selected,by)},
    random(){
      const options=presets.filter(p=>p.pack!==board())
      const p=options[Math.floor(Math.random()*options.length)]
      choose(p.pack,p.first)
    }
  }
}

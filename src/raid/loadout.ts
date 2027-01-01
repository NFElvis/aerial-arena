import {selection,rememberPaint} from '../localPaint.ts'
import {playerPaint} from '../paint.ts'
import {arm141,match141,type Weapons141} from './armament141.ts'
import {review141,unifiedBattle,missions,flightLayer} from '../missionHost.ts'
import {createBay,raidPaint,importedPaint} from './hangar9.ts'
import {paintName} from '../paint.ts'
import {loadPaints} from '../localPaint.ts'
import {fleet,jetIds} from '../fleet.ts'
import {guns,missiles} from '../e8/weapons.ts'
import type {Kit} from '../catalog.ts'
import {adjust,cardFor,defaultPack,describePack,glyph,isSpecial,occupied,packed,parsePack,
  primaryIds,reserved,rows,slots,specials,START_EMPTY,totalStores,units,widthOf,wingName,wingOrder,
  type Module,type Special} from '../payload.ts'
import {packDetail} from '../packEditor.ts'

// The raid is a separate game entry. Never overwrite the regular game's
// two seats. Offer them as explicit imports when this origin can see them.
const legacy='aa1.raid.loadouts.v1'
type Plan={name:string,pack:string,first:Special}
type Board=Kit&{pack:string}
type Save={count?:number,kits?:Kit[],presets?:Kit[],presetPaints?:number[],blue?:Kit,red?:Kit}
function read(name:string):Save{
  try{return JSON.parse(localStorage.getItem(name)??'null')??{}}catch{return {}}
}
function valid(k?:Kit):Board|undefined{
  const pack=parsePack(k?.pack)
  if(!k||!pack||!jetIds.includes(k.jet)||!primaryIds.some(g=>g===k.gun)||
    typeof k.missile!=='string'||!isSpecial(k.missile))return
  return {...packed(k,pack),pack}
}
const station=(m:Module)=>rows.find(x=>x.key===m)!
const summary=(k:Board)=>fleet[k.jet].name+' · '+guns[k.gun].name+' · '+describePack(k.pack)
const ready=(k:Board)=>isSpecial(k.missile)&&k.pack.includes(glyph[k.missile])?k.missile:undefined
const preferred=(k:Board)=>{const id=ready(k);return id?glyph[id]:'M'}
const options=(ids:readonly string[],name:(id:string)=>string)=>ids.map(id=>'<option value="'+id+'">'+name(id)+'</option>').join('')
const planes=options(jetIds,id=>fleet[id as Kit['jet']].name)
const primaries=options(primaryIds,id=>guns[id as Kit['gun']].name)

export type PilotSlotUi={
  label:(seatIndex:number)=>string
  title:(seatIndex:number,seatRole:string)=>string
  open:(seatIndex:number,seatRole:string,refresh:()=>void)=>void
}

export function raidLoadouts(defaults:Kit[],label:(n:number)=>string,notice?:(text:string)=>void,pilotUi?:PilotSlotUi,storageKey?:string){
  const port=missions(),red=!!storageKey
  const colorOf=(i:number,k:Kit)=>red?selection('raid.red.'+(i+1),k.jet):raidPaint(i+1,k)
  let bay:ReturnType<typeof createBay>|undefined
  const key=storageKey??(notice?'aa1.raid.loadouts.v2':legacy)
  const own=read(key)
  const saved=notice&&!own.kits?read(legacy):own
  const kits=defaults.map((k,i)=>valid(saved.kits?.[i])??valid(k)!)
  const presets=Array.from({length:3},(_,i)=>valid(saved.presets?.[i]))
  const presetPaints=Array.from({length:3},(_,i)=>saved.presetPaints?.[i])
  let count=[1,2,3].includes(saved.count??0)?saved.count!:2
  const repaint:(()=>void)[]=[]
  let preview:((i:number,k:Board)=>{kit:Kit,training:string}|undefined)|undefined
  function persist(){
    try{localStorage.setItem(key,JSON.stringify({count,kits,presets,...(notice||review141?{presetPaints}:{})}));return true}catch{return false}
  }

  function show(host:HTMLElement,size:number,plans:readonly Plan[],refresh:(seat:number,saved:boolean)=>void){
    if(count!==size){count=size;persist()}
    host.replaceChildren()
    repaint.length=0
    kits.slice(0,count).forEach((_,i)=>{
      const seat=label(i+1),row=document.createElement('div')
      row.className='seat arm-seat'
      row.innerHTML=`<b>${seat}</b>
        <select aria-label="${seat}机型">${planes}</select>
        <select aria-label="${seat}主炮">${primaries}</select>
        <select aria-label="${seat}挂载">${plans.map(p=>'<option title="'+describePack(p.pack)+'">'+p.name+'</option>').join('')}<option>自配</option></select>
        <button class="arm-open" aria-label="${seat}自定义配装" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 18 18"><path d="M2 5h3m4 0h7M2 13h7m4 0h3"/><circle cx="7" cy="5" r="2"/><circle cx="11" cy="13" r="2"/></svg>自定义</button>`
      const button=row.querySelector('button')!
      const paintButton=document.createElement('button')
      const pilotButton=document.createElement('button')
      if(notice||port){
        button.textContent='整备'
        button.setAttribute('aria-label',seat+'整备')
        button.removeAttribute('aria-haspopup')
        paintButton.className='arm-open paint-open'
        paintButton.textContent='涂装'
        paintButton.setAttribute('aria-label',seat+'涂装')
        row.classList.add('with-paint')
        if(!red||unifiedBattle)row.append(paintButton)
        void loadPaints().then(()=>{if(row.isConnected)paint()})
      }
      if(pilotUi){
        pilotButton.className='arm-open pilot-open'
        row.classList.add('with-pilot')
        row.append(pilotButton)
      }
      host.append(row)
      const [jet,gun,preset]=Array.from(row.querySelectorAll('select'))
      const paint=()=>{
        const k=kits[i],lesson=preview?.(i,k)
        const active=lesson?valid(lesson.kit)!:k
        const {index,variant}=match141(active,plans)
        const custom=preset.options[plans.length]
        jet.value=k.jet;gun.value=k.gun
        custom.hidden=index!==plans.length
        if(review141){
          const first=ready(active),missile=first?missiles[first].name:''
          const code=index===plans.length&&!variant
          const note=(lesson?'训练'+lesson.training+' · ':code?'自定义 · ':'')+active.pack+' · '+describePack(active.pack)+
            (missile?' · 首选'+missile:'')+(lesson?' · 整备方案 '+k.pack:'')
          custom.textContent=variant?variant+' · '+missile:active.pack
          custom.title=note
          preset.title=note
          // Keep the complete eight slots readable even when two codes
          // differ only in the final position. The title expands the names.
          preset.style.font=code?'12px Consolas, monospace':''
          preset.style.paddingInline=code?'3px 0':''
          preset.style.color=code?'#ffda9c':''
          preset.setAttribute('aria-description',note)
          row.dataset.first=active.missile
          row.dataset.savedPack=k.pack
        }else preset.title=describePack(k.pack)
        preset.selectedIndex=index
        button.title='自定义配装 · '+summary(k)
        if(notice||unifiedBattle){
          const color=colorOf(i,k)
          paintButton.dataset.paint=String(color)
          paintButton.title=seat+'涂装 · '+paintName(color)
        }
        if(pilotUi){
          pilotButton.textContent=pilotUi.label(i)
          pilotButton.title=pilotUi.title(i,seat)
          pilotButton.setAttribute('aria-label',seat+'驾驶程序 · '+pilotUi.label(i))
        }
        if(lesson){
          pilotButton.textContent=pilotButton.textContent!.replace(/^AI · /,'')+'·'+lesson.training
          pilotButton.title+=' · 训练'+lesson.training+' · 挂载仅保留诱饵与加力'
        }
        row.dataset.pack=active.pack
      }
      if(review141)repaint.push(paint)
      if(pilotUi)pilotButton.onclick=()=>pilotUi.open(i,seat,()=>paint())
      const commit=(k:Board)=>{
        kits[i]=k
        if(!red&&!i)port?.leader(k)
        paint()
        refresh(i+1,persist())
      }
      jet.onchange=()=>commit({...kits[i],jet:jetIds[jet.selectedIndex]})
      gun.onchange=()=>commit({...kits[i],gun:primaryIds[gun.selectedIndex]})
      preset.onchange=()=>{
        const plan=plans[preset.selectedIndex]
        if(plan)commit({...kits[i],pack:plan.pack,missile:plan.first})
      }
      function open(paint:boolean){
        if(!notice&&!port){editor(i,plans,commit);return}
        const extras=kits.flatMap((kit,j)=>j!==i&&j<count?[{name:label(j+1),kit,paint:colorOf(j,kit)}]:[])
        const source=read('aa1.setup31')
        for(const side of ['blue','red'] as const){
          const kit=valid(source[side])
          if(kit)extras.push({name:side==='blue'?'单机 · 我方':'单机 · 对手',kit,paint:importedPaint(side,kit)})
        }
        const open=port?port.edit:(bay??=createBay(notice!)).open
        open({red,seat:i+1,name:seat,paint,kit:kits[i],extras,commit:k=>commit(valid(k)!),
          presets:presets.map((kit,j)=>kit?{name:'个人 '+(j+1),kit,paint:presetPaints[j]??undefined}:undefined),
          store:(slot,k,color)=>{presets[slot]=valid(k);presetPaints[slot]=color;return persist()}})
      }
      button.onclick=()=>open(false)
      paintButton.onclick=()=>open(true)
      paint()
    })
  }

  function editor(i:number,plans:readonly Plan[],commit:(k:Board)=>void){
    const dialog=document.createElement('dialog')
    const owner=label(i+1)
    dialog.id='raidKit'
    dialog.setAttribute('aria-labelledby','armTitle')
    let draft={...kits[i]},selected:Module=preferred(draft)
    dialog.innerHTML=`
    <div class="arm-head">
      <h2 id="armTitle"><small>${owner}</small>自定义配装</h2>
      <button id="armClose" aria-label="关闭配装" title="取消并返回">×</button>
    </div>
    <div class="arm-scroll">
      <div class="arm-fields">
        <label>机体<select id="armJet">${planes}</select></label>
        <label>主武器<select id="armGun">${primaries}</select></label>
        <label>首选导弹<select id="armFirst"></select></label>
      </div>
      <div class="arm-band"><strong>翼下挂点 <output id="armTotal"></output></strong><span id="armHint"></span>
        <button id="armClear">清空</button><button id="armDefault">默认</button><button id="armRandom">随机</button>
      </div>
      <div class="arm-slots" aria-label="从机头看左右翼">${wingOrder.map(p=>'<button data-slot="'+p+'"><small>'+wingName(p)+'</small><b></b></button>').join('')}</div>
      <div class="arm-presets" role="group" aria-label="快捷预设">${plans.map(p=>'<button title="'+describePack(p.pack)+'">'+p.name+'</button>').join('')}</div>
      <div class="arm-items">${rows.map(r=>{
        const id=cardFor(r.key),cost=widthOf(r.key)
        return `<div class="arm-part" data-part="${r.key}" style="--chip:${r.color}">
          <button class="arm-label" aria-label="${r.name}详情"><b>${r.name}</b><small>${id?missiles[id].tag:r.tag} · ${cost}格</small></button>
          <button class="sub" aria-label="减少${r.name}">−</button><output aria-label="${r.name}数量"></output><button class="plus" aria-label="增加${r.name}">+</button>
        </div>`
      }).join('')}</div>
      <div class="arm-info"><strong id="armPart"></strong><span id="armType"></span><p id="armNote"></p></div>
      <div class="arm-memory">
        <select id="armFile" aria-label="个人和编队配装"></select>
        <button id="armRead">读取</button><button id="armStore">存入</button>
        <label>挂载码<input id="armCode" autocomplete="off" autocapitalize="characters" spellcheck="false" title="输入八位挂载码，短码自动补空位"></label>
        <button id="armImport">套用</button>
      </div>
      <p id="armStatus" role="status"></p>
    </div>
    <div class="arm-actions"><span id="armSummary"></span><button id="armCancel">取消</button><button class="hot" id="armSave">确认整备</button></div>`
    flightLayer().append(dialog)
    const el=<T extends HTMLElement=HTMLElement>(s:string)=>dialog.querySelector<T>('#'+s)!
    const buttons=(s:string)=>Array.from(dialog.querySelectorAll<HTMLButtonElement>(s))
    const jet=el<HTMLSelectElement>('armJet'),gun=el<HTMLSelectElement>('armGun'),first=el<HTMLSelectElement>('armFirst')
    const code=el<HTMLInputElement>('armCode'),file=el<HTMLSelectElement>('armFile')
    const cards=Array.from(dialog.querySelectorAll<HTMLElement>('.arm-part'))
    const scheme=buttons('.arm-presets button'),stationButtons=buttons('.arm-slots button')
    const status=(s:string)=>el('armStatus').textContent=s
    const source=read('aa1.setup31')
    const extras=kits.flatMap((k,j)=>j!==i&&j<count?[{name:label(j+1),k}]:[])
    for(const side of ['blue','red'] as const){
      const k=valid(source[side])
      if(k)extras.push({name:side==='blue'?'单机 · 我方':'单机 · 对手',k})
    }
    const choice=()=>file.selectedIndex<presets.length?presets[file.selectedIndex]:extras[file.selectedIndex-presets.length]?.k
    function memory(slot:number){
      file.replaceChildren()
      for(const [j,k] of presets.entries())file.add(new Option('个人 '+(j+1)+' · '+(k?summary(k):'未保存')))
      for(const x of extras)file.add(new Option(x.name+' · '+summary(x.k)))
      file.selectedIndex=slot
      const k=choice()
      file.title=k?summary(k):'选择空位保存整套配装'
      el<HTMLButtonElement>('armStore').disabled=slot>=presets.length
      el('armStore').textContent=k&&slot<presets.length?'覆盖':'存入'
      el<HTMLButtonElement>('armRead').disabled=!k
    }
    file.onchange=()=>{memory(file.selectedIndex);status(file.title)}
    el('armRead').onclick=()=>{
      const k=choice()
      if(k){draft={...k};selected=preferred(draft);update();status('已读入草稿。确认整备后用于'+owner+'。')}
    }
    el('armStore').onclick=()=>{
      if(!applyCode())return
      const index=file.selectedIndex
      presets[index]={...draft};memory(index)
      status(persist()?'已存入个人 '+(index+1)+'，可在其他机位读取。':'浏览器未允许本地保存，本页仍可读取。')
    }
    function applyCode(){
      if(code.value===draft.pack)return true
      const value=parsePack(code.value.trim())
      if(value){changePack(value);return true}
      status('挂载码无效。请检查八格额度、双格配对、组数上限和字母。')
      code.focus();code.select()
      return false
    }
    el('armImport').onclick=applyCode
    code.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyCode()}}
    code.onfocus=()=>code.select()
    function update(){
      const pack=draft.pack,n=occupied(pack),id=ready(draft)
      code.value=pack;jet.value=draft.jet;gun.value=draft.gun
      first.replaceChildren()
      for(const m of specials)if(pack.includes(glyph[m]))first.add(new Option(missiles[m].name,m))
      first.disabled=!id
      if(id)first.value=id
      else first.add(new Option('无导弹',''))
      el('armTotal').textContent=n+' / '+slots
      el('armHint').textContent=n===slots?'已满，先减再加':'余 '+(slots-n)+' 格'
      el<HTMLButtonElement>('armClear').disabled=!n
      el('armSummary').textContent=fleet[draft.jet].name+' · '+guns[draft.gun].name+' · '+(id?'首选'+missiles[id].name:'无导弹')
      el('armSummary').title=summary(draft)
      stationButtons.forEach((b,j)=>{
        const p=wingOrder[j],part=pack[p] as Module|'-',v=part==='-'?null:station(part)
        const title=part==='R'&&reserved(p)?'占位':v?.name??'空'
        b.disabled=!v
        b.style.setProperty('--chip',v?.color??'#90a4b7')
        b.title=wingName(p)+' '+(title==='占位'?'岩鹰占位':title)
        b.setAttribute('aria-label',b.title)
        b.setAttribute('aria-pressed',String(part===selected))
        b.querySelector('b')!.textContent=title
      })
      scheme.forEach((b,j)=>b.setAttribute('aria-pressed',String(plans[j].pack===pack&&plans[j].first===draft.missile)))
      cards.forEach((c,j)=>{
        const {key}=rows[j],qty=units(pack,key)
        c.classList.toggle('included',qty>0)
        c.classList.toggle('selected',selected===key)
        c.querySelector('output')!.textContent=String(qty)
        c.querySelector<HTMLButtonElement>('.sub')!.disabled=!qty
        c.querySelector<HTMLButtonElement>('.plus')!.disabled=adjust(pack,key,1)===pack
        const b=c.querySelector<HTMLButtonElement>('.arm-label')!
        b.setAttribute('aria-pressed',String(!!id&&glyph[id]===key))
        b.title=qty&&cardFor(key)?'设为首选导弹':'查看挂载详情'
      })
      const info=packDetail(selected,'E8')
      el('armPart').textContent=station(selected).name
      el('armType').textContent=info.type
      el('armNote').textContent=info.note
      status('导弹 '+totalStores(pack)+' 枚　·　点已挂导弹名称设为首选，点翼位查看详情。')
    }
    function changePack(pack:string,first=draft.missile,pick?:Module){
      draft={...packed({...draft,missile:first},pack),pack}
      selected=pick??preferred(draft)
      update()
    }
    function change(key:Module,by:-1|1){
      const pack=adjust(draft.pack,key,by)
      changePack(pack,draft.missile,key)
    }
    jet.onchange=()=>{draft.jet=jetIds[jet.selectedIndex];update();status(fleet[draft.jet].name+' · '+fleet[draft.jet].role+' · '+fleet[draft.jet].design)}
    gun.onchange=()=>{draft.gun=primaryIds[gun.selectedIndex];update();status(guns[draft.gun].name+' · '+guns[draft.gun].note)}
    first.onchange=()=>{draft.missile=first.value as Special;selected=preferred(draft);update()}
    scheme.forEach((b,j)=>b.onclick=()=>changePack(plans[j].pack,plans[j].first))
    stationButtons.forEach((b,j)=>b.onclick=()=>{selected=draft.pack[wingOrder[j]] as Module;update()})
    cards.forEach((c,j)=>{
      const key=rows[j].key
      c.querySelector<HTMLButtonElement>('.sub')!.onclick=()=>change(key,-1)
      c.querySelector<HTMLButtonElement>('.plus')!.onclick=()=>change(key,1)
      c.querySelector<HTMLButtonElement>('.arm-label')!.onclick=()=>{
        selected=key
        const id=cardFor(key)
        if(id&&draft.pack.includes(key))draft.missile=id
        update()
      }
    })
    el('armClear').onclick=()=>changePack(START_EMPTY)
    el('armDefault').onclick=()=>{draft.gun='classic';changePack(defaultPack,'standard')}
    el('armRandom').onclick=()=>{
      const options=plans.filter(p=>p.pack!==draft.pack)
      const plan=options[Math.floor(Math.random()*options.length)]
      changePack(plan.pack,plan.first)
    }
    dialog.onclose=()=>dialog.remove()
    el('armClose').onclick=el('armCancel').onclick=()=>dialog.close()
    el('armSave').onclick=()=>{
      if(!applyCode())return
      dialog.close()
      commit({...draft})
    }
    dialog.onkeydown=e=>{
      if(e.target===code||e.target instanceof HTMLSelectElement||e.ctrlKey||e.altKey||e.metaKey)return
      if(['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(e.code)){
        e.preventDefault()
        const part=(e.target as HTMLElement)?.closest<HTMLElement>('.arm-part')?.dataset.part as Module|undefined
        change(part??selected,e.code==='Equal'||e.code==='NumpadAdd'?1:-1)
      }
    }
    memory(0);update();dialog.showModal()
  }
  return {kits,count,show,paints:(n=count)=>kits.slice(0,n).map((k,i)=>colorOf(i,k)),
    arm(indices:number[],weapons:Weapons141){
      if(indices.some(i=>!kits[i]))return false
      for(const i of indices)kits[i]=arm141(kits[i],weapons)
      if(!red&&indices.includes(0))port?.leader(kits[0])
      return persist()
    },
    training(read:typeof preview){
      preview=read
      for(const paint of repaint)paint()
    },
    restore(list:Kit[],colors:number[]){
      const copies=list.map(valid)
      if(copies.length>3||copies.some(k=>!k))return false
      copies.forEach((board,i)=>{
        const k=board!
        kits[i]=k
        if(Number.isInteger(colors[i]))rememberPaint(red?'raid.red.'+(i+1):i?'raid.seat.'+(i+1):playerPaint('blue'),k.jet,colors[i])
        if(!red&&!i)port?.leader(k)
      })
      return persist()
    },
    get active(){return !!bay?.active},key:(e:KeyboardEvent)=>bay?.key(e)}
}

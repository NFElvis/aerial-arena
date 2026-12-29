import {kitLabel} from './kitLabel.ts'
import {paintName,programPaint} from './paint.ts'
import {selection} from './localPaint.ts'
import {paintNumber} from './acePaint.ts'
import {badge} from './acePaint.ts'
import {squad} from './aceReplay.ts'
import {diagramSvg} from './airframeDiagram.ts'
import {download,readText} from './browserFiles.ts'
import {kitName,missiles,type Arena,type Setup,type Kit} from './catalog.ts'
import {crew,isCompetitive,isOpponent,opponents} from './challengers.ts'
import {sides,edition,rulesId,type Pair} from './contestRules.ts'
import type {Entry} from './contest.ts'
import type {Slot} from './core.ts'
import {difficulties} from './exhibition.ts'
import {jetName} from './fleet.ts'
import type {Side} from './loadout.ts'
import {flyingStyles} from './pilotProfile.ts'
import {entries,fixed,kitOf,liveLine,native,pilotText,programPilot,titleOf,type PilotPick,type ProgramPilot} from './watchRoster.ts'

const el=(id:string)=>document.getElementById(id)!
const button=(id:string)=>el(id) as HTMLButtonElement
const seat=['Blue','Red'] as const
const team=['蓝方','红方']
const rank=['简单','普通','困难']
const asset=(id:keyof typeof crew)=>squad[id]
const help='支持 .js 和 .pilot.js，也可拖到蓝方或红方。文件只留在当前页面，刷新后清空。'
const issue=(e:unknown)=>e instanceof Error?e.message:'文件读取失败'
function emblem(node:Element,p:PilotPick){
  if(isOpponent(p))node.innerHTML=badge(p)
  else if(typeof p==='string')node.replaceChildren(el(p).querySelector('.wingBadge')!.cloneNode(true))
  else node.innerHTML='<svg aria-hidden="true"><use href="#code"/></svg>'
}
function kind(p:PilotPick){
  return typeof p!=='string'?p.slot===undefined?'本机导入':'自编程序':
    isCompetitive(p)?'竞技王牌':isOpponent(p)?'常驻王牌':'难度 · '+rank[difficulties.indexOf(p)]
}
const byline=(p:PilotPick)=>typeof p!=='string'?(p.file.meta?.author??'本机')+'  /  '+p.file.sha256.slice(0,8):
  isOpponent(p)?crew[p].title+' · '+crew[p].signature:flyingStyles[p].name
const fromFile=(p:ProgramPilot)=>p.file.meta?.author??'沿用本方整备'

type Actions={
  live:(match:ReturnType<typeof liveLine>,config:Setup)=>void
  trial:(map:Arena,pair:Pair<Entry>)=>void
}

// Both formats share seats. The results desk never owns a second roster.
// Keep editable kits separate from the player's hangar and fixed pilot kits.
export function watchLobby(base:()=>Setup,sources:Pair<string>,actions:Actions){
  let picks:Pair<PilotPick>=['wick','post']
  let gear:Pair<Kit|undefined>=[undefined,undefined]
  const local:Pair<ProgramPilot|undefined>=[undefined,undefined]
  const uploads=new Map<string,ProgramPilot>()
  let scoring=false,choosing:Slot|undefined,busy=false,revision=0
  const guests=['guest.blue','guest.red']
  const owner=(i:Slot)=>typeof picks[i]==='string'?guests[i]:programPaint(picks[i] as ProgramPilot)
  function paint(i:Slot,kit:Kit){
    const p=picks[i]
    return typeof p==='string'&&isOpponent(p)?paintNumber(p,i):selection(owner(i),kit.jet,i)
  }
  const setup=()=>{
    const home=base()
    return {...home,blue:kitOf(picks[0],gear[0]??home.blue),red:kitOf(picks[1],gear[1]??home.red)}
  }
  function notice(message='',error=false){
    const box=el(choosing===undefined?'watchNotice':'rosterHelp')
    box.classList.toggle('invalid',error)
    box.textContent=message||(choosing===undefined?'':help)
  }
  function render(message='',error=false){
    const config=setup()
    const blocked=scoring&&picks.some(native)
    button('watchStart').disabled=blocked||busy
    el('watchLive').setAttribute('aria-pressed',String(!scoring))
    el('watchTrial').setAttribute('aria-pressed',String(scoring))
    el('liveGuide').hidden=scoring;el('trialGuide').hidden=!scoring
    el('startTitle').textContent=scoring?'开始试赛':'开始观战'
    for(const i of sides){
      const p=picks[i],id=seat[i],kit=i?config.red:config.blue
      const pick=button('pick'+id),plane=button('watch'+id)
      plane.querySelector('.seatFinish')?.remove()
      el('kind'+id).textContent=kind(p)
      el('seat'+id).classList.toggle('blocked',scoring&&native(p))
      emblem(pick.querySelector('.watchBadge')!,p)
      pick.querySelector('b')!.textContent=titleOf(p)
      pick.querySelector('small')!.textContent=byline(p)
      pick.title=isOpponent(p)?crew[p].move:typeof p==='string'?flyingStyles[p].notes[kit.jet]:p.file.sha256
      pick.setAttribute('aria-label',team[i]+'换人，当前为'+titleOf(p))
      plane.querySelector('.miniJet')!.innerHTML=diagramSvg(kit.jet)
      plane.querySelector('b')!.textContent=jetName(kit.jet)
      kitLabel(plane.querySelector('small')!,kitName(kit))
      const personal=typeof p!=='string',swatch=paint(i,kit)
      plane.querySelector('.gearLink')!.textContent=fixed(p)?personal?'涂装 ›':'固定':'整备 ›'
      plane.disabled=fixed(p)&&!personal
      if(personal||!fixed(p)){
        const label=document.createElement('span')
        label.className='seatFinish';label.textContent=paintName(swatch)
        plane.querySelector('.watchGear')!.append(label)
      }
      plane.title=(fixed(p)?personal?'配置随程序固定 · 更换涂装':'随飞行员固定':'更换战机、挂载与涂装')+' · '+kitName(kit)+(kit.pack?.match(/[MSLNDR]/)?' · 首选'+missiles[kit.missile].name:'')
      button('export'+id).hidden=native(p)
    }
    const outdated=picks.findIndex(p=>typeof p!=='string'&&p.file.meta&&(p.file.meta.engine!==edition||p.file.meta.rules!==rulesId))
    notice(message||(blocked?'普通 AI 只能自由观战。请将标出的飞行员换成王牌或本机程序。':
      outdated>=0?team[outdated]+'文件可自由观战。裁判试赛需使用 '+edition+' · '+rulesId+'。':
      '支持拖入 .js 或 .pilot.js 文件　·　仅本页使用，刷新后清空'),error||blocked||outdated>=0)
    if(scoring&&outdated>=0)button('watchStart').disabled=true
  }
  function setMode(trial:boolean){
    if(busy)return
    scoring=trial;render()
  }
  function showRoster(i?:Slot){
    choosing=i
    for(const id of ['watchSetup','watchActions','watchModes'])el(id).hidden=i!==undefined
    for(const id of ['watchRoster','rosterActions','rosterHeading'])el(id).hidden=i===undefined
    if(i===undefined)return
    el('panel').scrollTop=0
    el('rosterHeading').textContent='选择'+team[i]+'飞行员'
    el('nativeNote').textContent=scoring?'仅自由观战可选':'可自由整备'
    for(const id of ['aceRoster','competitiveRoster','nativeRoster','localRoster'])el(id).replaceChildren()
    const kit=gear[i]??base()[i?'red':'blue']
    const row=(container:string,p:PilotPick,detail:string)=>{
      const choice=document.createElement('button')
      choice.type='button'
      choice.dataset.pilot=typeof p==='string'?p:p.id
      choice.setAttribute('aria-pressed',String(picks[i]===p))
      choice.disabled=scoring&&native(p)
      const icon=document.createElement('span'),bio=document.createElement('span')
      const name=document.createElement('b'),sub=document.createElement('small')
      emblem(icon,p)
      name.textContent=titleOf(p)
      sub.textContent=detail
      bio.append(name,sub);choice.append(icon,bio)
      const equipment=kitOf(p,kit)
      const brief=isOpponent(p)?crew[p].move:typeof p==='string'?flyingStyles[p].notes[kit.jet]:
        jetName(equipment.jet)+' · '+kitName(equipment)
      choice.title=brief
      choice.onfocus=choice.onmouseenter=()=>{el('rosterBrief').textContent=titleOf(p)+'　'+brief}
      choice.onclick=()=>{
        if(busy)return
        picks[i]=p;closeRoster()
      }
      el(container).append(choice)
      if(typeof p!=='string'&&p.slot===undefined){
        const remove=document.createElement('button')
        remove.type='button';remove.className='discardBot'
        remove.textContent='×'
        remove.disabled=picks.includes(p)
        remove.title=remove.disabled?'请先换下该程序':'从本页移除 '+p.name
        remove.setAttribute('aria-label',remove.title)
        remove.onclick=()=>{
          if(busy)return
          uploads.delete(p.id);showRoster(i)
        }
        el(container).append(remove)
      }
    }
    for(const id of opponents)row(isCompetitive(id)?'competitiveRoster':'aceRoster',id,jetName(crew[id].jet)+' · '+crew[id].signature)
    for(const id of difficulties)row('nativeRoster',id,rank[difficulties.indexOf(id)]+' · '+byline(id))
    for(const p of local)if(p)row('localRoster',p,(p.file.meta?'程序 '+'AB'[p.slot!]+' · ':'')+fromFile(p))
    for(const p of uploads.values())row('localRoster',p,fromFile(p)+' · '+p.file.sha256.slice(0,8))
    notice()
    const selected=el('watchRoster').querySelector<HTMLButtonElement>('button[aria-pressed=true]:enabled')
    ;(selected??el('aceRoster').querySelector('button')!).focus()
  }
  function closeRoster(){
    if(choosing===undefined)return false
    const id=seat[choosing]
    revision++;busy=false
    showRoster();render();el('panel').scrollTop=0;button('pick'+id).focus({preventScroll:true})
    return true
  }
  async function importFile(i:Slot,f:File){
    if(busy)return
    const stamp=++revision
    busy=true;button('watchStart').disabled=true
    try{
      let contents:string
      try{contents=await readText(f,131072)}
      catch(e){if(e instanceof TypeError)throw Error('请用 UTF-8 编码保存程序文件');throw e}
      const p=await programPilot(contents,f.name)
      if(stamp!==revision)return
      const pilot=uploads.get(p.id)??p
      uploads.set(p.id,pilot)
      picks[i]=pilot
      busy=false
      closeRoster()
      render()
    }catch(e){
      if(stamp!==revision)return
      busy=false
      const message=team[i]+'导入失败 · '+issue(e)
      if(choosing===undefined)render(message,true)
      else notice(message,true)
    }
  }
  for(const i of sides){
    const id=seat[i],area=el('seat'+id),file=el('file'+id) as HTMLInputElement
    button('pick'+id).onclick=()=>{if(!busy)showRoster(i)}
    button('import'+id).onclick=()=>file.click()
    file.onchange=()=>{
      const f=file.files?.[0];file.value=''
      if(f)void importFile(i,f)
    }
    area.ondragover=e=>{e.preventDefault();area.classList.add('dragging')}
    area.ondragleave=e=>{if(!area.contains(e.relatedTarget as Node|null))area.classList.remove('dragging')}
    area.ondrop=e=>{
      e.preventDefault();area.classList.remove('dragging')
      const files=e.dataTransfer?.files
      if(files?.length===1)void importFile(i,files[0])
      else notice('请每次拖入一个 .js 文件',true)
    }
    button('export'+id).onclick=()=>{
      const p=picks[i],config=setup()
      try{download((typeof p==='string'?p:p.id)+'.pilot.js',pilotText(p,i?config.red:config.blue,asset))}
      catch(e){notice(issue(e),true)}
    }
  }
  el('match').ondragover=el('match').ondrop=e=>e.preventDefault()
  button('rosterImport').onclick=()=>{if(choosing!==undefined)button('import'+seat[choosing]).click()}
  button('rosterBack').onclick=closeRoster
  button('swapSeats').onclick=()=>{
    if(busy)return
    const home=base()
    picks=[picks[1],picks[0]]
    guests.reverse()
    gear=[gear[1]??home.red,gear[0]??home.blue]
    render()
  }
  button('watchLive').onclick=()=>setMode(false)
  button('watchTrial').onclick=()=>setMode(true)
  button('watchStart').onclick=async()=>{
    if(busy||choosing!==undefined)return
    const config=setup()
    if(!scoring){
      const play=liveLine(picks)
      play.line.paints=[paint(0,config.blue),paint(1,config.red)]
      actions.live(play,config);return
    }
    const stamp=++revision
    busy=true;button('watchStart').disabled=true
    try{
      const pair=await entries(picks,config,asset)
      if(stamp===revision)actions.trial(config.map,pair)
    }catch(e){if(stamp===revision){busy=false;render(issue(e),true)}}
  }
  return {
    setup,closeRoster,setMode,owner,
    get scoring(){return scoring},
    paintOnly(i:Slot){
      const p=picks[i]
      if(typeof p!=='string'&&fixed(p))return {scope:owner(i),name:titleOf(p),kit:setup()[i?'red':'blue']}
    },
    files:()=>Array.from(uploads.values()),
    remember(p:ProgramPilot){if(!uploads.has(p.id))uploads.set(p.id,p)},
    equip(side:Side,kit:Kit){gear[side==='blue'?0:1]={...kit}},
    leave(){revision++;busy=false;showRoster()},
    async enter(pair=false){
      const stamp=++revision
      busy=true;render()
      const results=await Promise.allSettled(sides.map(i=>local[i]?.text===sources[i]?local[i]:programPilot(sources[i],'',i)))
      if(stamp!==revision)return
      let error=''
      for(const i of sides){
        const result=results[i],prior=local[i]
        local[i]=result.status==='fulfilled'?result.value:undefined
        if(result.status==='rejected')error='程序 '+'AB'[i]+' 无法载入 · '+issue(result.reason)
        if(prior)for(const j of sides)if(picks[j]===prior)picks[j]=local[i]??(j?'post':'wick')
      }
      if(pair&&local[0]&&local[1])picks=[local[0],local[1]]
      busy=false;render(error,!!error)
    }
  }
}

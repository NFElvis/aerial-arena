import {type scorebook,recordLine} from './aceMatch.ts'
import {guns,kitName,type Setup} from './catalog.ts'
import {fleet,jetName} from './fleet.ts'
import {kitLabel} from './kitLabel.ts'
import {loadPaints} from './localPaint.ts'
import type {Parking} from './parking.ts'
import {describePack} from './payload.ts'
import {skyCup,skyId,skyEntry,halfName,type Half,type SkyId} from './skyCup.ts'
import {arenas} from './venues.ts'

const get=(id:string)=>document.getElementById(id)!
const text=(id:string,value:string)=>get(id).textContent=value
// The two full-length portraits need a tighter framing than the flight jackets.
// [accent, face position (% of original), face crop width, gallery scale]
const portraits:Record<string,[string,number,number,number,number]>={
  A:['#c9afff',51,19,111,1], B:['#83c4ff',54,22,132,1.05],
  C:['#ff9873',44,20,137,1.05], D:['#bfa3ff',40,23,129,1.07],
  E:['#88f0cf',49,14,205,1.6], F:['#f5d492',51,17,185,1.56],
  G:['#a4b4ff',48,24,123,1], H:['#d9a1ff',49,24,124,1],
  I:['#ffab7d',48,25,118,1], J:['#fda574',54,20,136,1.12]
}
export function skyBay(pack:NonNullable<typeof skyCup>,parking:Parking,book:ReturnType<typeof scorebook>,
  setup:()=>Setup,launch:(id:SkyId)=>void){
  const root=get('skyBay'),list=get('skyList'),art=get('skyPortrait') as HTMLImageElement
  const pilots=pack.pilots
  let index=pilots.findIndex(p=>p.seat==='E'),half:Half='final',reveal=false
  const selected=()=>skyId(pilots[index],half)
  const rows=pilots.map((p,i)=>{
    const [accent,x,y,width]=portraits[p.seat]
    const row=document.createElement('button')
    row.type='button'
    row.dataset.seat=p.seat
    row.style.setProperty('--accent',accent)
    row.innerHTML='<i></i><span class="skyAvatar"><img alt=""></span><strong></strong><small></small><b>✓</b>'
    row.querySelector('i')!.textContent=p.seat
    row.querySelector('strong')!.textContent=p.name
    const img=row.querySelector('img')!
    img.style.width=width+'%'
    img.style.transform='translate(-'+x+'%,-'+y+'%)'
    img.src=p.portrait
    row.onclick=()=>select(i)
    return row
  })
  list.append(...rows)
  function history(){
    const {entry}=skyEntry(selected())
    const result=get('skyResults')
    result.setAttribute('aria-expanded',String(reveal))
    result.textContent=reveal?'收起赛绩':'查看赛绩'
    get('skyRank').hidden=!reveal
    text('skyRank',reveal?halfName(half)+'第 '+entry.rank+' 名　\n'+recordLine(entry):'')
  }
  function select(i:number){
    index=(i+pilots.length)%pilots.length
    const id=selected(),{pilot,entry}=skyEntry(id),{kit}=entry
    const [accent,x,,,scale]=portraits[pilot.seat]
    const home=setup()
    root.style.setProperty('--accent',accent)
    root.style.setProperty('--size',String(scale))
    if(art.dataset.seat!==pilot.seat){
      art.dataset.seat=pilot.seat
      art.style.transform='translateX(-'+x+'%)'
      art.src=pilot.portrait
      if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
        art.animate([{opacity:.3,translate:'12px 0'},{opacity:1,translate:'0 0'}],{duration:210,easing:'ease-out'})
    }
    get('skyFirst').setAttribute('aria-pressed',String(half==='first'))
    get('skyFinal').setAttribute('aria-pressed',String(half==='final'))
    let cleared=0
    rows.forEach((row,j)=>{
      const p=pilots[j],won=book.score(skyId(p,half)).wins>0
      if(won)cleared++
      const jet=fleet[p[half].kit.jet].name
      row.querySelector('small')!.textContent=jet
      row.querySelector('b')!.hidden=!won
      row.setAttribute('aria-pressed',String(index===j))
      row.setAttribute('aria-label',p.seat+' 席 '+p.name+' · '+jet+(won?' · 已战胜':''))
      row.tabIndex=index===j?0:-1
    })
    text('skyCleared',cleared+' / '+pilots.length)
    text('skyRound',halfName(half)+(pilot.first.sha256===pilot.final.sha256?' · 两版程序相同':''))
    text('skyName',pilot.name)
    text('skySign',pilot.seat+' 席　/　'+pilot.callsign)
    text('skyPlane',jetName(kit.jet))
    text('skyGun',guns[kit.gun].name+' · '+guns[kit.gun].tag)
    kitLabel(get('skyKit'),describePack(kit.pack!))
    text('skyScope','我的战绩 · '+halfName(half)+(book.volatile()?'（仅本页）':''))
    text('skyScore',recordLine(book.score(id)))
    text('skyPlayerName',fleet[home.blue.jet].name+' · '+guns[home.blue.gun].name)
    get('skyPlayer').title='整备我的战机 · '+kitName(home.blue)
    text('skyArea',arenas[home.map].name)
    get('skyLaunch').querySelector('span')!.textContent='迎战 '+pilot.name
    history()
    rows[index].focus({preventScroll:true})
    rows[index].scrollIntoView({block:'nearest',inline:'nearest'})
    void loadPaints().then(()=>{
      if(!root.hidden&&selected()===id)parking.show(kit,entry.paint)
    })
  }
  function open(id?:SkyId){
    if(id){
      const ref=skyEntry(id)
      index=pilots.indexOf(ref.pilot)
      half=ref.half
    }
    get('lobby').classList.add('challenging')
    root.hidden=false
    parking.controls.portrait(true)
    select(index)
  }
  function close(home=true){
    if(root.hidden)return
    root.hidden=true
    get('lobby').classList.remove('challenging')
    parking.move(false)
    if(home){
      parking.show(setup().blue)
      get('skyCupBtn').focus({preventScroll:true})
    }
  }
  function key(e:KeyboardEvent){
    if(root.hidden||e.metaKey||e.ctrlKey||e.altKey)return false
    if(e.code==='Escape'){if(!e.repeat)close()}
    else if(e.code==='ArrowUp'||e.code==='ArrowDown')select(index+(e.code==='ArrowDown'?1:-1))
    else if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      if(!e.repeat){half=half==='first'?'final':'first';select(index)}
    }else if((e.code==='Enter'||e.code==='NumpadEnter')&&list.contains(document.activeElement)){
      if(!e.repeat)get('skyLaunch').click()
    }else return false
    e.preventDefault()
    return true
  }
  get('skyBack').onclick=()=>close()
  get('skyFirst').onclick=()=>{half='first';select(index)}
  get('skyFinal').onclick=()=>{half='final';select(index)}
  get('skyResults').onclick=()=>{reveal=!reveal;history()}
  get('skyLaunch').onclick=()=>launch(selected())
  return {open,close,key,get active(){return !root.hidden}}
}

import {crew,roster,opponents,isOpponent,assigned,type Opponent} from './challengers.ts'
import {badge,paintNumber,tailNumber} from './acePaint.ts'
import {recordLine,type scorebook} from './aceMatch.ts'
import {arenas,guns,kitName,type Setup} from './catalog.ts'
import {fleet,jetName} from './fleet.ts'
import {describePack} from './payload.ts'
import type {Parking} from './parking.ts'

type Rival=Opponent|'ace'|'custom'
const get=(id:string)=>document.getElementById(id)!
const text=(id:string,value:string)=>get(id).textContent=value
const focus=(id:string)=>get(id).focus({preventScroll:true})

export function aceBay(parking:Parking,book:ReturnType<typeof scorebook>,setup:()=>Setup,
  launch:(id:Opponent,rival?:Rival,film?:'watch'|'drill')=>void,sourceFor:(id:Opponent)=>string){
  const root=get('aceBay'),list=get('aceList'),rival=get('aceRival') as HTMLSelectElement
  let current:Opponent=opponents[0],watch=false
  const rows=opponents.map(id=>{
    const entry=document.createElement('button'),p=crew[id]
    entry.type='button'
    entry.dataset.pilot=id
    entry.style.setProperty('--paint',p.paint[2])
    entry.innerHTML=badge(id)+'<strong>'+p.callsign+'</strong><span>'+fleet[p.jet].name+'</span><i></i>'
    if(id==='yaozi'){
      const guest=document.createElement('small')
      guest.textContent='特邀';entry.querySelector('strong')!.append(guest)
    }
    entry.onclick=()=>select(id,true)
    list.append(entry)
    return entry
  })
  function mode(duo:boolean){
    watch=duo
    get('aceDuel').setAttribute('aria-pressed',String(!watch))
    get('aceWatch').setAttribute('aria-pressed',String(watch))
    get('acePlayer').hidden=watch
    get('aceRivalPicker').hidden=!watch
    text('aceLaunch',watch?'开始观战':'开始挑战')
  }
  function select(id:Opponent,move=false){
    const other=rival.value,previous=current
    current=id
    const p=crew[id],map=setup().map
    root.style.setProperty('--pilot',p.paint[2])
    for(const entry of rows){
      const active=entry.dataset.pilot===id
      entry.tabIndex=active?0:-1
      entry.setAttribute('aria-pressed',String(active))
      if(active && move){
        entry.focus({preventScroll:true})
        entry.scrollIntoView({block:'nearest',inline:'nearest'})
      }
    }
    text('aceName',p.callsign)
    text('aceNumber','NO. '+tailNumber(id)+'  /  '+p.title)
    text('aceJet',jetName(p.jet))
    text('aceGun',guns[p.gun].name+' · '+guns[p.gun].tag)
    text('aceStores',describePack(p.pack))
    text('aceMove',p.signature)
    text('aceStyle',p.move)
    text('aceHint',p.counter)
    text('aceScore',recordLine(book.score(id)))
    text('aceScope',(id==='yaozi'?'特邀战绩':'本轮战绩')+(book.volatile()?' · 仅本页':' · 本机'))
    const prior=book.previous(id)
    text('acePrevious',prior?'上期　'+recordLine(prior):'')
    get('acePrevious').hidden=!prior
    text('aceArea',arenas[map].name)
    text('acePlayerName',fleet[setup().blue.jet].name+' · '+guns[setup().blue.gun].name)
    get('acePlayer').title='整备我的战机 · '+kitName(setup().blue)
    get('aceFilm').title=arenas[p.showcase.map].name+' · '+p.callsign+' 对 '+crew[p.showcase.rival].callsign+'　'+p.showcase.hint
    get('aceDrill').title='接管'+crew[p.showcase.rival].callsign+'的'+fleet[crew[p.showcase.rival].jet].name+
      '，试着破解「'+p.signature+'」 · 不计战绩'
    rival.replaceChildren(...opponents.filter(k=>k!==id).map(k=>new Option(crew[k].callsign+' · '+fleet[crew[k].jet].name,k)),
      new Option('夜枭 · 隼影','ace'),new Option('程序 A · '+fleet[setup().blue.jet].name,'custom'))
    rival.value=other && other!==id ? other : other===id && previous!==id ? previous : p.showcase.rival
    parking.show(assigned(id),paintNumber(id))
  }
  function open(id?:string){
    if(isOpponent(id)&&current!==id){
      current=id
      rival.replaceChildren()
    }
    if(root.hidden)parking.controls.portrait()
    root.hidden=false
    get('lobby').classList.add('challenging')
    const total=roster.filter(k=>book.score(k).wins).length
    text('aceProgress','已战胜 '+total+' / '+roster.length)
    rows.forEach((el,i)=>{
      const s=book.score(opponents[i])
      const mark=el.querySelector('i')!
      mark.textContent=s.wins?'✓':''
      el.setAttribute('aria-label',(opponents[i]==='yaozi'?'特邀 · ':'')+crew[opponents[i]].callsign+' · '+fleet[crew[opponents[i]].jet].name+(s.wins?' · 已战胜':''))
    })
    mode(watch)
    select(current,true)
  }
  function close(home=true){
    if(root.hidden)return
    root.hidden=true
    parking.move(false)
    get('lobby').classList.remove('challenging')
    if(home){
      parking.show(setup().blue)
      focus('acesBtn')
    }
  }
  const next=(delta:number)=>select(opponents[(opponents.indexOf(current)+delta+opponents.length)%opponents.length],true)
  function key(e:KeyboardEvent){
    if(root.hidden||e.metaKey||e.altKey||e.ctrlKey)return false
    const code=e.code,el=document.activeElement
    if(el===rival&&code!=='Escape')return true
    if(code==='Escape'){if(!e.repeat)close()}
    else if(code==='ArrowDown'||code==='ArrowUp')next(code==='ArrowDown'?1:-1)
    else if((code==='ArrowLeft'||code==='ArrowRight')&&el?.closest('.aceTabs')){
      mode(code==='ArrowRight')
      focus(watch?'aceWatch':'aceDuel')
    }else if((code==='Enter'||code==='NumpadEnter')&&(el===document.body||el?.closest('#aceList'))){
      if(!e.repeat)get('aceLaunch').click()
    }else return false
    e.preventDefault()
    return true
  }
  get('leaveAces').onclick=()=>close()
  get('aceDuel').onclick=()=>mode(false)
  get('aceWatch').onclick=()=>mode(true)
  get('aceLaunch').onclick=()=>{
    const id=rival.value
    launch(current,watch?(isOpponent(id)||id==='custom'?id:'ace'):undefined)
  }
  get('aceFile').onclick=()=>{
    const a=document.createElement('a')
    const file=new Blob([sourceFor(current)],{type:'text/plain;charset=utf-8'})
    a.href=URL.createObjectURL(file)
    a.download=current+'.pilot.js'
    a.click()
    window.setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  get('aceFilm').onclick=()=>launch(current,crew[current].showcase.rival,'watch')
  get('aceDrill').onclick=()=>launch(current,crew[current].showcase.rival,'drill')
  return {open,close,key,get active(){return !root.hidden}}
}

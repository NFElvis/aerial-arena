import {kitLabel} from './kitLabel.ts'
import {unifiedBattle} from './missionHost.ts'
import {crew,roster,competitiveRoster,opponents,isCompetitive,isOpponent,assigned,type Opponent} from './challengers.ts'
import {badge,paintNumber,tailNumber} from './acePaint.ts'
import {revision as energyRevision} from './e8/revision.ts'
import {recordLine,type scorebook} from './aceMatch.ts'
import {guns,kitName,type Setup} from './e6/weapons.ts'
import {arenas} from './venues.ts'
import {fleet,jetName} from './fleet.ts'
import {describePack} from './payload.ts'
import type {Parking} from './parking.ts'

const get=(id:string)=>document.getElementById(id)!
const text=(id:string,value:string)=>get(id).textContent=value

export function aceBay(parking:Parking,book:ReturnType<typeof scorebook>,setup:()=>Setup,
  launch:(id:Opponent)=>void,sourceFor:(id:Opponent)=>string,leave:()=>void){
  const root=get('aceBay'),list=get('aceList')
  let current:Opponent=roster[0],regular=roster[0],competitive=competitiveRoster[0]
  const rows=opponents.map(id=>{
    const entry=document.createElement('button'),p=crew[id]
    entry.type='button'
    entry.dataset.pilot=id
    entry.style.setProperty('--paint',p.paint[2])
    entry.innerHTML=badge(id)+'<strong>'+p.callsign+'</strong><span>'+fleet[p.jet].name+'</span><i></i>'
    entry.onclick=()=>select(id,true)
    return entry
  })
  function select(id:Opponent,move=false){
    const elite=isCompetitive(id)
    if(!list.childElementCount||isCompetitive(current)!==elite){
      list.replaceChildren(...rows.filter(el=>isCompetitive(el.dataset.pilot)===elite))
      list.setAttribute('aria-label',elite?'竞技王牌':'常驻王牌')
      root.classList.toggle('competitive',elite)
      get('aceRegular').setAttribute('aria-pressed',String(!elite))
      get('aceCompetitive').setAttribute('aria-pressed',String(elite))
      get('aceSpotlight').hidden=!elite
    }
    if(elite){
      competitive=id
      text('aceBio',crew[id].bio)
    }else regular=id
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
    kitLabel(get('aceStores'),describePack(p.pack))
    text('aceMove',p.signature)
    text('aceStyle',p.move)
    text('aceHint',p.counter)
    text('aceScore',recordLine(book.score(id)))
    text('aceScope',(unifiedBattle?'R13':energyRevision)+(elite?' 竞技战绩':' 常驻战绩')+(book.volatile()?' · 仅本页':' · 本机'))
    const prior=book.previous(id)
    text('acePrevious',prior?'上期　'+recordLine(prior):'')
    get('acePrevious').hidden=!prior
    text('aceArea',arenas[map].name)
    text('acePlayerName',fleet[setup().blue.jet].name+' · '+guns[setup().blue.gun].name)
    get('acePlayer').title='整备我的战机 · '+kitName(setup().blue)
    text('aceLaunch','迎战'+p.callsign)
    parking.show(assigned(id),paintNumber(id))
  }
  function open(id?:string){
    if(root.hidden)parking.controls.portrait()
    root.hidden=false
    get('lobby').classList.add('challenging')
    const total=book.cleared()
    text('aceProgress',total+'/'+roster.length)
    get('aceRegular').setAttribute('aria-label','常驻王牌，已战胜 '+total+' / '+roster.length)
    rows.forEach((el,i)=>{
      const s=book.score(opponents[i])
      const mark=el.querySelector('i')!
      mark.textContent=s.wins?'✓':''
      el.setAttribute('aria-label',crew[opponents[i]].callsign+' · '+fleet[crew[opponents[i]].jet].name+(s.wins?' · 已战胜':''))
    })
    select(isOpponent(id)?id:current,true)
  }
  function close(home=true){
    if(root.hidden)return
    root.hidden=true
    parking.move(false)
    get('lobby').classList.remove('challenging')
    if(home){
      parking.show(setup().blue)
      leave()
    }
  }
  get('aceRegular').onclick=()=>select(regular,true)
  get('aceCompetitive').onclick=()=>select(competitive,true)
  function next(delta:number){
    const group:Opponent[]=isCompetitive(current)?competitiveRoster:roster
    if(group.length>1)select(group[(group.indexOf(current)+delta+group.length)%group.length],true)
  }
  function key(e:KeyboardEvent){
    if(root.hidden||e.metaKey||e.altKey||e.ctrlKey)return false
    const code=e.code,el=document.activeElement
    if(code==='Escape'){if(!e.repeat)close()}
    else if(code==='ArrowLeft'||code==='ArrowRight'){
      if(!e.repeat)select(isCompetitive(current)?regular:competitive,true)
    }else if(code==='ArrowDown'||code==='ArrowUp')next(code==='ArrowDown'?1:-1)
    else if((code==='Enter'||code==='NumpadEnter')&&(el===document.body||el?.closest('#aceList'))){
      if(!e.repeat)get('aceLaunch').click()
    }else return false
    e.preventDefault()
    return true
  }
  get('leaveAces').onclick=()=>close()
  get('aceLaunch').onclick=()=>launch(current)
  get('aceFile').onclick=()=>{
    const a=document.createElement('a')
    const file=new Blob([sourceFor(current)],{type:'text/plain;charset=utf-8'})
    a.href=URL.createObjectURL(file)
    a.download=current+'.pilot.js'
    a.click()
    window.setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  return {open,close,key,get active(){return !root.hidden}}
}

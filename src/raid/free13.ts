import {arenaIds,type Kit,type Arena} from '../catalog.ts'
import {arenas} from '../venues.ts'
import {crew,assigned,type Opponent} from '../challengers.ts'
import {deployments,formations,isEntry,tactical} from './rules.ts'
import {diversity15,balance15,review141,type MissionPort} from '../missionHost.ts'
import {training141} from './armament141.ts'
import {worldIndex} from './formation.ts'
import type {PilotBench,SeatAssignment} from './pilotBench.ts'
import type {raidLoadouts} from './loadout.ts'
import type {EntryPlan,RaidConfig} from './types.ts'

type Side=ReturnType<typeof raidLoadouts>
type Preferences={blue:number,red:number,seat:number,seconds:number,entry:EntryPlan,redEntry:EntryPlan}
type Setup=Preferences&{map:Arena,seed:number,kits:Kit[][],paints:number[][],seats:SeatAssignment[]}
type Actions={refresh:()=>void,launch:(id:Opponent)=>void,notice:(msg:string)=>void}
const key='aa1.r13.match',slots=key+'.presets'
function load<T>(k:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem(k)??'null')??fallback}catch{return fallback}
}
function store(k:string,data:unknown){
  try{localStorage.setItem(k,JSON.stringify(data));return true}catch{return false}
}
function size(n:number){return [1,2,3].includes(n)?n:1}
function prefs(p:Preferences):Preferences{
  const blue=size(p.blue??(balance15?2:1)),red=size(p.red??(balance15?2:1))
  return {blue,red,seconds:[150,240,360].includes(p.seconds)?p.seconds:balance15?150:240,
    entry:isEntry(p.entry,diversity15)?p.entry:'cruise',redEntry:isEntry(p.redEntry,diversity15)?p.redEntry:'cruise',
    seat:Number.isInteger(p.seat)&&p.seat>=0&&(p.seat<blue||p.seat>=3&&p.seat<red+3)?p.seat:0}
}
export class FreeRoom{
  options=prefs(load(key,{} as Preferences))
  private saved=load<(Setup|null)[]>(slots,[])
  private seed:HTMLInputElement
  private get<T extends HTMLElement=HTMLElement>(id:string){return this.port.root.getElementById(id) as T}
  constructor(private port:MissionPort,private blue:Side,private red:Side,private pilots:PilotBench,private act:Actions){
    if(!Array.isArray(this.saved))this.saved=[]
    if(review141)pilots.equipSeats=(seats,weapons)=>{
      const side=seats[0]<3?blue:red
      return side.arm(seats.map(i=>i%3),weapons)
    }
    this.seed=this.get('seed')
    this.get('raidPrep').classList.add('unified13')
    this.get('modes11').hidden=true
    this.get('intro').insertAdjacentHTML('afterend',
      '<div id="freeSettings"><button id="field13"></button><select id="duration13" aria-label="对战时限"><option value="150">150 秒</option><option value="240">240 秒</option><option value="360">360 秒</option></select><button id="aces13">飞行员挑战　›</button></div>')
    this.seed.closest('.row')!.insertAdjacentHTML('beforeend','<button id="schemes13">对战方案</button>')
    this.get('pilot').before(Object.assign(document.createElement('select'),{id:'seat13'}))
    this.get('seat13').setAttribute('aria-label','驾驶机位')
    this.get('field13').onclick=()=>this.port.pickMap(()=>this.act.refresh())
    this.get('aces13').onclick=()=>this.port.challenge(id=>{
      this.blue.kits[0]={...port.leader(),pack:port.leader().pack!}
      this.act.refresh()
      if(id)act.launch(id)
    })
    if(balance15)for(const field of ['entry','redEntry'] as const){
      const red=field==='redEntry'
      const pick=document.createElement('select')
      pick.id=field+'15b';pick.className='entry15b'
      pick.setAttribute('aria-label',(red?'红队':'蓝队')+'进场队形')
      for(const [key,text] of Object.entries(diversity15?deployments:formations))pick.add(new Option(text,key))
      pick.onchange=()=>{if(isEntry(pick.value,diversity15)){this.options[field]=pick.value;this.act.refresh()}}
      this.get(red?'redTeam':'team').before(pick)
    }
    this.get('duration13').onchange=e=>{
      this.options.seconds=Number((e.target as HTMLSelectElement).value)
      this.act.refresh()
    }
    this.get('seat13').onchange=e=>{
      this.options.seat=Number((e.target as HTMLSelectElement).value)
      this.act.refresh()
    }
    this.get('schemes13').onclick=()=>this.schemes()
  }
  private schemes(){
    const d=document.createElement('dialog')
    d.id='plans13'
    d.innerHTML='<header><h2>对战方案</h2><button id="closePlans">关闭</button></header>'
    for(let i=0;i<4;i++){
      const row=document.createElement('div'),p=this.saved[i]
      const info=document.createElement('span'),read=document.createElement('button'),save=document.createElement('button')
      info.textContent='0'+(i+1)+'　'+(p&&arenaIds.includes(p.map)?arenas[p.map].name+'　'+p.blue+' 对 '+p.red+'　'+p.seconds+' 秒':'空位')
      read.textContent='载入';read.disabled=!p
      save.textContent=p?'更新':'保存'
      save.onclick=()=>{
        if(p&&save.textContent==='更新'){save.textContent='确认更新';return}
        const snap:Setup={...this.options,map:this.port.area(),seed:Number(this.seed.value),
          kits:[this.blue,this.red].map(o=>structuredClone(o.kits)),paints:[this.blue.paints(3),this.red.paints(3)],seats:this.pilots.snapshot()}
        this.saved[i]=snap
        this.act.notice(store(slots,this.saved)?'方案已保存':'方案仅在本页有效')
        d.close()
      }
      read.onclick=()=>{
        if(!p||!arenaIds.includes(p.map)||!this.pilots.restore(p.seats)){this.act.notice('方案引用的程序不存在');return}
        this.blue.restore(p.kits[0],p.paints[0]);this.red.restore(p.kits[1],p.paints[1])
        this.port.area(p.map);this.seed.value=String(p.seed)
        this.options=prefs(p)
        d.close();this.act.refresh()
      }
      row.append(info,read,save);d.append(row)
    }
    this.port.root.append(d)
    d.onclose=()=>d.remove()
    this.get('closePlans').onclick=()=>d.close()
    d.showModal()
  }
  display(active:boolean,blue:number,red:number){
    for(const name of ['freeSettings','seat13','schemes13'])this.get(name).hidden=!active
    if(active)this.options=prefs({...this.options,blue,red})
    const p=this.options
    if(balance15)for(const field of ['entry','redEntry'] as const){
      const pick=this.get<HTMLSelectElement>(field+'15b')
      pick.hidden=!active||(field==='entry'?blue:red)<2
      pick.value=p[field]
      if(diversity15){
        const hint={left:'二号机从本队左侧进入',right:'二号机从本队右侧进入',mask:'按前方地形择侧，二号机延后进入'}
        const k=p[field]
        pick.title=k==='left'||k==='right'||k==='mask'?hint[k]:formations[k]
      }
    }
    if(review141){
      const human=active?p.seat:0
      for(const [index,side] of [this.blue,this.red].entries()){
        side.training((i,k)=>{
          const seat=index*3+i,driver=this.pilots.assignment(seat)
          if(seat===human||driver.mode!=='preset')return
          const training=training141(driver.scriptId)
          return training?{kit:this.pilots.fit(seat,k),training}:undefined
        })
      }
    }
    if(!active)return
    store(key,p)
    this.get('field13').textContent=arenas[this.port.area()].name+'　⌄'
    this.get<HTMLSelectElement>('duration13').value=String(p.seconds)
    const seat=this.get<HTMLSelectElement>('seat13')
    seat.replaceChildren()
    for(const [offset,n] of [[0,blue],[3,red]])for(let j=0;j<n;j++){
      const i=j+offset
      seat.add(new Option((offset?'红':'蓝')+' '+(j+1)+'　'+['长机','僚机','三号'][j],String(i)))
      const row=this.get(offset?'redLoadouts':'loadouts').children[j]
      row?.classList.toggle('chosen13',p.seat===i)
      if(row)row.querySelector('b')!.textContent=(offset?'红 ':'蓝 ')+(j+1)
    }
    seat.value=String(p.seat)
  }
  seat(c:RaidConfig){
    if(!c.rivals||this.pilots.challenger)return 1
    const bench=this.options.seat
    return bench<3?bench<c.team.length?bench+1:1:bench-3<c.rivals.length?worldIndex(c,bench):1
  }
  configure(c:RaidConfig,manual:boolean,challenge?:Opponent):RaidConfig{
    const p=this.options
    const red=challenge?[assigned(challenge)]:c.rivals!
    const team=challenge?[{...this.port.leader()}]:c.team
    const human=manual?(challenge?0:p.seat):-1
    const name=(i:number)=>human===i?'玩家':this.pilots.rosterName(i,false)
    const fit=(k:Kit,i:number)=>human===i?k:this.pilots.fit(i,k)
    const {entry,redEntry,...base}=c
    return {...base,rules:tactical(c.rules)?c.rules:c.rules==='R15'?'R15':c.rules==='R14'?'R14':'R13',map:this.port.area(),limit:60*(challenge?240:p.seconds),
      ...(tactical(c.rules)&&team.length>1?{entry:p.entry}:{}),
      ...(tactical(c.rules)&&red.length>1?{redEntry:p.redEntry}:{}),
      team:team.map(fit),roster:team.map((_,i)=>({name:name(i),role:['长机','僚机','三号机'][i]})),
      paints:this.blue.paints(team.length),
      rivals:challenge?red:red.map((k,i)=>fit(k,i+3)),
      redPaints:challenge?[this.port.opponent(challenge).paint]:this.red.paints(red.length),
      redRoster:red.map((_,i)=>({name:challenge?crew[challenge].callsign:name(i+3)}))}
  }
}

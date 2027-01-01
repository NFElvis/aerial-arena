import {arenaIds,type Arena,type Kit} from '../catalog.ts'
import {arenas} from '../venues.ts'
import {readSky,saveSky,switchArena} from '../skyOptions.ts'
import type {Human} from './human.ts'

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const button=(id:string,caption:string)=>{
  const b=document.createElement('button')
  b.id=id;b.textContent=caption
  return b
}
export class FlightHub{
  options=readSky(new URLSearchParams(location.search))
  active=false
  private human:Human
  private classic=button('modeClassic','经典飞行')
  private option=button('flightOptions','飞控')
  private terrain=button('aid121','')
  private select=document.createElement('select')
  private level=document.createElement('select')
  constructor(human:Human){
    this.human=human
    this.update()
  }
  private update(){
    const s=this.options
    this.human.sensitivity=s.sensitivity
    if(this.human.sky){
      this.human.sky.protect=s.protect
      this.human.sky.enabled=s.enabled
    }
    this.option.textContent=s.enabled?'环视飞控':'经典飞控'
    this.terrain.textContent='低空辅助　'+(s.protect?'开':'关')
    this.terrain.setAttribute('aria-pressed',String(s.protect))
    this.terrain.title=s.protect?'点击关闭自动拉起。场地边界返航独立生效。':'点击开启近地自动拉起。当前需要自己避山。'
    saveSky(s)
  }
  pauseMarkup(){
    return '<div class="skySwitches"><label><input type="checkbox" id="orbit121">环视指向</label>'+
      '<label><input type="checkbox" id="floor121">低空辅助</label>'+
      '<label><input type="checkbox" id="raw121">锁鼠原始输入</label></div>'
  }
  bind(){
    const input=(id:string)=>$<HTMLInputElement>(id)
    const s=this.options
    const range=input('sens')
    range.value=String(s.sensitivity)
    range.oninput=()=>{s.sensitivity=+range.value;this.update()}
    for(const [id,k] of [['orbit121','enabled'],['floor121','protect'],['raw121','raw']] as const){
      input(id).checked=s[k]
      input(id).onchange=()=>{s[k]=input(id).checked;this.update()}
    }
  }
  mount(choose:()=>void,kit:()=>Kit,settings:()=>void){
    document.body.classList.add('orbit121')
    $('modes11').prepend(this.classic)
    this.classic.onclick=choose
    $('help').before(this.option)
    this.option.onclick=settings
    const bottom=document.createElement('div')
    bottom.id='pilot121'
    const note=document.createElement('span')
    note.textContent='中键回中　·　C 环视　·　P 设置'
    bottom.append(note,this.terrain)
    $('raidPrep').append(bottom)
    this.terrain.onclick=()=>{this.options.protect=!this.options.protect;this.update()}
    const box=document.createElement('div')
    box.id='classic121'
    const level=this.level,map=this.select
    level.id='level121';level.setAttribute('aria-label','经典单挑对手')
    for(const [id,name] of [['rookie','雏燕 · 初训'],['hunter','游隼 · 进阶'],['ace','夜枭 · 王牌']])level.add(new Option(name,id))
    level.value='hunter'
    map.id='map121';map.setAttribute('aria-label','经典战区')
    for(const id of arenaIds)map.add(new Option(arenas[id].name,id))
    try{
      const saved=localStorage.getItem('aa1.r121.airspace')
      if(arenaIds.includes(saved as Arena))map.value=saved!
    }catch{}
    const description=document.createElement('p')
    const update=()=>{
      const arena=arenas[map.value as Arena]
      description.textContent=arena.note
      try{localStorage.setItem('aa1.r121.airspace',map.value)}catch{}
    }
    map.onchange=update;update()
    const open=(kind:'free'|'duel'|'trail'|'lobby'|'high')=>{
      const a=kit()
      const q:Record<string,string>=kind==='lobby'?{}:{jet:a.jet,pack:a.pack??'MMMMSSLB',gun:a.gun,
        missile:a.missile,physics:'realistic',fly:kind==='free'||kind==='high'?'free':'duel',map:map.value,
        level:level.value,seed:$<HTMLInputElement>('seed').value}
      if(kind==='trail')q.drill='trail'
      if(kind==='high')Object.assign(q,{map:'coast',start:'entry',kmh:'810'})
      switchArena('飞行中心/经典飞行.html',this.options,q)
    }
    const row=document.createElement('div')
    row.className='classicFields'
    row.innerHTML='<label>战区</label><label>单挑对手</label>'
    row.children[0].append(map);row.children[1].append(level)
    const launch=document.createElement('div')
    launch.className='classicActions'
    for(const [id,name,path] of [['classicFree','自由试飞　↗','free'],['classicDuel','单机对战','duel'],
      ['classicTrail','尾追靶场 · 云岬','trail'],['classicHangar','完整经典机库','lobby']] as const){
      const b=button(id,name);b.onclick=()=>open(path);launch.append(b)
    }
    const hint=document.createElement('small')
    hint.textContent='试飞、单挑和打靶沿用上方配装。完整机库保留自编程序、比赛与历史回放。'
    const high=button('classicHigh','机动试飞　 ·　 云岬上空　1,500 m　 /　 810 km/h　 ↗')
    high.title='带当前机体和挂载从较高处进入自由飞行，练习向上越顶与回头。'
    high.onclick=()=>open('high')
    box.append(row,description,launch,high,hint)
    $('loadouts').after(box)
  }
  draw(){
    $('base').classList.toggle('classicMode',this.active)
    this.classic.setAttribute('aria-pressed',String(this.active))
    if(this.active){
      $('modeRaid').setAttribute('aria-pressed','false')
      $('modeBattle').setAttribute('aria-pressed','false')
      $('raidPrep').querySelector('h1')!.textContent='经典飞行'
      document.querySelector('.brand i')!.textContent='试飞中心'
      $('intro').textContent='六个战区　 /　单机对战　·　自由试飞　·　尾追练习'
      $('blueTeamTitle').textContent='驾驶机体'
    }
    $('stamp').textContent='R12.1　/　环视'
  }
}

import type {Playlist} from './cupCast.ts'
import {airspacePhoto} from './arenaPicker.ts'
import {highlightAt,topMoments,type Moment} from './cupMoments.ts'
import {badge} from './acePaint.ts'
import {arenas} from './catalog.ts'
import {crew,opponents} from './challengers.ts'
import {failureText,type Card} from './contest.ts'
import {HZ,sides} from './contestRules.ts'
import {jetName} from './fleet.ts'
import type {Highlight} from './cupArchive.ts'
import {complete,resolution,roundName,table,tally,tapeId,type Cup,type Flight,type Tie} from './tournament.ts'

export const el=(id:string)=>document.getElementById(id)!
export const btn=(id:string)=>el(id) as HTMLButtonElement
export const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls='')=>{
  const n=document.createElement(tag)
  if(text!==undefined)n.textContent=text
  n.className=cls
  return n
}
function action(label:string,run:()=>void,title=label){
  const b=node('button',label)
  b.onclick=run;b.title=title
  return b
}
export function insignia(card:Card){
  const mark=node('i',undefined,'cupMark')
  const id=opponents.find(k=>card.identity==='id:arena.'+k||card.identity==='id:'+k||k==='yaozi'&&card.callsign===crew[k].callsign&&card.author==='Claude Sonnet 5.5')
  mark.innerHTML=id?badge(id):'<svg aria-hidden="true"><use href="#code"/></svg>'
  return mark
}
export const formatName=(cup:Cup)=>cup.format==='league'?'循环积分赛':'单败淘汰赛'
export const matchName=(cup:Cup,t:Tie)=>roundName(cup,t.round)+(cup.rounds[t.round].length>1?' · 第 '+(t.index+1)+' 组':'')
const name=(cup:Cup,id:number|null)=>id===null?'轮空':cup.players[id].callsign
function time(tick:number){
  const s=Math.floor(tick/HZ)
  return String(Math.floor(s/60)).padStart(2,'0')+'∶'+String(s%60).padStart(2,'0')
}
export function rankings(cup:Cup,filter:(id:number)=>void){
  const sheet=node('table',undefined,'cupTable')
  const header=sheet.createTHead().insertRow()
  for(const key of ['名次','飞行员','已赛','胜','平','负','违规','净机况','积分'])header.append(node('th',key))
  const body=sheet.createTBody()
  for(const line of table(cup)){
    const p=cup.players[line.id],row=body.insertRow()
    if(line.played&&line.rank===1)row.className='topPilot'
    row.insertCell().textContent=line.played?String(line.rank):'–'
    const pick=action('',()=>filter(line.id),'查看 '+p.callsign+' 的赛程')
    pick.append(insignia(p),node('span',p.callsign))
    row.insertCell().append(pick)
    for(const stat of [line.played,line.wins,line.draws,line.losses,line.penalties,line.delta,line.points])
      row.insertCell().textContent=String(stat)
  }
  return sheet
}

type Select=(t:Tie)=>void
export function fixtures(cup:Cup,selected:Tie,next:Tie|undefined,choose:Select,filter?:number){
  const wrap=node('div',undefined,'cupRounds')
  if(filter!==undefined)wrap.append(action(cup.players[filter].callsign+' 的赛程　×',()=>choose(selected),'显示全部选手'))
  for(const [r,round] of cup.rounds.entries()){
    const matches=round.filter(t=>filter===undefined||t.seats.includes(filter))
    if(!matches.length)continue
    wrap.append(node('h4',roundName(cup,r)+'　/　'+arenas[round[0].map].name))
    for(const t of matches){
      const row=action('',()=>choose(t),matchName(cup,t))
      const [a,b]=tally(t).players
      row.setAttribute('aria-pressed',String(t===selected))
      const scored=complete(t)&&t.games.length
      const status=!t.games.length?'轮空':scored?'完赛':next===t?'当前':'待赛'
      row.append(node('small',status),node('span',name(cup,t.seats[0])),
        node('b',scored?a.points+' – '+b.points:'VS'),node('span',name(cup,t.seats[1])))
      if(t===next)row.className='playing'
      wrap.append(row)
    }
  }
  return wrap
}
export function bracket(cup:Cup,selected:Tie,choose:Select){
  const tree=node('div',undefined,'cupTree')
  const n=cup.rounds[0].length
  for(let count=n,r=0;count>=1;count/=2,r++){
    const column=node('div')
    column.append(node('h4',count===1?'决赛':count===2?'半决赛':count*2+' 强'))
    for(let i=0;i<count;i++){
      const t=cup.rounds[r]?.[i]
      const box=node('div',undefined,'bracketPair')
      const b=action('',()=>{if(t)choose(t)},t?matchName(cup,t):'等待上一轮')
      b.disabled=!t
      b.setAttribute('aria-pressed',String(t===selected))
      const winner=t&&complete(t)?resolution(t).winner:null
      const stats=t&&tally(t).players
      for(const s of sides){
        const row=node('span')
        const id=t?.seats[s]
        if(id!=null)row.append(insignia(cup.players[id]))
        row.append(node('span',id===undefined?'待晋级':name(cup,id)))
        if(t?.games.length&&complete(t))row.append(node('b',String(stats![s].points)))
        if(id!=null&&winner===id)row.className='advanced'
        b.append(row)
      }
      box.append(b);column.append(box)
    }
    tree.append(column)
  }
  return tree
}

export type Reel={tape:string,title:string,film:Blob,list?:Playlist}
type Ops={cast?:()=>void,play:(g:Flight,mark?:Moment)=>void,save:(g:Flight)=>void,star:(g:Flight)=>void}
export function detail(cup:Cup,t:Tie,stars:Map<string,Highlight>,ops:Ops){
  const pane=el('cupDetail'),stats=tally(t)
  const head=node('div',undefined,'cupRow')
  head.append(node('span',matchName(cup,t)),node('small',arenas[t.map].name))
  if(ops.cast&&t.games.some(g=>g.decision))head.append(action('本组转播',ops.cast))
  const duel=node('div',undefined,'cupDuel')
  for(const s of sides){
    const id=t.seats[s],item=node('div')
    if(id!==null){
      const p=cup.players[id]
      item.append(insignia(p),node('b',p.callsign),node('small',jetName(p.kit.jet)))
      item.title=p.author+' · '+p.sha256.slice(0,12)
    }else item.append(node('small','轮空'))
    duel.append(item)
    if(!s)duel.append(node('strong',stats.scored?stats.players.map(p=>p.points).join(' – '):'VS'))
  }
  let label='同一开局，换边两局后计分'
  if(complete(t)){
    if(cup.format==='knockout'){
      const {winner,reason}=resolution(t)
      label=(winner===null?'':name(cup,winner)+'　·　')+reason
    }else label='双局完赛　·　积分已更新'
  }else if(t.games.length>2)label='积分持平，增加两局换边加赛'
  pane.replaceChildren(head,duel,node('div',label,'cupVerdict'))
  for(const [i,g] of t.games.entries()){
    const row=node('div',undefined,'cupGame')
    const d=g.decision,round=i<2?'第 '+(i+1)+' 局':'加赛 '+(i-1)
    const seat=name(cup,t.seats[g.swap])
    const heading=node('div',undefined,'cupRow')
    heading.append(node('b',round),node('small',seat+' 执蓝'))
    row.append(heading)
    if(!d){heading.append(node('small','待赛'));pane.append(row);continue}
    const r=d.score,verdict=r.verdict==='doubleFault'?'双判负':r.winner===2?'平局':name(cup,t.seats[r.winner^g.swap])+' 胜'
    heading.append(node('strong',verdict))
    row.append(node('small',time(r.tick)+'　'+r.reason+'　蓝 '+r.life[0]+'% / 红 '+r.life[1]+'%'))
    for(const f of d.failures)row.append(node('small',failureText(f),'cupCaution'))
    if(g.aborts.length)row.append(node('small','裁判中止后按原开局重赛'))
    const buttons=node('div',undefined,'cupGameControls')
    if(r.tick){
      const point=highlightAt(g)
      const marked=stars.has(tapeId(cup,t,g)+'@'+point.tick)
      buttons.append(action('全局回放',()=>ops.play(g)),action(g.pick?.tag??'看关键段',()=>ops.play(g,point),g.pick?.detail??'跳至关键段'),
        action(marked?'★ 已收藏':'☆ 收藏',()=>ops.star(g),'收藏本局关键段'))
    }
    buttons.append(action('保存',()=>ops.save(g),'保存本局 .sortie.json'))
    row.append(buttons);pane.append(row)
  }
}
export function picks(cup:Cup|undefined,play:(t:Tie,g:Flight,m:Moment)=>void){
  const box=el('cupPicks')
  box.replaceChildren()
  if(cup)for(const {tie,game,point} of topMoments(cup)){
    const b=action('',()=>play(tie,game,point),point.detail)
    b.style.backgroundImage='linear-gradient(0deg,#051324f5,#0e223779),url("'+airspacePhoto(tie.map)+'")'
    const names=tie.seats.map(i=>name(cup,i))
    b.append(node('small',point.tag+'　/　'+arenas[tie.map].name),node('b',names.join('　VS　')),
      node('span',point.detail+'　›'))
    box.append(b)
  }
  el('cupPickGroup').hidden=!box.childElementCount
}
export function collection(stars:Map<string,Highlight>,play:(h:Highlight)=>void,save:(h:Highlight)=>void,remove:(h:Highlight)=>void){
  const list=el('cupClips')
  list.replaceChildren()
  if(!stars.size)list.append(node('p','在赛程里收藏关键段，或在回放中点「收藏此刻」，这里就能直接重看。'))
  for(const h of [...stars.values()].sort((a,b)=>b.created-a.created)){
    const card=node('article')
    const bio=node('div')
    bio.append(node('small',h.title+' · '+arenas[h.map].name),node('b',h.names.join('　VS　')),
      node('small',time(h.tick)+'　·　跟随 '+h.names[h.focus]+'　·　'+new Date(h.created).toLocaleDateString()))
    card.append(bio,action('播放',()=>play(h)),action('保存全局',()=>save(h)),action('移除',()=>remove(h)))
    list.append(card)
  }
}

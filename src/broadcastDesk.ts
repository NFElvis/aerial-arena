import {hasBeam,exposure,seconds} from './e6/telemetry.ts'
import {HZ,LIMIT,position,skyDist,type Match,type Slot} from './core.ts'
import {sides,WINDOW,lateHit,nearScore} from './contestRules.ts'
import {originalKit} from './stores.ts'
import {kitLabel} from './kitLabel.ts'
import {kitName,missiles} from './catalog.ts'
import {arenas} from './venues.ts'
import {jetName} from './fleet.ts'
import {diagramSvg} from './airframeDiagram.ts'
import {endingPlan} from './duelEnd.ts'
import {currentEpisode,type Playlist} from './cupCast.ts'
import {rundown,cueAt,type Shot} from './broadcast.ts'
import {programmeEdit,replayLength,studioShot,targetOpacity,type StudioShot} from './airEdit.ts'
import {routes,healthTrace} from './airGraphics.ts'
import {callMatch,lineAt} from './commentary.ts'
import {ownerOf,badge} from './acePaint.ts'
import {airspacePhoto} from './arenaPicker.ts'
import {crew} from './challengers.ts'
import type {View} from './view.ts'

const el=(id:string)=>document.getElementById(id)!
const text=(n:Element,value:string)=>{if(n.textContent!==value)n.textContent=value}
const node=(tag:string,value:string)=>{
  const child=document.createElement(tag)
  child.textContent=value
  return child
}
const pad=(n:number)=>String(n).padStart(2,'0')
const clock=(t:number)=>pad(Math.floor(t/60))+':'+pad(t%60)
const distance=(d:number)=>d>999?(d/1000).toFixed(1)+' km':Math.round(d)+' m'
const side=(i:Slot)=>i?'airRed':'airBlue'
const slot=(id:string,i:Slot)=>el(id).querySelector<HTMLElement>('.'+side(i))!

function laurel(){
  const svg=el('airLaurel')
  if(svg.childElementCount)return
  const leaves=Array.from({length:12},(_,i)=>{
    const y=128-i*8.65,x=26+.007*(y-69)**2
    const tilt=-(y-72)*.86
    return '<g transform="translate('+x+' '+y+') rotate('+tilt+')"><path d="M0 4 Q-11 -1 -9 -12 Q-1 -8 0 4"/><path d="M1 4 Q9 1 9 -8 Q1 -4 1 4"/></g>'
  }).join('')
  const stem='<path fill="none" stroke="currentColor" d="M108 144 Q-10 117 44 27"/>'
  svg.innerHTML=stem+leaves+'<g transform="translate(208 0) scale(-1 1)">'+stem+leaves+'</g>'
}
export function broadcastDesk(frames:Match[],from:number,names:string[],list?:Playlist,liveries?:[number,number]){
  const first=frames[from],end=frames.at(-1)!,episode=currentEpisode(list),map=arenas[first.p[0].map]
  const winner=end.winner,decision=end.court?.verdict
  const finish=winner!==null&&end.p.some(p=>!p.life)&&(!end.court||decision==='elimination')
    ?endingPlan(end,from,null,frames):undefined
  const plan=rundown(frames,from)
  const second=!!episode&&episode.title.endsWith('2 局')
  const edit=programmeEdit(frames,from,plan,second)
  const script=callMatch(frames,from,names,edit.beats,episode?.before)
  const call=el('airCall'),topic=call.querySelector('b')!,words=call.querySelector('span')!,greeting=el('airGreeting')
  const after=finish?finish.duration-finish.pre:end.tick===from?0:1.2
  const root=el('broadcast'),score=el('airScore'),ticker=el('airTicker'),intro=el('airIntro'),report=el('airReport')
  const target=el('airTarget'),timer=el('airClock'),tempo=el('airTempo'),replay=el('airReplay')
  const targetLabel=target.querySelector('span')!
  const chart=el('airChart') as HTMLCanvasElement,portrait=el('airPortrait')
  const next=list?.episodes[list.cursor+1]
  text(el('airShow'),list?(list.example?map.name+'表演赛　':'锦标赛　')+(list.cursor+1)+' / '+list.episodes.length:'苍穹竞技场')
  text(el('airStage'),episode&&list?.example?map.tag:(episode?episode.title+'　·　':'空战转播　/　')+map.name)
  const health=sides.map(i=>{
    const a=first.p[i],name=names[i],pilot=ownerOf(a.jet,liveries?.[i]??i)
    const strip=slot('airScore',i),life=node('strong','100%'),bar=node('i','')
    const bio=node('b',name),crest=node('span','')
    bio.title=name
    if(pilot)crest.innerHTML=badge(pilot)
    else crest.textContent=i?'02':'01'
    strip.replaceChildren(crest,bio,life,bar)
    const gear=slot('airIntro',i),icon=node('div','')
    icon.innerHTML=diagramSvg(a.jet)
    const description=node('div','')
    const signature=pilot?'　/　'+crew[pilot].signature:''
    const load=node('small','')
    kitLabel(load,kitName(originalKit(a)))
    description.append(node('em',jetName(a.jet)+signature),node('b',name),load)
    gear.replaceChildren(icon,description)
    return {life,bar,strip}
  })
  const champion=episode?.champions?.length===1?episode.champions[0]:undefined
  report.dataset.winner=winner===2?'draw':winner?'red':'blue'
  const crowned=champion!==undefined&&winner!==null&&winner!==2&&names[winner]===champion
  report.classList.toggle('crowned',crowned)
  const headline=decision==='doubleFault'?'双方判负':winner===2?'平局':winner===null?'回放结束':names[winner]+' 获胜'
  text(el('airWinner'),headline)
  text(el('airResult'),(list?.example&&episode?episode.title:(episode?episode.title+'　·　':'')+map.name)+'　/　'+clock(Math.floor(end.tick/HZ))+'　/　'+end.reason)
  const comeback=winner!==null&&winner!==2&&plan.deficit>=20&&decision!=='forfeit'
  const foul=decision==='forfeit'||decision==='doubleFault'
  const strike=plan.turn??plan.cues.filter(c=>c.side===winner&&c.rank>=6&&c.title!=='机动脱险').at(-1)
  const pivot=strike?strike.detail+' · '+strike.title:''
  text(el('airRecap'),foul?'裁判判罚':comeback?'曾落后 '+plan.deficit+' 点　/　'+(pivot||'逆转取胜'):
    pivot||'最近交会　'+distance(plan.closest))
  const stats=el('airComparison')
  stats.replaceChildren()
  const line=(label:string,a:string,b:string)=>{
    stats.append(node('b',a),node('span',label),node('b',b))
  }
  const [a,b]=end.p
  line('飞行员',names[0],names[1])
  line('剩余机况',a.life+'%',b.life+'%')
  line('机炮命中',String(exposure(a).podHits),String(exposure(b).podHits))
  if(hasBeam(a)||hasBeam(b))line('星弦照中',hasBeam(a)?seconds(exposure(a).hit):'—',hasBeam(b)?seconds(exposure(b).hit):'—')
  line('导弹命中',String(a.rocketHits),String(b.rocketHits))
  line('机动规避',String(a.dodges),String(b.dodges))
  if(episode)line('本组得分',String(episode.after[0]),String(episode.after[1]))
  text(el('airAdvance'),episode?.result??'')
  el('airGraph').hidden=foul||end.tick-from<2*HZ
  healthTrace(el('airTrace') as HTMLCanvasElement,frames,from,plan.turn?.tick)
  text(el('airGraphNote'),plan.turn?clock(Math.floor(plan.turn.tick/HZ))+'  '+plan.turn.title:'')
  if(winner===0||winner===1){
    text(portrait.querySelector('small')!,crowned?'锦标赛冠军':'本局胜方　/　'+jetName(end.p[winner].jet))
    text(portrait.querySelector('b')!,names[winner])
  }
  const award=episode?.award
  const medal=el('airAward')
  medal.hidden=true
  if(award){
    laurel()
    medal.style.backgroundImage='radial-gradient(ellipse at 50% 35%,#07142796,#031123d9 69%,#010b19fd),url("'+airspacePhoto(first.p[0].map)+'")'
    el('airCrest').innerHTML=award.crest?badge(award.crest):'<svg aria-hidden="true"><use href="#trophy"/></svg>'
    text(el('airAwardTitle'),award.title)
    text(el('airAwardField'),award.field)
    text(el('airChampion'),award.name)
    el('airChampion').classList.toggle('longTitle',Array.from(award.name).length>12)
    text(el('airAwardJet'),award.jet)
    text(el('airAwardRecord'),award.stats)
  }
  const phase={elapsed:0,settled:false,transition:false,include:false,showReport:false}
  const resultsAt=()=>after+(phase.include&&edit.insert?replayLength:0)
  const studio=()=>studioShot(edit,frames,after,phase.elapsed,phase.include)
  const duration=()=>resultsAt()+5.6
  function render(s:Match,view:View,focus:Slot,shot:Shot,displayTick:number,rate:number,compact:boolean,captions:boolean,cut?:StudioShot){
    const done=displayTick>=end.tick&&winner!==null
    const recap=done&&phase.elapsed>=resultsAt()
    medal.hidden=!(award&&recap&&phase.settled&&!phase.showReport)
    const rewind=done&&cut?.kind==='review'
    const opening=!done&&s.tick-from<4.7*HZ&&shot.label==='出场'
    const speech=captions&&!done?lineAt(compact?script.edited:script.full,displayTick):undefined
    greeting.hidden=!opening||!speech
    call.hidden=opening||!speech
    if(speech){
      if(opening)text(greeting,speech.text)
      else{
        call.className=speech.side===undefined?'neutral':side(speech.side)
        text(topic,speech.topic);text(words,speech.text)
      }
    }
    root.classList.toggle('reprise',!!rewind)
    root.classList.toggle('onMap',!!view.map&&!done)
    root.classList.toggle('results',recap)
    score.hidden=recap||!!rewind;ticker.hidden=opening||recap||!!rewind;intro.hidden=!opening;report.hidden=!recap||!medal.hidden
    target.hidden=tempo.hidden=chart.hidden=true
    replay.hidden=!rewind
    if(rewind&&edit.insert){
      const c=edit.insert
      const before=cut.tick<c.beat
      const moment=frames[Math.floor(cut.tick)]
      const leader=moment.p[c.focus],rival=moment.p[1-c.focus]
      const gap=leader.life-rival.life
      const note=before?'间距 '+distance(skyDist(leader,rival)):c.caption
      const extra=gap===0?'双方机况持平':(gap<0?'落后 ':'领先 ')+Math.abs(gap)+' 点'
      text(replay.querySelector('time')!,clock(Math.floor(cut.tick/HZ)))
      text(replay.querySelector('strong')!,names[c.focus]+'　/　'+(before?'交锋前':c.title))
      text(replay.querySelector('small')!,note+'　·　'+extra)
      replay.style.setProperty('--progress',String(cut.progress))
      return
    }
    if(recap){
      const seconds=Math.max(0,Math.ceil(duration()-phase.elapsed))
      portrait.hidden=cut?.kind!=='portrait'
      report.classList.toggle('solo',portrait.hidden)
      text(el('airTease'),next?'接下来　'+next.title+'　·　'+next.duel.join('  VS  ')+'　'+seconds+' 秒':list?'本次转播结束':'本局结束')
      if(captions&&!phase.settled&&phase.elapsed-resultsAt()<4.8)return script.closing
      return
    }
    for(const i of sides){
      const {life,bar,strip}=health[i],p=s.p[i]
      text(life,p.life+'%')
      bar.style.transform='scaleX('+p.life/100+')'
      strip.classList.toggle('airFollow',i===focus)
    }
    const limit=s.court?.end??LIMIT
    text(timer.querySelector('b')!,clock(Math.ceil(Math.max(0,limit-s.tick)/HZ)))
    const closeFinish=s.court&&s.winner===null&&s.tick>=LIMIT-WINDOW&&nearScore(s)
    text(timer.querySelector('small')!,limit>LIMIT?'加时':closeFinish&&s.court?
      (lateHit(s.court)?'预计加时':s.p.every(p=>p.life===100)?'暂各 0 分':'暂各 1 分'):episode?'组分 '+episode.before.join(' – '):'剩余时间')
    const cue=cueAt(plan,Math.floor(displayTick))
    const close=finish&&end.tick-displayTick<Math.min(finish.tail,13)
    const label=done?'终场':close?'特写':shot.lens==='flyby'?'长焦跟拍':shot.label
    const range=skyDist(...s.p)
    if(!done&&view.map){
      chart.hidden=false;routes(chart,s,frames,view.map,names)
    }
    if(!done&&Math.abs(rate-1)>.045){
      tempo.hidden=false
      text(tempo,(rate>1?'快进　':'慢放　')+Number(rate.toFixed(1))+'×')
    }
    const banner=el('airAction')
    const flight=shot.missile===undefined||close?undefined:s.projectiles.find(m=>m.id===shot.missile)
    const gap=flight&&skyDist(flight,s.p[1-flight.owner])
    ticker.className=side(focus)
    banner.className=flight?side(flight.owner):cue?side(cue.side):''
    const delta=Math.round(Math.abs(s.p[0].y-s.p[1].y))
    const context=view.map?'高度差 '+distance(delta):edit.comment.get(Math.floor(displayTick/15)*15)
    text(el('airLens'),view.map?'战术俯瞰　/　近 9 秒航迹':names[focus]+'　/　'+label)
    text(banner,done&&!finish?end.reason:flight?missiles[flight.card??'standard'].name+'　·　距'+names[1-flight.owner]+' '+distance(gap!):
      cue?(cue.title==='近距交汇'?'':names[cue.side]+'　')+cue.title+' · '+cue.detail:
      '相距 '+distance(range)+'　·　'+(context??Math.round(s.p[focus].speed*3.6)+' km/h'))
    if(done||opening||close||view.map||shot.mode===1||shot.mode===7||!view.rivalVisible)return speech
    const opacity=targetOpacity(shot,range,gap)
    if(!opacity)return speech
    const opponent=focus?0:1
    const inbound=flight&&flight.owner!==focus
    const point=position(s.p[opponent])
    if(inbound)point.set(flight.x,flight.y,flight.z)
    const aim=view.project(point)
    const x=aim.x/view.width,y=aim.y/view.height
    if(!aim.back&&x>.09&&x<.91&&y>.19&&y<.78){
      text(targetLabel,inbound?'来弹':names[opponent]);target.className=side(opponent)
      target.style.opacity=String(opacity)
      target.style.left=x*100+'%';target.style.top=y*100+'%';target.hidden=false
    }
    return speech
  }
  return {plan,edit,phase,finish,render,after,duration,resultsAt,studio,second,award}
}

import {exposure,hasBeam,seconds} from './e6/telemetry.ts'
import {HZ,skyDist,type Match,type Slot} from './core.ts'
import {partName} from './damage.ts'
import {pursuitMoment} from './pursuit.ts'
import {terrainBreak} from './terrainBreak.ts'
import {finalDamage,finishingHit,zoneName} from './hitFeedback.ts'
import {weaponLedger,weaponTable,type WeaponReport} from './weaponReport.ts'

export type Moment={tick:number,title:string,note:string,seat:Slot,priority:number,rewind?:number}
type Point={tick:number,life:[number,number]}
export type Report={
  from:number,end:number,headline:string,curve:Point[],moments:Moment[],
  closing?:{tick:number,opponent:number,hits:number,shots:number,seat:Slot,illumination?:number,beamHits?:number}
  near:number,quiet:number,passes:number,deficit:number,
  weapons:WeaponReport
  flight:{mean:number,peak:number,climb:number,returns:number,changes:number}[]
}

const side=(s:Slot)=>s?'红方':'蓝方'
const stamp=(ticks:number)=>{
  const seconds=Math.floor(ticks/HZ)
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
}
export const momentStart=(r:Report,tick:number)=>Math.max(r.from,Math.min(r.end-1,tick-3*HZ))

// Only copied whole frames count. A practice branch starts a new report,
// even when an earlier recording is still available for comparison.
export function analyseFlight(frames:Match[],start=0,player:Slot|null=null):Report|undefined{
  const end=frames.length-1,last=frames[end]
  if(!last||last.free||last.winner===null||start>=end)return
  let from=end
  while(from>start&&frames[from-1]?.tick===from-1)from--
  if(from>=end)return
  const winner=last.winner
  const weapons=weaponLedger(frames[from])
  const curve:Point[]=[],events:Moment[]=[]
  const flight=[0,1].map(()=>({mean:0,peak:0,climb:0,returns:0,changes:0}))
  let closing:Report['closing']
  let near=0,passes=0,inside=false,closest=Infinity,meet=from
  let first:Moment|undefined,worst:Moment|undefined,lead:Moment|undefined
  let deficit=0,low=from,most=0,changed=from,leader=0,swaps=0
  for(let tick=from;tick<=end;tick++){
    const s=frames[tick],prev=frames[Math.max(tick-1,from)]
    const [a,b]=s.p
    if(tick>from)weapons.record(s,prev)
    // Count only the human branch. The final release is still unresolved
    // until the last flying piece and any delayed second beat are gone.
    if(player!==null&&!closing&&frames[from].p[player].rockets>0){
      const own=s.p[player]
      if(!own.rockets&&!own.flight&&!own.salvo){
        const final=last.p[player]
        closing={tick,seat:player,opponent:s.p[1-player].life,hits:final.hits-own.hits,shots:final.shots-own.shots}
        if(hasBeam(final)){
          const f=exposure(final),start=exposure(own)
          closing.illumination=f.on-start.on
          closing.beamHits=f.hit-start.hit
          closing.shots-=closing.illumination
          closing.hits-=closing.beamHits
        }
      }
    }
    const range=skyDist(a,b)
    if(range<closest){closest=range;meet=tick}
    if(tick>from&&range<800)near++
    if(!inside&&range<550){passes++;inside=true}
    if(range>850)inside=false
    if(tick===from||a.life!==prev.p[0].life||b.life!==prev.p[1].life){
      curve.push({tick,life:[a.life,b.life]})
      changed=tick
      const next=Math.sign(a.life-b.life)
      if(leader&&next&&leader!==next){
        const seat:Slot=next>0?0:1
        swaps++
        lead={tick,seat,title:side(seat)+'反超',note:'蓝方 '+a.life+'% · 红方 '+b.life+'%',priority:90}
      }
      if(next)leader=next
    }
    if(winner!==2&&tick<end){
      const gap=winner===0?b.life-a.life:a.life-b.life
      if(gap>deficit){deficit=gap;low=tick}
    }
    if(tick>from&&s.collision?.tick===tick)events.push({tick,seat:player??0,title:'两机相撞',
      note:'蓝方 −'+s.collision.loss[0]+' · 红方 −'+s.collision.loss[1],priority:94})
    for(const i of [0,1] as const){
      const p=s.p[i],q=prev.p[i],stats=flight[i]
      stats.mean+=p.speed
      stats.peak=Math.max(stats.peak,p.speed)
      if(tick===from)continue
      stats.climb+=Math.max(0,p.y-q.y)
      if((p.returnTurn||p.returnDive)&&!(q.returnTurn||q.returnDive))stats.returns++
      if(p.gun!==q.gun||p.missile!==q.missile)stats.changes++
      const loss=q.life-p.life
      if(loss<=0)continue
      const touch=s.collision?.tick===tick
      const hit=s.strikes?.[i?0:1]
      const zone=p.crashed?(s.reason.includes('撞上')?s.reason:'触地'):touch?'相撞':
        hit?.tick===tick?zoneName(hit):p.hitPart?partName[p.hitPart]:'受损'
      const note=side(i)+' '+q.life+'% → '+p.life+'% · '+zone
      if(!first)first={tick,seat:i,title:'首次受损',note,priority:45}
      if(!touch&&(player===null||player===i)&&loss>=most){
        most=loss
        worst={tick,seat:i,title:p.crashed?'撞击地形':player===null?'单次损失最大':'本方损失最大',note,priority:66}
      }
    }
  }
  for(const p of flight){
    p.mean=Math.round(p.mean*3.6/(end-from+1))
    p.peak=Math.round(p.peak*3.6)
    p.climb=Math.round(p.climb)
  }
  if(first)events.push(first)
  if(lead)events.push(lead)
  if(worst)events.push(worst)
  const cover=terrainBreak(frames,from)
  if(cover){
    const {tick,at:rewind,duration,range,reset}=cover
    events.push({tick,rewind,seat:player??reset??0,title:'地形遮挡',priority:reset===undefined?56:76,
      note:'失去目视 '+(duration/HZ).toFixed(1)+' 秒 · '+
        (reset===undefined?'重见时相距 '+range+' 米':side(reset)+'锁定进度归零')})
  }
  const chase=pursuitMoment(frames,from)
  if(chase)events.push({tick:chase.tick,seat:chase.seat,rewind:chase.at,
    title:chase.reversed?'反咬命中':'咬尾命中',priority:chase.reversed?88:70,
    note:side(chase.seat)+' · '+chase.weapon+' · 开火距离 '+chase.range+' 米'})
  if(closest<550)events.push({tick:meet,title:'最近交汇',seat:player??0,
    note:'两机中心相距 '+Math.round(closest)+' 米',priority:54})
  const quiet=Math.floor((end-changed)/HZ)
  if(winner!==2&&deficit>=20){
    const [a,b]=frames[low].p
    events.push({tick:low,seat:winner,title:side(winner)+'最大劣势',
      note:'蓝方 '+a.life+'% · 红方 '+b.life+'%',priority:98})
  }
  if(quiet>=30&&changed>from)events.push({tick:changed,title:'最后一次机况变化',
    note:'此后 '+quiet+' 秒双方机况未变',seat:player??0,priority:91})
  const [blue,red]=last.p
  const score='蓝方 '+blue.life+'% · 红方 '+red.life+'%'
  const strike=finishingHit(last)
  const finalNote=strike?side(winner?0:1)+'被击毁 · '+finalDamage(strike):score
  events.push({tick:end,title:last.reason==='时间结束'?'时间到':'终局',note:finalNote,seat:player??(winner===2?0:winner),priority:58})
  const moments:Moment[]=[]
  for(const e of events.sort((a,b)=>b.priority-a.priority)){
    if(!moments.some(m=>Math.abs(m.tick-e.tick)<2.5*HZ))moments.push(e)
    if(moments.length>=3)break
  }
  moments.sort((a,b)=>a.tick-b.tick)
  const leadGap=Math.abs(blue.life-red.life)
  const headline=winner===2?(blue.life===0?'两机同时出局':changed===from?'双方机况全程未变':'终场双方机况相同'):
    deficit>=20?side(winner)+'曾落后 '+deficit+' 点，最终翻盘':
    last.reason==='时间结束'?side(winner)+'以 '+leadGap+' 点优势胜出':
    last.reason==='空中相撞'?side(winner)+'在碰撞后胜出':
    last.p[winner===0?1:0].crashed?side(winner===0?1:0)+'撞击地形，比赛结束':
    swaps?side(winner)+'在 '+stamp(lead!.tick)+' 反超并获胜':
    side(winner)+'获胜，剩余机况 '+last.p[winner].life+'%'
  return {from,end,curve,headline,moments,closing,near:near/HZ,passes,quiet,deficit,flight,weapons:weapons.sides}
}

// The step chart emits coordinates only for actual changes. No smoothing
// invents a gradual loss, even when several events land in one second.
export function healthPath(report:Report,i:Slot){
  const y=(n:number)=>8+(100-n)*.84
  const x=(n:number)=>(540*(n-report.from)/(report.end-report.from)).toFixed(2)
  let life=report.curve[0].life[i],path='M0 '+y(life)
  for(const p of report.curve){
    if(p.life[i]===life)continue
    life=p.life[i];path+='H'+x(p.tick)+'V'+y(life).toFixed(2)
  }
  return path+'H540'
}

export function drawDebrief(root:HTMLElement,r:Report|undefined,seek:(frame:number,seat?:Slot)=>void){
  root.replaceChildren()
  root.hidden=!r
  if(!r)return
  const title=document.createElement('h3')
  title.textContent=r.headline
  const marks=document.createElement('div')
  marks.className='flightMarks'
  const graph=document.createElement('div')
  graph.className='conditionGraph'
  const key=document.createElement('div')
  key.className='conditionKey'
  const history=document.createElement('div'),weapons=document.createElement('div')
  history.id='reportCurve'
  weapons.id='reportWeapons'
  weapons.hidden=true
  key.innerHTML='<button aria-controls="reportCurve" aria-pressed="true">机况走势</button>'+
    '<button aria-controls="reportWeapons" aria-pressed="false">武器明细</button><span>蓝方</span><span>红方</span>'
  const [curveButton,weaponButton]=key.querySelectorAll('button')
  function page(detail:boolean){
    if(detail===history.hidden)return
    if(detail&&!weapons.childElementCount)weapons.innerHTML=weaponTable(r!.weapons,r!.from>0)
    history.hidden=detail
    weapons.hidden=!detail
    curveButton.setAttribute('aria-pressed',String(!detail))
    weaponButton.setAttribute('aria-pressed',String(detail))
    for(const chip of key.querySelectorAll('span'))chip.hidden=detail
    root.scrollIntoView({block:'nearest'})
  }
  curveButton.onclick=()=>page(false)
  weaponButton.onclick=()=>page(true)
  const x=(t:number)=>100*(t-r.from)/(r.end-r.from)
  graph.innerHTML='<svg viewBox="0 0 540 100" preserveAspectRatio="none" aria-hidden="true">'+
    '<path class="grid" d="M0 8H540 M0 50H540 M0 92H540"/>'+
    '<path class="blueLine" d="'+healthPath(r,0)+'"/><path class="redLine" d="'+healthPath(r,1)+'"/></svg>'+
    '<span class="scaleTop">100</span><span class="scaleMid">50</span><span class="scaleLow">0</span>'
  const line=document.createElement('i'),tip=document.createElement('output')
  line.hidden=tip.hidden=true
  const seekAt=(ev:MouseEvent)=>{
    const rect=graph.getBoundingClientRect()
    const ratio=Math.min(1,Math.max(0,(ev.clientX-rect.left)/Math.max(1,rect.width)))
    return Math.min(r.end-1,r.from+Math.round(ratio*(r.end-r.from)))
  }
  let cursor=r.from
  graph.tabIndex=0
  graph.setAttribute('role','slider')
  graph.setAttribute('aria-label','回放定位，左右方向键逐秒选择，回车播放')
  graph.setAttribute('aria-valuemin',String(r.from))
  graph.setAttribute('aria-valuemax',String(r.end-1))
  graph.setAttribute('aria-valuenow',String(cursor))
  const inspect=(at:number)=>{
    cursor=at
    let point=r.curve[0]
    for(const p of r.curve)if(p.tick<=at)point=p
    line.hidden=tip.hidden=false
    line.style.left=x(at)+'%'
    tip.style.left=Math.min(76,Math.max(24,x(at)))+'%'
    tip.textContent=stamp(at)+'　'+point.life[0]+'% / '+point.life[1]+'%'
    graph.setAttribute('aria-valuenow',String(at))
    graph.setAttribute('aria-valuetext',stamp(at)+' 蓝方 '+point.life[0]+'% 红方 '+point.life[1]+'%')
  }
  graph.onpointermove=ev=>inspect(seekAt(ev))
  graph.onfocus=()=>inspect(cursor)
  graph.onpointerleave=graph.onblur=()=>{line.hidden=tip.hidden=true}
  graph.onkeydown=ev=>{
    if(ev.altKey||ev.ctrlKey||ev.metaKey)return
    if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();if(!ev.repeat)seek(cursor);return}
    const step=ev.shiftKey?1:HZ
    const next=ev.key==='Home'?r.from:ev.key==='End'?r.end-1:
      ev.key==='ArrowLeft'?cursor-step:ev.key==='ArrowRight'?cursor+step:undefined
    if(next===undefined)return
    ev.preventDefault()
    inspect(Math.max(r.from,Math.min(r.end-1,next)))
  }
  graph.onclick=ev=>seek(seekAt(ev))
  graph.title='点击曲线，从该时刻回看'
  for(const m of r.moments){
    const marker=document.createElement('em')
    marker.style.left=x(m.tick)+'%'
    graph.append(marker)
    const button=document.createElement('button')
    button.className='flightMoment'
    button.innerHTML='<time>'+stamp(m.tick)+'</time><b></b><span></span><i aria-hidden="true">▶</i>'
    button.querySelector('b')!.textContent=m.title
    button.querySelector('span')!.textContent=m.note
    const at=m.rewind??momentStart(r,m.tick)
    button.title='从 '+stamp(at)+' 开始回看'
    button.onclick=()=>seek(at,m.seat)
    marks.append(button)
  }
  graph.append(line,tip)
  const range=document.createElement('div')
  range.className='graphRange'
  range.innerHTML='<span>'+stamp(r.from)+'</span><span>点选时刻回看</span><span>'+stamp(r.end)+'</span>'
  const summary=document.createElement('div')
  summary.className='flightFacts'
  summary.textContent='相距 800 米内 '+r.near.toFixed(1)+' 秒　·　'+(r.quiet>=30?'末段 '+r.quiet+' 秒机况未变':'近距交汇 '+r.passes+' 次')
  root.append(title,summary)
  if(r.closing){
    const c=r.closing
    const rewind=document.createElement('button')
    rewind.className='closingReview'
    rewind.textContent=stamp(c.tick)+'　末枚结算后对手机况 '+c.opponent+'%'+(c.opponent?'　其后命中 '+c.hits+' 发':'')+'　回看 ›'
    rewind.title='回看最后一次挂载结算。之后共开火 '+c.shots+' 发，含双岚。'
    if(c.illumination!==undefined){
      rewind.textContent=stamp(c.tick)+'　末枚结算后对手机况 '+c.opponent+'%　星弦照中 '+seconds(c.beamHits??0)+'　回看 ›'
      rewind.title='末枚结算后星弦照射 '+seconds(c.illumination)+(c.shots?'，双岚命中 '+c.hits+'/'+c.shots+' 发':'')
    }
    rewind.onclick=()=>seek(momentStart(r,c.tick),c.seat)
    root.append(rewind)
  }
  history.append(graph,range,marks)
  root.append(key,history,weapons)
}

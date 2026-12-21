import {decodeSortie,reviewSortie,type Build} from './sortie.ts'
import {HZ,skyDist,type Slot} from './core.ts'
import {arenas,guns} from './catalog.ts'
import {fleet} from './fleet.ts'
import {View} from './view.ts'
import {Sound} from './sound.ts'
import {mixDefaults,type Group} from './mixer.ts'

declare const REFEREE_BUILD:Build
const pref=(key:string,fallback:string)=>{
  try{return localStorage.getItem('aa1.'+key)??fallback}catch{return fallback}
}
const clock=(t:number)=>[Math.floor(t/(60*HZ)),Math.floor(t/HZ)%60].map(x=>String(x).padStart(2,'0')).join(':')+
  '.'+String(Math.floor(t%HZ*100/HZ)).padStart(2,'0')
const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const tickAt=(v:number,end:number)=>Math.max(0,Math.min(end,Math.round(v)))
async function read(node:HTMLElement){
  const data=Uint8Array.from(atob(node.textContent!.trim()),v=>v.charCodeAt(0))
  const unpack=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  const tape=await decodeSortie(await new Response(unpack).text(),REFEREE_BUILD)
  return {tape,no:Number(node.dataset.number)}
}

export async function openPair(){
  const {side,lane,alt}=byId('pairedFilms').dataset
  const target:Slot=side==='1'?1:0,enemy:Slot=target?0:1
  const pending=Promise.all([read(byId('pairedFilm0')),read(byId('pairedFilm1'))])
  const ui=document.createElement('main')
  ui.id='aaCompare'
  document.body.replaceChildren(ui)
  const panel=(i:number)=>`<article><div class="tag"><b>${i?'终版':'首版'}</b><strong id="label${i}"></strong><span id="number${i}"></span></div>
    <section><canvas id="scene${i}"></canvas><div class="hold" hidden id="hold${i}"></div>
      <div class="meter"><strong id="life${i}"></strong><span id="motion${i}"></span></div></section></article>`
  ui.innerHTML=`<header><div><h1>同局对照</h1><span id="course">正在校验两份录像…</span></div>
    <div><a hidden id="alternate"></a><a id="back">返回观众席 ↗</a></div></header>
    <div class="scenes">${panel(0)}${panel(1)}</div>
    <footer><div class="track"><b id="when">00:00.00</b><input id="playhead" aria-label="同步时间轴" type="range" min="0" step="1" value="0"><span id="total"></span></div>
    <div class="actions"><div><button id="playPair" disabled>载入中</button>
    <button id="prevPair" title="上一帧（左方向键）">−1 帧</button><button id="nextPair" title="下一帧（右方向键）">+1 帧</button>
    <select id="pace" aria-label="播放速度"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
    <button id="hitPair">首次命中前</button><button id="endPair">首次终局前</button></div>
    <div><select id="lens" aria-label="同步镜头"><option value="9">同框</option><option value="0">追尾</option><option value="2">俯视</option><option value="7">伴飞</option><option value="6">座舱</option></select>
    <button id="subject"></button><select id="channel" aria-label="声音来源"><option value="1">声音 · 终版</option><option value="0">声音 · 首版</option><option value="-1">静音</option></select>
    <button id="plain" title="H 切换界面">净画面</button><button id="big">全屏</button></div></div></footer>`
  const recordings=await pending
  const [a,b]=recordings.map(x=>x.tape.fixture)
  const id=a.players[target].callsign[0],other=a.players[enemy].callsign
  if(a.map!==b.map||a.draw!==b.draw||a.players[target].callsign!==id+'1'||b.players[target].callsign!==id+'2'||
    !/^[A-P][12]$/.test(other)||other!==b.players[enemy].callsign||
    JSON.stringify(a.players[enemy].kit)!==JSON.stringify(b.players[enemy].kit))throw Error('两份录像不满足同组条件')
  const search=new URLSearchParams(location.search)
  const silent=search.get('silent')==='1',suffix=silent?'?silent=1':''
  document.title=id+' 席 · 同局对照 · 苍穹竞技场'
  const standalone=location.protocol==='file:'
  byId('back').hidden=standalone
  byId<HTMLAnchorElement>('back').href='/?round=compare&no='+recordings[0].no+(silent?'&silent=1':'')
  if(!standalone&&Number(alt)){
    const link=byId<HTMLAnchorElement>('alternate')
    link.hidden=false;link.href='/compare/pair/'+alt+'/'+id+suffix
    link.textContent='改对 '+other[0]+(other[1]==='1'?' 终版':' 首版')
    link.onclick=()=>{
      const url=new URL(link.href)
      url.searchParams.set('frame',String(Math.round(head)))
      url.searchParams.set('view',lens.value)
      url.searchParams.set('speed',pace.value)
      url.searchParams.set('sound',channel.value)
      link.href=url.href
    }
  }
  let dirty=true,playing=false,head=0,focus:Slot=target,prev=0,lastAudio=-1
  const quality=Number(pref('quality','1'))===0?0:1
  const audio=new Sound()
  for(const key of Object.keys(mixDefaults) as Group[])audio.setMix(key,Number(pref(key+'Level',String(mixDefaults[key]))))
  const channel=byId<HTMLSelectElement>('channel'),lens=byId<HTMLSelectElement>('lens'),pace=byId<HTMLSelectElement>('pace')
  if(silent||pref('audio','1')==='0')channel.value='-1'
  channel.disabled=silent
  const data=recordings.map(({tape,no},i)=>{
    const frames=reviewSortie(tape,REFEREE_BUILD).frames
    const first=frames.findIndex(s=>[s.strikes?.[0],s.strikes?.[1]].some(h=>h&&h.tick===s.tick&&h.loss>0))
    const canvas=byId<HTMLCanvasElement>('scene'+i)
    const view=new View(canvas,()=>{dirty=true})
    view.quality=quality
    view.heatHaze=quality>0&&pref('heatHaze','1')==='1'
    const kit=tape.fixture.players[target].kit
    byId('label'+i).textContent=id+' 席　'+fleet[kit.jet].name+' · '+guns[kit.gun].name
    byId('number'+i).textContent='#'+no
    return {frames,first,canvas,view,end:frames.length-1,life:byId('life'+i),motion:byId('motion'+i),hold:byId('hold'+i)}
  })
  await Promise.all(data.map(d=>d.view.skyReady))
  const end=Math.max(...data.map(d=>d.end)),cut=Math.min(...data.map(d=>d.end))
  const first=Math.min(...data.map(x=>x.first).filter(t=>t>0))
  const slider=byId<HTMLInputElement>('playhead'),play=byId<HTMLButtonElement>('playPair')
  slider.max=String(end)
  const requested=Number(search.get('frame'))
  if(Number.isFinite(requested))head=tickAt(requested,end)
  for(const [selector,k] of [[lens,'view'],[pace,'speed'],[channel,'sound']] as const){
    if(selector.disabled)continue
    const v=search.get(k)
    if(v!==null&&Array.from(selector.options).some(o=>o.value===v))selector.value=v
  }
  byId('total').textContent=clock(end)
  byId('course').textContent=arenas[a.map].name+'　/　航线 '+lane+'　/　固定 '+other[0]+' 席'+(other[1]==='1'?'首版':'终版')+'　·　'+id+' 席同为'+(target?'红':'蓝')+'方'
  function resize(){
    for(const d of data)d.view.rescale(1,Math.max(1,d.canvas.clientWidth),Math.max(1,d.canvas.clientHeight))
    dirty=true
  }
  new ResizeObserver(resize).observe(data[0].canvas)
  const hush=()=>{audio.mute();lastAudio=-1}
  function pause(){
    playing=false;hush();dirty=true
    play.textContent=head>=end?'重播':'播放'
    play.setAttribute('aria-pressed','false')
  }
  function seek(n:number){head=tickAt(n,end);pause()}
  function toggle(){
    if(playing)return pause()
    if(head>=end)head=0
    playing=true;prev=performance.now()
    if(+channel.value>=0)audio.kick()
    play.textContent='暂停';play.setAttribute('aria-pressed','true')
  }
  play.disabled=false;play.onclick=toggle
  slider.oninput=()=>seek(slider.valueAsNumber)
  byId('prevPair').onclick=()=>seek(Math.round(head)-1)
  byId('nextPair').onclick=()=>seek(Math.round(head)+1)
  byId<HTMLButtonElement>('hitPair').disabled=!Number.isFinite(first)
  byId('hitPair').onclick=()=>seek(first-2*HZ)
  byId('endPair').onclick=()=>seek(cut-4*HZ)
  lens.onchange=()=>{dirty=true}
  channel.onchange=()=>{hush();if(playing&&+channel.value>=0)audio.kick()}
  const subject=byId('subject')
  subject.onclick=()=>{focus=focus?0:1;dirty=true;hush();if(playing&&+channel.value>=0)audio.kick()}
  const clean=()=>{ui.classList.toggle('plain');resize()}
  byId('plain').onclick=clean
  byId('big').onclick=()=>{if(document.fullscreenElement)void document.exitFullscreen();else void ui.requestFullscreen()}
  document.onfullscreenchange=()=>{byId('big').textContent=document.fullscreenElement?'退出全屏':'全屏'}
  document.onvisibilitychange=()=>{if(document.hidden)pause()}
  document.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLSelectElement&&e.code!=='KeyH'&&e.code!=='Escape')return
    if(e.code==='KeyH'||e.code==='Escape'&&ui.classList.contains('plain'))clean()
    else if(e.code==='Space')toggle()
    else if(e.code==='ArrowLeft'||e.code==='ArrowRight')seek(Math.round(head)+(e.code==='ArrowLeft'?-1:1)*(e.shiftKey?HZ:1))
    else return
    e.preventDefault()
  }
  function draw(){
    const frame=tickAt(head,end)
    slider.value=String(frame)
    byId('when').textContent=clock(frame)
    subject.textContent='跟拍 '+a.players[focus].callsign[0]+' 席'
    for(const [i,d] of data.entries()){
      const tick=Math.min(d.end,frame),s=d.frames[tick],jet=s.p[focus]
      d.canvas.dataset.frame=String(tick)
      d.view.draw(s,d.frames,focus,+lens.value,0,true,[0,0],.53,null,playing,tick,1,false,false,playing&&tick<d.end)
      d.life.textContent=id+' 席 '+s.p[target].life+'%　/　'+other[0]+' 席 '+s.p[enemy].life+'%'
      d.motion.textContent=Math.round(jet.speed*3.6)+' km/h　'+Math.round(jet.y)+' m　间距 '+Math.round(skyDist(...s.p))+' m'
      d.hold.hidden=tick!==d.end
      if(!d.hold.hidden)d.hold.textContent='定格 '+clock(tick)+' · '+(s.winner===2?'平局':s.winner===null?'结束':a.players[s.winner].callsign[0]+' 胜')
    }
    const active=data[+channel.value]
    if(playing&&active&&frame<=active.end&&frame!==lastAudio){
      audio.step(active.frames[frame],focus,+lens.value===6,undefined,active.frames);lastAudio=frame
    }else if(active&&frame>active.end&&lastAudio!==-1)hush()
  }
  function loop(now:number){
    if(playing){
      head=Math.min(end,head+Math.min(250,Math.max(0,now-prev))*HZ*Number(pace.value)/1000)
      if(head>=end)pause()
    }
    prev=now
    if(dirty||playing){dirty=false;draw()}
    requestAnimationFrame(loop)
  }
  for(const d of data)d.canvas.onclick=()=>ui.classList.contains('plain')?clean():toggle()
  resize();pause();requestAnimationFrame(loop)
}

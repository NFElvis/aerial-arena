import {showAirspace} from './arenaPicker.ts'
import {type Arena} from './catalog.ts'
import {arenas} from './venues.ts'
import {failureText,type Entry} from './contest.ts'
import {HZ,LIMIT,inWindow,rulesId,sides,type Pair} from './contestRules.ts'
import {download,readText} from './browserFiles.ts'
import {seats,schedule,playLeg,standings,type Played} from './contestSeries.ts'
import {umpire} from './runtime.ts'
import {decodeSortie,encodeSortie,maxSortieBytes,reviewSortie,type Build,type Sortie} from './sortie.ts'

declare const REFEREE_BUILD:Build
declare const COURT_EXAMPLE:string
const el=<T extends HTMLElement=HTMLElement>(name:string)=>document.getElementById(name) as T
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{
  const n=document.createElement(tag)
  if(text!==undefined)n.textContent=text
  return n
}
export const courtBuild=()=>REFEREE_BUILD
const errText=(e:unknown)=>e instanceof Error?e.message:'读取失败'

export function contestPanel(open:(r:Sortie,options?:URLSearchParams)=>void){
  el('courtRevision').textContent=rulesId.slice(rulesId.lastIndexOf('-')+1).toUpperCase()
  // A one-use organiser ticket may embed a verified, anonymous replay.
  // Only the existing decode/replay path reads it. It contains no programs.
  const screening=document.getElementById('inviteFilm')?.textContent
  const note=el('courtNote')
  const info=el('courtInfo'),board=el('courtResults'),rules=el<HTMLButtonElement>('courtRules')
  const back=el<HTMLButtonElement>('courtBack'),stop=el<HTMLButtonElement>('courtStop')
  const demo=el<HTMLButtonElement>('courtExample')
  if(screening){demo.textContent='重看本局';demo.title='本机赛务台 · 已核准回放'}
  const load=el<HTMLButtonElement>('courtOpen'),file=el<HTMLInputElement>('courtFile')
  let running:AbortController|undefined,revision=0,viewing=false,resultTitle=''
  const notify=(s:string,error=false)=>{note.textContent=s;note.title='';note.classList.toggle('courtError',error)}
  function toggleInfo(show:boolean){
    info.hidden=!show;board.hidden=show;demo.hidden=!show
    rules.hidden=!resultTitle
    rules.textContent=show?'查看赛果':'查看规则'
    el('courtTitle').textContent=show?'本场规则':resultTitle
  }
  rules.onclick=()=>toggleInfo(!!info.hidden)
  function lock(busy:boolean){
    back.hidden=!!running;stop.hidden=!running
    load.disabled=demo.disabled=busy
    el<HTMLButtonElement>('courtAgain').disabled=busy
    for(const b of board.querySelectorAll('button'))b.disabled=busy
  }
  function showRound(r:Sortie,index:number,aborts:number){
    const {score,failures,usage}=r.decision,p=r.fixture.players
    const row=node('div'),buttons=node('div'),body=node('div')
    row.className='courtResult'
    const scoreline=node('b')
    const prefix=index?'第 '+index+' 局':'记录'
    const left=node('span',p[0].callsign+'  '+score.life[0]+'%')
    const right=node('span',score.life[1]+'%  '+p[1].callsign)
    left.className='courtBlue';right.className='courtRed'
    scoreline.append(left,document.createTextNode('　/　'),right)
    const verdict=score.verdict==='doubleFault'?'双方判负':score.winner===2?'平局':(score.winner?'红':'蓝')+'方胜'
    const time=(score.tick/HZ).toFixed(1)+' 秒'+(score.end>LIMIT?' · 加时':'')
    body.append(node('small',prefix+'　'+time+'　·　'+verdict),scoreline,node('span',score.reason))
    if(score.end>LIMIT){
      const atLimit=r.checkpoints.find(s=>s.tick===LIMIT)!.p
      body.append(node('span','常规结束 '+atLimit[0].life+'% / '+atLimit[1].life+'% · 最后 30 秒有命中'))
    }
    for(const f of failures)body.append(node('span',failureText(f)))
    if(aborts)body.append(node('small','裁判中止后按原开局重赛'))
    const details=node('details')
    details.append(node('summary','核对判罚'),node('small','蓝 / 红积分　'+score.points.join(' / ')+
      '　·　常规末段命中　'+score.last.map(t=>inWindow(t)?(t/HZ).toFixed(2)+' 秒':'无').join(' / ')))
    for(const j of sides){
      const u=usage[j]
      details.append(node('small',(j?'红':'蓝')+'　'+p[j].sha256.slice(0,10)+'　启动 '+u.load+' · 单步峰值 '+u.peak+' · 累计 '+u.total))
    }
    details.append(node('small',r.engine.version+' · '+r.engine.rules+' · '+r.engine.fingerprint.slice(0,10)))
    body.append(details)
    const watch=node('button','回放'),save=node('button','保存')
    watch.disabled=score.tick===0
    watch.onclick=()=>open(r)
    save.title='下载比赛记录，不含程序源码'
    save.onclick=async()=>{
      try{download(r.fixture.map+'-'+r.fixture.draw.slice(0,10)+'-'+(index||'record')+'.sortie.json',await encodeSortie(r))}
      catch(e){notify(errText(e),true)}
    }
    if(score.tick>0)buttons.append(watch)
    buttons.append(save)
    row.append(body,buttons);board.append(row)
  }
  function results(rounds:Played[],players:Pair<Entry>){
    const t=standings(rounds.map(r=>({...r,decision:r.record?.decision})))
    const head=node('div')
    head.className='courtScore'
    if(t.scored===2){
      for(const i of sides)head.append(node('span',(i?'先红':'先蓝')+'　'+players[i].card.callsign),
        node('b',String(t.players[i].points)))
    }else head.append(node('span',t.pending?'尚有待重赛场次，本组暂不计分':'等待换座完成'))
    board.replaceChildren(head)
    for(const [i,row] of rounds.entries()){
      if(row.record)showRound(row.record,i+1,row.aborts.length)
      else board.append(node('p','第 '+(i+1)+' 局 · 裁判故障，待重赛。'+row.aborts.at(-1)))
    }
    resultTitle=arenas[rounds[0].map].name+' · 试赛结果'
    toggleInfo(false)
    return t
  }
  let retry:{legs:Played[],players:Pair<Entry>}|undefined
  function retryControl(){
    const button=el<HTMLButtonElement>('courtAgain')
    button.hidden=!retry||!!running;button.disabled=!!running
    button.onclick=()=>{if(retry)void start(retry.legs[0].map,retry.players,retry)}
  }
  async function start(map:Arena,players:Pair<Entry>,pending?:NonNullable<typeof retry>){
    if(running)return
    showAirspace(map)
    const rounds:Played[]=pending?.legs.slice()??[]
    const controller=running=new AbortController()
    lock(true);retryControl()
    const judge={...courtBuild(),runtime:navigator.userAgent.slice(0,250)||'Web',pilotTools:'aa06'}
    const signal=controller.signal
    try{
      const legs=pending?.legs??await schedule([map],1)
      signal.throwIfAborted()
      if(!pending){retry=undefined;resultTitle='';board.replaceChildren();toggleInfo(true)}
      for(const [i,leg] of legs.entries()){
        if(rounds[i]?.record)continue
        const update=(tick:number)=>notify('第 '+(i+1)+' / 2 局　'+(tick/HZ).toFixed(0)+' 秒　·　后台演算中')
        const order=seats(players,leg.swap)
        update(0)
        const played=await playLeg(leg,()=>umpire(order,leg,judge,signal,update),signal)
        signal.throwIfAborted()
        rounds[i]=played
        results(rounds,players)
        lock(true)
      }
      const t=results(rounds,players)
      retry=t.pending?{legs:rounds,players}:undefined
      notify(t.pending?'原开局保留，可补赛。':'换座完成 · 记录仅保留到下次试赛，请及时保存。')
    }catch(e){if(!signal.aborted)notify(errText(e),true)}
    finally{if(running===controller){running=undefined;lock(false);retryControl()}}
  }
  function stopGame(){
    if(!running)return
    running.abort()
    running=undefined
    if(!retry&&resultTitle){resultTitle='';board.replaceChildren();toggleInfo(true)}
    notify('试赛已取消，不计入积分。')
    lock(false);retryControl()
  }
  stop.onclick=stopGame
  load.onclick=()=>file.click()
  async function inspect(text:()=>Promise<string>,options?:URLSearchParams){
    if(running)return
    const stamp=revision
    lock(true);notify('校验模拟版本和记录…')
    try{
      const r=await decodeSortie(await text(),courtBuild())
      if(stamp!==revision)return
      const {corrections}=reviewSortie(r,courtBuild(),false)
      // A visit to the teaching clip must not discard a pending rematch
      // or an unsaved pair which the player has just reviewed.
      if(!options||!resultTitle){
        retry=undefined;retryControl()
        board.replaceChildren()
        showRound(r,0,0)
        resultTitle=arenas[r.fixture.map].name+(options?screening?' · 邀请赛':' · 加时判例':' · 导入记录')
      }
      toggleInfo(false)
      notify('回放校验通过 · 不运行参赛程序')
      // Keep diagnostic details off the main results screen.
      note.title=corrections?'跨环境微小数值差异已核对，共校准 '+corrections+' 个检查点':''
      if(options)open(r,options)
    }catch(e){if(stamp===revision)notify(errText(e),true)}
    finally{if(stamp===revision)lock(false)}
  }
  function example(link=new URLSearchParams()){
    const q=new URLSearchParams(link)
    if(screening)q.set('invite','1')
    if(!q.has('view'))q.set('view','pair')
    if(!q.has('at')&&!q.has('frame'))q.set('at',screening?'0':'122')
    return inspect(async()=>{
      if(typeof DecompressionStream==='undefined')throw Error('浏览器无法解压内置判例，仍可打开本机比赛记录。')
      const bytes=Uint8Array.from(atob(screening||COURT_EXAMPLE),c=>c.charCodeAt(0))
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
    },q)
  }
  file.onchange=()=>{
    const f=file.files?.[0];file.value=''
    if(f)void inspect(()=>readText(f,maxSortieBytes))
  }
  demo.onclick=()=>void example()
  toggleInfo(true);retryControl()
  return {
    start,
    enter(map:Arena,clip?:URLSearchParams){
      revision++;viewing=true
      showAirspace(map)
      lock(false)
      if(clip)void example(clip)
    },
    leave(){if(viewing){viewing=false;revision++;stopGame()}},
    error(e:unknown){notify(errText(e),true)}
  }
}

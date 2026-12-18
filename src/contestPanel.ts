import {squad} from './aceReplay.ts'
import {crew,isOpponent,opponents} from './challengers.ts'
import {diagramSvg} from './airframeDiagram.ts'
import {showAirspace} from './arenaPicker.ts'
import {arenaIds,arenas,guns,missiles,type Arena,type Setup} from './catalog.ts'
import {jetName} from './fleet.ts'
import {describePack,isSpecial,parsePack,activeCount} from './payload.ts'
import {type Slot} from './core.ts'
import {register,failureText,type Entry} from './contest.ts'
import {HZ,LIMIT,sides,edition,rulesId,type Pair} from './contestRules.ts'
import {seats,schedule,playLeg,standings,type Played} from './contestSeries.ts'
import {umpire} from './runtime.ts'
import {decodeSortie,encodeSortie,maxSortieBytes,reviewSortie,type Build,type Sortie} from './sortie.ts'
import {format,parse} from './pilotFile.ts'

declare const REFEREE_BUILD:Build
declare const COURT_EXAMPLE:string
const el=<T extends HTMLElement=HTMLElement>(name:string)=>document.getElementById(name) as T
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{
  const n=document.createElement(tag)
  if(text!==undefined)n.textContent=text
  return n
}
const readText=async(file:File,limit:number)=>{
  if(file.size>limit)throw Error('文件太大，限 '+(limit/1024)+' KiB')
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer())
}
function download(filename:string,text:string){
  const url=URL.createObjectURL(new Blob([text],{type:filename.endsWith('.json')?'application/json':'text/plain;charset=utf-8'}))
  const a=node('a')
  a.href=url;a.download=filename
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export const courtBuild=()=>REFEREE_BUILD
const errText=(e:unknown)=>e instanceof Error?e.message:'读取失败'
const names=['A','B']

// A plain editor draft gets the current hangar kit at registration. A
// submitted file is always used verbatim, including its equipment and hash.
export async function localEntry(i:Slot,source:string,config:Setup){
  const file=await parse(source)
  if(file.errors.length)throw Error(file.errors[0])
  if(file.meta)return source
  const {jet,gun,pack,missile}=i?config.red:config.blue
  if(!parsePack(pack)||gun==='burst'||gun==='pod')throw Error('请先在机库选择八格整备')
  const first=isSpecial(missile)&&activeCount(pack!,missile)?missile:undefined
  return format({callsign:'程序 '+names[i],id:'local.'+names[i],author:'本机',jet,gun,pack:pack!,first,
    engine:edition,rules:rulesId},source)
}

export function contestPanel(config:()=>Setup,sources:Pair<string>,open:(r:Sortie,options?:URLSearchParams)=>void){
  el('courtRevision').textContent=rulesId.slice(rulesId.lastIndexOf('-')+1).toUpperCase()
  const map=el<HTMLSelectElement>('courtMap')
  const note=el('courtNote')
  const info=el('courtInfo'),board=el('courtResults'),rules=el<HTMLButtonElement>('courtRules')
  const go=el<HTMLButtonElement>('courtRun'),stop=el<HTMLButtonElement>('courtStop')
  const demo=el<HTMLButtonElement>('courtExample')
  const load=el<HTMLButtonElement>('courtOpen'),file=el<HTMLInputElement>('courtFile')
  const entries:Pair<Entry|undefined>=[undefined,undefined]
  let running:AbortController|undefined,revision=0,viewing=false,initial=true,resultTitle=''
  const notify=(s:string,error=false)=>{note.textContent=s;note.title='';note.classList.toggle('courtError',error)}
  for(const id of arenaIds)map.add(new Option(arenas[id].name,id))
  map.onchange=()=>showAirspace(map.value as Arena)
  function toggleInfo(show:boolean){
    info.hidden=!show;board.hidden=show;demo.hidden=!show
    rules.hidden=!resultTitle
    rules.textContent=show?'查看赛果':'查看规则'
    el('courtTitle').textContent=show?'本场规则':resultTitle
  }
  rules.onclick=()=>toggleInfo(!!info.hidden)
  function lock(busy:boolean){
    go.hidden=!!running;stop.hidden=!running
    go.disabled=busy||!entries[0]||!entries[1]
    map.disabled=load.disabled=demo.disabled=busy
    for(const n of el('courtEntries').querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select'))n.disabled=busy
    el<HTMLButtonElement>('courtAgain').disabled=busy
    for(const b of board.querySelectorAll('button'))b.disabled=busy
  }
  const configs=sides.map(i=>{
    const side=names[i],box=node('section'),top=node('div'),line=node('div')
    box.className='courtPilot';top.className='courtPick';line.className='courtDetails'
    const label=node('label','选手 '+side),pick=node('select')
    pick.id='courtSlot'+side;label.htmlFor=pick.id
    for(const id of opponents)pick.add(new Option(crew[id].callsign+' · '+crew[id].signature,id))
    for(const j of sides)pick.add(new Option('自编程序 '+names[j],'local'+j))
    const upload=node('button','导入'),save=node('button','导出')
    upload.setAttribute('aria-label','导入选手 '+side+' 的飞行员文件')
    save.setAttribute('aria-label','导出选手 '+side+' 的飞行员文件')
    const input=node('input')
    input.id='courtImport'+side;input.type='file';input.accept='.js';input.hidden=true
    top.append(label,pick,upload,input)
    box.append(top,line);el('courtEntries').append(box)
    let imported:string|undefined
    function render(entry:Entry,text:string){
      entries[i]=entry
      const {kit,callsign,author,sha256}=entry.card
      const icon=node('div'),data=node('div')
      icon.className='courtSilhouette';icon.innerHTML=diagramSvg(kit.jet)
      const first=kit.pack?.match(/[MSLNDR]/)?' · 首选'+missiles[kit.missile].name:''
      const a=node('b',jetName(kit.jet)+' · '+guns[kit.gun].name)
      const b=node('span',describePack(kit.pack!)+first)
      const c=node('small',author+'  /  '+sha256.slice(0,10))
      c.title=callsign+' · '+sha256
      data.append(a,b,c)
      line.replaceChildren(icon,data,save)
      save.onclick=()=>download('pilot-'+sha256.slice(0,10)+'.pilot.js',text)
    }
    async function select(){
      const value=pick.value
      const raw=isOpponent(value)?squad[value]:value==='file'?imported!:
        await localEntry(value==='local0'?0:1,sources[value==='local0'?0:1],config())
      render(await register(raw),raw)
    }
    async function choose(f?:File){
      const stamp=revision,prev=pick.value
      lock(true)
      try{
        if(!f)await select()
        else{
          const raw=await readText(f,131072),entry=await register(raw)
          if(stamp!==revision)return
          imported=raw
          pick.querySelector('option[value="file"]')?.remove()
          pick.add(new Option('文件 · '+entry.card.callsign,'file'))
          pick.value='file'
          render(entry,raw)
        }
        if(stamp===revision)notify(f?'已读取 '+side+'，核对后再开赛。':'')
      }catch(e){
        if(stamp!==revision)return
        if(!f){
          entries[i]=undefined
          line.replaceChildren(node('span','请重新选择选手'))
        }else pick.value=prev
        notify('选手 '+side+' · '+errText(e),true)
      }finally{if(stamp===revision)lock(false)}
    }
    pick.value=i?'post':'wick'
    pick.onchange=()=>void choose()
    upload.onclick=()=>input.click()
    input.onchange=()=>{const f=input.files?.[0];input.value='';if(f)void choose(f)}
    return {pick,select}
  })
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
      body.append(node('span','常规结束 '+atLimit[0].life+'% / '+atLimit[1].life+'% · 末段双方命中'))
    }
    for(const f of failures)body.append(node('span',failureText(f)))
    if(aborts)body.append(node('small','裁判中止后按原开局重赛'))
    const details=node('details')
    details.append(node('summary','核对判罚'),node('small','蓝 / 红积分　'+score.points.join(' / ')+
      '　·　常规末段命中　'+score.last.map(t=>t>LIMIT-30*HZ?(t/HZ).toFixed(2)+' 秒':'无').join(' / ')))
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
      for(const i of sides)head.append(node('span',names[i]+'　'+players[i].card.callsign),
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
    button.onclick=()=>{if(retry)void start(retry)}
  }
  async function start(pending?:NonNullable<typeof retry>){
    if(running||!entries[0]||!entries[1])return
    const players:Pair<Entry>=pending?.players??[entries[0],entries[1]]
    const rounds:Played[]=pending?.legs.slice()??[]
    const controller=running=new AbortController()
    lock(true);retryControl()
    const judge={...courtBuild(),runtime:navigator.userAgent.slice(0,250)||'Web'}
    const signal=controller.signal
    try{
      const legs=pending?.legs??await schedule([map.value as Arena],1)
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
  go.onclick=()=>void start()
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
        resultTitle=arenas[r.fixture.map].name+(options?' · 加时判例':' · 导入记录')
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
    if(!q.has('view'))q.set('view','pair')
    if(!q.has('at')&&!q.has('frame'))q.set('at','122')
    return inspect(async()=>{
      if(typeof DecompressionStream==='undefined')throw Error('浏览器无法解压内置判例，仍可打开本机比赛记录。')
      const bytes=Uint8Array.from(atob(COURT_EXAMPLE),c=>c.charCodeAt(0))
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
    async enter(clip?:URLSearchParams){
      const stamp=++revision
      viewing=true
      if(initial){
        initial=false
        // The exhibition has its own recorded pilots and map. Keep the
        // current contestants and their equipment independent of that film.
        map.value=config().map
      }
      showAirspace(map.value as Arena)
      lock(true)
      try{
        await Promise.all(configs.map(async (c,i)=>{
          if(!c.pick.value.startsWith('local')&&entries[i])return
          entries[i]=undefined
          await c.select()
        }))
        if(clip&&stamp===revision)await example(clip)
      }catch(e){if(stamp===revision)notify(errText(e),true)}
      finally{if(stamp===revision)lock(false)}
    },
    leave(){if(viewing){viewing=false;revision++;stopGame()}},
    error(e:unknown){notify(errText(e),true)}
  }
}

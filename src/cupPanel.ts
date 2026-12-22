import {programme,exhibitionFilm,exhibitionProgramme,currentEpisode,type Exhibition,type Playlist} from './cupCast.ts'
import {squad} from './aceReplay.ts'
import {showAirspace} from './arenaPicker.ts'
import {download,readText} from './browserFiles.ts'
import {arenaIds,kitName,type Kit} from './catalog.ts'
import {arenas} from './venues.ts'
import {opponents,roster,isCompetitive} from './challengers.ts'
import {selection as selectedPaint} from './localPaint.ts'
import {paintName} from './paint.ts'
import {register,type Entry} from './contest.ts'
import {courtBuild} from './contestPanel.ts'
import {HZ,sides,type Pair} from './contestRules.ts'
import {CupArchive,filmText,unpackFilm,type Highlight} from './cupArchive.ts'
import {highlightAt,type Moment} from './cupMoments.ts'
import {flightQueue,cupWorkers} from './cupRunner.ts'
import {btn,el,node,insignia,bracket,collection,detail,fixtures,formatName,picks,matchName,rankings,type Reel} from './cupViews.ts'
import {jetName} from './fleet.ts'
import {cupUmpires} from './runtime.ts'
import type {Sortie} from './sortie.ts'
import {champions,complete,createCup,fieldError,fieldLimit,progress,report,resolution,roundName,table,tapeId,ties,titleReason,upcoming,type Cup,type Flight,type Format,type Tie} from './tournament.ts'
import {pilotText,programPilot,type ProgramPilot} from './watchRoster.ts'

type Hub={
  paint:(p:Entry['card'])=>void
  files:()=>ProgramPilot[],remember:(p:ProgramPilot)=>void,
  kit:()=>Kit,sources:Pair<string>,play:(r:Sortie,reel:Reel,mark?:Moment)=>void,back:()=>void
}
const error=(e:unknown)=>e instanceof Error?e.message:'读取失败'
const pressed=(id:string,yes:boolean)=>el(id).setAttribute('aria-pressed',String(yes))
const visible=(id:string,yes:boolean)=>el(id).hidden=!yes
const message=(text:string,warn=false)=>{
  el('cupMessage').textContent=text
  el('cupMessage').title=text
  el('cupMessage').classList.toggle('cupCaution',warn)
}
const explain={
  league:'每两人换边各飞一局。击毁、对手出局或对方判负得 3 分，到时胜 2 分，平 1 分，负 0 分。双方全程无损或同时违规各 0 分。积分相同依次比少违规、多胜场、净机况，仍相同则并列。',
  knockout:'随机抽签，首轮可轮空。双局同分再换边加赛两局。仍同分比少违规、净机况，最后按赛前抽签决定。连续双判负时双方出局。'
}
export function cupPanel(hub:Hub){
  const archive=new CupArchive()
  const venue=el('cupVenue') as HTMLSelectElement,files=el('cupFiles') as HTMLInputElement
  venue.add(new Option('逐轮更换地图','rotation'))
  for(const map of arenaIds)venue.add(new Option(arenas[map].name,map))
  const pool=new Map<string,Entry>(),selected=new Set<string>(['gull','needle','shear','wick'])
  const registered=new Map<string,Entry>()
  let mode:Format='league',draft=true,stars=false,fixtureView=false,filter:number|undefined
  let round=0,index=0,pinned=false,active=false,busy=false,replace=false,session=0
  let running:AbortController|undefined
  const memoryNote=()=>archive.persistent?'':'本机存储不可用，赛事与收藏仅保留到刷新。'
  const refreshStars=()=>{el('cupStarCount').textContent=String(archive.stars.size)}
  const chosen=()=>Array.from(selected,k=>pool.get(k)!).filter(Boolean)
  const selection=()=>venue.value as Cup['venue']
  function missing(c:Cup){
    const ids=new Set(ties(c).filter(t=>!complete(t)).flatMap(t=>t.seats))
    // Later knockout rounds may also need this round's bye or winner.
    if(c.format==='knockout'&&upcoming(c))for(const t of c.rounds.at(-1)!){
      if(complete(t))ids.add(resolution(t).winner)
    }
    return c.players.filter((p,i)=>ids.has(i)&&!registered.has(p.sha256))
  }
  async function loadPilot(p:ProgramPilot){
    const text=(kit:Kit)=>pilotText(p,kit,k=>squad[k])
    const entry=await register(text(hub.kit()))
    const previous=archive.current?.players.find(c=>c.identity===entry.card.identity)
    if(previous&&!p.file.meta&&previous.sha256!==entry.card.sha256){
      const restored=await register(text(previous.kit))
      if(restored.card.sha256===previous.sha256)registered.set(previous.sha256,restored)
    }
    return entry
  }
  function remember(id:string,entry:Entry){
    pool.set(id,entry);registered.set(entry.card.sha256,entry)
  }
  function choose(id:string){
    const conflict=fieldError(chosen().map(p=>p.card),pool.get(id)!.card)
    if(!conflict)selected.add(id)
    return conflict
  }
  function drawSetup(){
    const n=selected.size,league=mode==='league',groups=Math.max(0,league?n*(n-1)/2:n-1)
    pressed('cupLeague',league);pressed('cupKnockout',!league)
    el('cupCount').textContent=n+' / '+fieldLimit
    el('cupEstimate').textContent=n+' 人　'+groups+' 组　'+(!league&&groups?'基础 ':'')+2*groups+' 局'
    el('cupExplanation').textContent=explain[mode]
    const map=selection()
    showAirspace(map==='rotation'?'coast':map)
    el('cupMapHint').textContent=map==='rotation'?'从云岬群岛起，六图轮换。同轮同图，换边不换图。':arenas[map].tag+'　·　所有轮次使用同一张地图'
    el('cupFileHelp').textContent='可多选或拖入 .js / .pilot.js。无整备文件统一用我的 '+jetName(hub.kit().jet)+'。'
    for(const id of ['cupAces','cupCompetitive','cupLocals'])el(id).replaceChildren()
    for(const [id,{card}] of pool){
      const ace=Object.hasOwn(squad,id),pick=node('button')
      const text=node('span'),body=jetName(card.kit.jet)
      pick.dataset.id=id
      pick.setAttribute('aria-pressed',String(selected.has(id)))
      text.append(node('b',card.callsign),node('small',body))
      pick.append(insignia(card),text)
      pick.title=card.author+' · '+body+' · '+kitName(card.kit)+' · '+card.sha256.slice(0,10)
      pick.onclick=()=>{
        if(busy)return
        const warning=selected.delete(id)?'':choose(id)
        updateSetup(warning)
        el('cupSetup').querySelector<HTMLButtonElement>('[data-id="'+id+'"]')?.focus({preventScroll:true})
      }
      if(ace)el(isCompetitive(id)?'cupCompetitive':'cupAces').append(pick)
      else{
        const row=node('div'),finish=node('button'),name=paintName(selectedPaint(card.identity,card.kit.jet))
        row.className='cupLocalRow';finish.className='cupPaint'
        finish.setAttribute('aria-label','编辑'+card.callsign+'的涂装，当前为'+name)
        finish.textContent='涂装 · '+name+' ›'
        finish.onclick=()=>{if(!busy)hub.paint(card)}
        row.append(pick,finish);el('cupLocals').append(row)
      }
    }
  }
  function updateSetup(warning=''){
    replace=false
    const scroll=el('cupLocals').scrollTop
    drawSetup();el('cupLocals').scrollTop=scroll
    btn('cupStart').disabled=selected.size<2||busy
    el('cupStart').textContent='抽签排赛'
    message(warning||memoryNote()||(selected.size<2?'至少选择两位飞行员':'排赛后可逐组进行，也可以自动完赛。'),!!warning)
  }
  function locate(t:Tie){
    round=t.round;index=t.index
  }
  const selectedTie=(c:Cup)=>c.rounds[round]?.[index]??upcoming(c)??ties(c).at(-1)!
  function refreshDetail(c:Cup){
    const t=selectedTie(c)
    const open=async(g:Flight,what:'save'|'play'|'star',mark?:Moment)=>{
      const stamp=session
      try{
        const tape=tapeId(c,t,g),film=await archive.read(tape)
        if(stamp!==session)return
        const reel={tape,film,title:formatName(c)+' · '+matchName(c,t)}
        if(what==='save')await saveFilm(reel)
        else if(what==='play')await replay(reel,mark)
        else{
          const result=await pin(reel,highlightAt(g))
          if(stamp===session){refreshDetail(archive.current!);message(result)}
        }
      }catch(e){message(error(e),true)}
    }
    detail(c,t,archive.stars,{cast:!running?()=>void launch(t):undefined,save:g=>void open(g,'save'),play:(g,p)=>void open(g,'play',p),star:g=>void open(g,'star')})
    showAirspace(t.map)
  }
  function drawBoard(scroll=true){
    const c=archive.current!,next=upcoming(c),t=selectedTie(c),league=c.format==='league'
    const meter=el('cupProgress') as HTMLProgressElement
    const p=progress(c),winners=next?[]:champions(c)
    meter.max=p.total;meter.value=next?p.done:p.total
    el('cupHeadline').classList.toggle('cupComplete',!next)
    el('cupStatus').textContent=p.done+' / '+p.total+' 组　·　已飞 '+p.games+' 局'
    el('cupPhase').textContent=formatName(c)+'　/　'+(next?roundName(c,next.round):titleReason(c))
    const leader=table(c)[0]
    const headline=next?(running?'比赛进行中':p.games?'赛事已暂停':'抽签完成')+
      (league&&leader.played?'　·　最高 '+leader.points+' 分':''):winners.length?
      (winners.length>1?'并列冠军':'冠军')+'　'+winners.map(i=>c.players[i].callsign).join('、'):'双方违规 · 无冠军'
    el('cupLeader').textContent=el('cupLeader').title=headline
    el('cupRanks').textContent=league?'积分榜':'晋级图'
    el('cupLocate').textContent=next?'定位当前':'最后一组'
    pressed('cupRanks',!fixtureView);pressed('cupFixtures',fixtureView)
    const box=el('cupList'),old=[box.scrollLeft,box.scrollTop]
    const choose=(m:Tie)=>{
      if(m===t&&filter!==undefined)filter=undefined
      locate(m);pinned=true;drawBoard(false)
      if(window.matchMedia('(max-width:850px)').matches)el('cupDetail').scrollIntoView({block:'nearest'})
    }
    box.replaceChildren(fixtureView?fixtures(c,t,next,choose,filter):league?
      rankings(c,id=>{filter=id;fixtureView=true;drawBoard(false);box.scrollTop=0}):bracket(c,t,choose))
    if(scroll){
      const current=box.querySelector<HTMLElement>('[aria-pressed=true]')
      if(current){
        const bounds=box.getBoundingClientRect(),rect=current.getBoundingClientRect()
        if(rect.bottom>bounds.bottom)box.scrollTop+=rect.bottom-bounds.bottom+4
        else if(rect.top<bounds.top)box.scrollTop+=rect.top-bounds.top-4
        if(rect.right>bounds.right)box.scrollLeft+=rect.right-bounds.right+6
        else if(rect.left<bounds.left)box.scrollLeft+=rect.left-bounds.left-6
      }
    }else box.scrollTo(old[0],old[1])
    el('cupRankNote').textContent=fixtureView?'每组按首局蓝、红顺序列出。点击对阵查看录像。':
      league?'双局完成才计分。净机况为双方剩余机况差之和，不计判负局。点击飞行员查看赛程。':'胜者进入下一轮。双局同分加赛两局，金色标记晋级选手。'
    refreshDetail(c)
    const lack=missing(c),incompatible=c.build!==courtBuild().fingerprint
    visible('cupSupply',!!lack.length&&!incompatible)
    for(const id of ['cupRun','cupNext'])visible(id,!!next&&!running&&!lack.length&&!incompatible)
    visible('cupStop',!!running)
    visible('cupNew',!running)
    visible('cupBroadcast',!running&&(!lack.length||!!p.games)&&!incompatible)
    el('cupBroadcast').textContent=!p.games?'无剧透转播':next?'连播已赛场次':'整届转播'
    el('cupBroadcast').title=p.games?'按赛程顺序连续播放所有已完成的对局':'隐藏赛果，先演算整届比赛，再从第一局开始转播'
    el('cupRun').textContent=p.games?'继续完赛':'自动完赛'
    if(incompatible)message('赛事使用其他模拟版本，请用对应版本查看或新建一届。',true)
    else if(lack.length)message('继续比赛需原文件　'+lack.map(p=>p.callsign).join('、'),true)
    else message(memoryNote()||(next?'已保存的对局不重复演算，离开本页自动暂停。':'可从赛程回看任一局，或导出战报。'))
  }
  function render(){
    const current=archive.current,board=!draft&&!stars&&!!current
    pressed('cupStars',stars);pressed('cupEvent',!stars)
    refreshStars()
    visible('cupSetup',!stars&&draft);visible('cupBoard',board);visible('cupCollection',stars)
    visible('cupExample',!stars&&draft);visible('cupStart',!stars&&draft);visible('cupExport',board)
    visible('cupCancel',!!current&&!stars&&draft)
    for(const id of ['cupNew','cupRun','cupNext','cupStop','cupSupply','cupBroadcast'])visible(id,false)
    visible('cupReturn',stars)
    if(stars){
      message(memoryNote()||'收藏会保留整局录像和选定时刻。')
      picks(current,async (tie,g,mark)=>{
        if(!current)return
        try{
          const tape=tapeId(current,tie,g),stamp=session
          const film=await archive.read(tape)
          if(stamp===session&&stars)void replay({tape,film,title:matchName(current,tie)+' · '+g.pick!.tag},mark)
        }catch(e){message(error(e),true)}
      })
      collection(archive.stars,h=>void replay(h,h),h=>void saveFilm(h),async h=>{
        try{await archive.star(h,true);render()}catch(e){message(error(e),true)}
      })
    }else if(board)drawBoard()
    else updateSetup()
  }
  async function start(){
    if(busy||running||selected.size<2)return
    if(archive.current&&!replace){
      replace=true;el('cupStart').textContent='确认替换并排赛'
      message('本届赛程与未收藏录像将被替换，精彩收藏保留。请先保存需要的录像。',true)
      return
    }
    busy=true;btn('cupStart').disabled=true
    try{
      const c=createCup(chosen().map(p=>p.card),mode,selection(),courtBuild().fingerprint)
      await archive.save(c)
      draft=replace=fixtureView=pinned=false;filter=undefined
      locate(upcoming(c)!)
      if(active){el('panel').scrollTop=0;render()}
    }catch(e){message(error(e),true)}
    finally{busy=false;btn('cupStart').disabled=false}
  }
  function mask(on:boolean){
    visible('cupPreparing',on)
    visible('cupBoard',!on)
    el('cup').classList.toggle('preparingCast',on)
    btn('cupStars').disabled=on
    btn('cupEvent').disabled=on
  }
  async function run(one:boolean,hidden=false){
    if(busy||running||!archive.current)return
    const controller=running=new AbortController()
    const judge={...courtBuild(),runtime:navigator.userAgent.slice(0,250)||'Web',pilotTools:archive.current.pilotTools}
    const width=cupWorkers(navigator.hardwareConcurrency||2,(navigator as Navigator&{deviceMemory?:number}).deviceMemory)
    const referees=cupUmpires(judge)
    const next=flightQueue(archive,registered,referees.play,controller.signal,width,one)
    pinned=false
    let issue=''
    if(hidden)mask(true)
    try{
      while(!controller.signal.aborted){
        const c=archive.current!,t=upcoming(c)
        if(!t)break
        if(!pinned)locate(t)
        if(hidden){
          const p=progress(c)
          el('cupPrepared').textContent='已准备 '+p.games+' 局'
        }else if(active&&!stars)drawBoard(!pinned)
        const game=t.games.findIndex(g=>!g.decision)
        const stamp=matchName(c,t)+'　'+t.seats.map(s=>c.players[s!].callsign).join(' / ')+
          '　·　'+(game<2?'第 '+(game+1)+' 局':'加赛 '+(game-1))
        const update=(tick:number)=>{if(!hidden&&active&&!controller.signal.aborted)message(stamp+'　'+Math.floor(tick/HZ)+' 秒')}
        update(0)
        const settled=await next(update)
        if(one&&complete(settled))break
      }
    }catch(e){if(!controller.signal.aborted)issue=error(e)}
    finally{
      if(issue)controller.abort()
      referees.close()
      running=undefined
      if(hidden&&active&&!issue&&!controller.signal.aborted)await launch()
      if(hidden)mask(false)
      if(active&&!stars&&!draft){
        drawBoard(!pinned)
        if(issue)message(issue,true)
      }
    }
  }
  async function loadEpisode(list:Playlist){
    const item=currentEpisode(list)!
    const film=list.example?exhibitionFilm(list.example,list.cursor):await archive.read(item.tape)
    const record=await unpackFilm(film,courtBuild())
    return {record,reel:{tape:item.tape,title:item.title,film,list}}
  }
  async function launch(t?:Tie){
    if(!archive.current||busy||running)return
    const stamp=session
    const list=programme(archive.current,t)
    if(!list.episodes.length)return
    busy=true
    try{
      const {record,reel}=await loadEpisode(list)
      if(stamp===session&&active)hub.play(record,reel)
    }catch(e){message(error(e),true)}
    finally{if(stamp===session)busy=false}
  }
  btn('cupBroadcast').onclick=()=>archive.current?.revision?void launch():void run(false,true)
  btn('cupStopPreparing').onclick=stop
  async function example(show:Exhibition='harbour'){
    await archive.open()
    return loadEpisode(exhibitionProgramme(show))
  }
  btn('cupExample').onclick=async()=>{
    const stamp=session
    try{
      const {record,reel}=await example()
      if(stamp===session&&active)hub.play(record,reel)
    }catch(e){message(error(e),true)}
  }
  async function saveFilm(h:Reel){
    try{download('cup-'+h.tape+'.sortie.json',await filmText(h.film))}
    catch(e){message(error(e),true)}
  }
  async function replay(h:Reel,mark?:Moment){
    const stamp=session
    running?.abort()
    try{
      const r=await unpackFilm(h.film,courtBuild())
      if(stamp===session&&active)hub.play(r,h,mark)
    }catch(e){message(error(e),true)}
  }
  async function pin(reel:Reel,mark:Moment){
    const id=reel.tape+'@'+mark.tick
    const r=await unpackFilm(reel.film,courtBuild())
    const [a,b]=r.fixture.players
    await archive.star({title:reel.title,tape:reel.tape,film:reel.film,tick:mark.tick,focus:mark.focus,pose:mark.pose,
      wide:mark.wide,view:mark.view,directed:mark.directed,tail:mark.tail,review:mark.review,full:mark.full,id,created:Date.now(),names:[a.callsign,b.callsign],map:r.fixture.map})
    refreshStars()
    return archive.persistent?'已加入精彩收藏':'已收藏 · 仅本页有效'
  }
  async function receive(list:File[]){
    if(!list.length||busy||running||stars)return
    if(list.length>64){message('一次最多读取 64 个文件',true);return}
    const stamp=session
    busy=true;btn('cupStart').disabled=true
    const warnings:string[]=[]
    let added=0
    try{
      for(const file of list){
        if(stamp!==session)return
        try{
          const p=await programPilot(await readText(file,131072),file.name)
          const entry=await loadPilot(p)
          if(stamp!==session)return
          if(!draft&&!archive.current?.players.some(c=>c.sha256===entry.card.sha256||
              c.identity===entry.card.identity&&!p.file.meta&&registered.get(c.sha256)?.source===entry.source))
            throw Error('与本届原件不符')
          if(draft&&selected.has(p.id))throw Error('文件已经参赛')
          hub.remember(p);remember(p.id,entry)
          if(draft){
            const conflict=choose(p.id)
            if(conflict)throw Error(conflict)
          }
          added++
        }catch(e){warnings.push(file.name+' · '+error(e))}
      }
    }finally{
      if(stamp===session){
        busy=false;render()
        const result='已读取 '+added+' 份'+(warnings.length?'，跳过 '+warnings.length+' 份。'+warnings[0]:'')
        message(result,!!warnings.length)
        if(warnings.length)el('cupMessage').title=warnings.join('\n')
      }
    }
  }
  function stop(){running?.abort()}
  function back(){
    if(stars){stars=false;render();return true}
    if(draft&&archive.current){draft=replace=false;render();return true}
    return false
  }
  btn('cupLeague').onclick=()=>{mode='league';updateSetup()}
  btn('cupKnockout').onclick=()=>{mode='knockout';updateSetup()}
  venue.onchange=()=>updateSetup()
  btn('cupAll').onclick=()=>{
    let warning=''
    for(const k of roster)if(!selected.has(k))warning=choose(k)||warning
    updateSetup(warning)
  }
  btn('cupClear').onclick=()=>{selected.clear();updateSetup()}
  btn('cupBatch').onclick=btn('cupSupply').onclick=()=>files.click()
  files.onchange=()=>{const list=Array.from(files.files??[]);files.value='';void receive(list)}
  el('cup').ondragover=e=>e.preventDefault()
  el('cup').ondrop=e=>{e.preventDefault();if(draft||!btn('cupSupply').hidden)void receive(Array.from(e.dataTransfer?.files??[]))}
  btn('cupStart').onclick=start
  btn('cupRun').onclick=()=>void run(false)
  btn('cupNext').onclick=()=>void run(true)
  btn('cupStop').onclick=stop
  btn('cupNew').onclick=()=>{draft=true;el('panel').scrollTop=0;render()}
  btn('cupCancel').onclick=back
  btn('cupReturn').onclick=hub.back
  btn('cupEvent').onclick=()=>{if(!busy&&stars){stars=false;render()}}
  btn('cupStars').onclick=()=>{if(!busy){stop();stars=true;el('panel').scrollTop=0;render()}}
  btn('cupRanks').onclick=()=>{fixtureView=false;filter=undefined;drawBoard()}
  btn('cupFixtures').onclick=()=>{fixtureView=true;filter=undefined;drawBoard()}
  btn('cupLocate').onclick=()=>{
    const c=archive.current!
    pinned=false;filter=undefined;locate(upcoming(c)??ties(c).at(-1)!)
    drawBoard()
  }
  btn('cupExport').onclick=()=>download('cup-'+archive.current!.id.slice(0,8)+'.json',JSON.stringify(report(archive.current!),null,2))
  let opened=false
  return {
    back,pin,loadEpisode,example,
    locateReplay(list?:Playlist){
      const item=currentEpisode(list)
      if(item&&!list?.example){round=item.round;index=item.index;pinned=true}
    },
    leave(){session++;active=false;stop()},
    async enter(){
      const stamp=++session
      active=busy=true
      el('cup').inert=true
      try{
        await archive.open()
        if(!opened){
          draft=!archive.current
          if(archive.current)locate(upcoming(archive.current)??ties(archive.current).at(-1)!)
          opened=true
        }
        pool.clear();registered.clear()
        for(const id of opponents)remember(id,await register(squad[id]))
        for(const i of sides){
          try{
            const p=await programPilot(hub.sources[i],'',i)
            remember(p.id,await loadPilot(p))
          }catch{/* Invalid editor drafts are not eligible. */}
        }
        for(const p of hub.files()){
          try{remember(p.id,await loadPilot(p))}catch{/* Other versions remain available in free flight. */}
        }
        for(const key of selected)if(!pool.has(key))selected.delete(key)
        if(stamp!==session)return
        busy=false;el('cup').inert=false;render()
        btn(stars?'cupEvent':draft?'cupStart':!btn('cupRun').hidden?'cupRun':'cupFixtures').focus({preventScroll:true})
      }catch(e){message(error(e),true)}
      finally{if(stamp===session){busy=false;el('cup').inert=false}}
    }
  }
}

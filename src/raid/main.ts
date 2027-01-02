import {Show13} from './show13.ts'
import {nextLens13} from './show13Plan.ts'
import {controls13,readLayers13,savePhoto13} from './screen13.ts'
import {Review13} from './review13.ts'
import {FreeRoom} from './free13.ts'
import {arenas} from '../venues.ts'
import type {Opponent} from '../challengers.ts'
import {benchIndex,contactId,tag,worldIndex,wingSlot} from './formation.ts'
import {createRaid,stepRaid} from './sim.ts'
import {Recorder,Projection} from './tape.ts'
import {archive,download,list} from './library.ts'
import {RaidView} from './view.ts'
import {Instruments,caption,clock,role,nameOf,orders} from './hud.ts'
import {Human} from './human.ts'
import {FlightHub} from './flightHub.ts'
import {SkyTrace} from '../skyTrace.ts'
import {FlightMouse} from '../mouseLock.ts'
import {orbital,windowAxis} from '../skyDirection.ts'
import {skyMark} from '../skyView.ts'
declare const R121_EDITION:boolean
const orbit=typeof R121_EDITION!=='undefined'&&R121_EDITION
import {RaidSound} from './audio.ts'
import {pass,titles,transmission} from './theater.ts'
declare const R2_EDITION:boolean
import {archiveCard,closing,reviewLoss} from './briefing.ts'
declare const R4_EDITION:boolean
declare const R5_EDITION:boolean
declare const R9_EDITION:boolean
declare const R12_EDITION:boolean
const twelfth=typeof R12_EDITION!=='undefined'&&R12_EDITION
declare const R11_EDITION:boolean
const eleventh=typeof R11_EDITION!=='undefined'&&R11_EDITION
declare const R10_EDITION:boolean
const tenth=typeof R10_EDITION!=='undefined'&&R10_EDITION
const ninth=tenth||typeof R9_EDITION!=='undefined'&&R9_EDITION
declare const R8_EDITION:boolean
const eighth=typeof R8_EDITION!=='undefined'&&R8_EDITION
declare const R7_EDITION:boolean
const seventh=typeof R7_EDITION!=='undefined'&&R7_EDITION
declare const R6_EDITION:boolean
const ember=typeof R6_EDITION!=='undefined'&&R6_EDITION
const flyby=ember||typeof R5_EDITION!=='undefined'&&R5_EDITION
const lastClass=flyby||typeof R4_EDITION!=='undefined'&&R4_EDITION
declare const R3_EDITION:boolean
const blackSun=typeof R3_EDITION!=='undefined'&&R3_EDITION
const eclipse=typeof R2_EDITION!=='undefined'&&R2_EDITION
import type {Raid,RaidInput,RaidConfig,Order,Tape,CameraMode} from './types.ts'
import {fleet,jetIds} from '../fleet.ts'
import {guns} from '../e8/weapons.ts'
import type {Kit} from '../catalog.ts'
import {recipes,primaryIds,hasPod} from '../payload.ts'
import {since} from './rules.ts'
import {loadPaints} from '../localPaint.ts'
import {raidLoadouts} from './loadout.ts'
import {PilotBench} from './pilotBench.ts'
import {beginExercise,observeExercise,exerciseToast,exerciseReport,type Exercise} from './exercise.ts'
import {lessons,lessonStart,lessonEnd,lessonControl,matchesLesson,type LessonKind} from './lessons.ts'
import {gunCue,railCue} from './counterHud.ts'
import {tideAlert} from './ribbon.ts'
import {clipName,counterCuts,coverage,selectCut,type ReplayLens,type ClipKind,type Clip} from './countercut.ts'
import {roleNote} from '../e7/aircraft.ts'
import {inSight} from '../sight.ts'

import {MenuPad,navigateRoster} from '../padMenu.ts'
import {standardPad} from '../gamepad.ts'
import {inspection,pauseArrow} from '../flightMenus.ts'
import {pause131} from './pause131.ts'
import {TargetGesture,type TargetAction} from '../targetGesture.ts'
import {bindingFor,defaults,legends,keyName} from '../bindings.ts'
import {connectPaintShelf} from '../localPaint.ts'
import {FinishClock141} from './clock141.ts'
import {unit14} from './tactics14.ts'
import {captain14} from './team14.ts'
import {practice15,diversity15,balance15,wargame15,review141,teams14,flight131,unifiedBattle,missions,flightDocument,united,type FlightPrefs} from '../missionHost.ts'
const port=missions(),root=flightDocument()
if(port)connectPaintShelf(port.shelf)
const $=<T extends HTMLElement=HTMLElement>(id:string)=>root.getElementById(id) as T
const buttons=(sel:string)=>Array.from(root.querySelectorAll<HTMLButtonElement>(sel))
const show=(id:string,visible:boolean)=>$(id).hidden=!visible
const html=(id:string,value:string)=>$(id).innerHTML=value
const text=(id:string,value:string)=>$(id).textContent=value
const click=(id:string,fn:()=>unknown)=>$(id).onclick=()=>fn()
const press=(e:HTMLElement,v:boolean)=>e.setAttribute('aria-pressed',String(v))
const params=new URLSearchParams(location.search),silent=params.get('silent')==='1'
const automated=navigator.webdriver||silent||params.has('test')
const stepped=navigator.webdriver&&params.has('test')&&params.has('stepped')
const canvas=$<HTMLCanvasElement>('scene'),seek=$<HTMLInputElement>('seek'),seed=$<HTMLInputElement>('seed')
const panel=$('panel'),base=$('base')
const reels:Tape[]=practice15?[]:JSON.parse($('reels').textContent||'[]')
const sound=new RaidSound(),human=new Human(orbit),hud=new Instruments($('hud'))
const hub=orbit&&!united?new FlightHub(human):undefined
const trace=orbit?new SkyTrace():undefined
const view=new RaidView(canvas)
const originalKits:Kit[]=[{jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
 {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'},{jet:'wisp',gun:'heavy',pack:'MMMMSSLB',missile:'standard'}]
const pilotBench=tenth?new PilotBench():undefined
const equipment=eighth?raidLoadouts(originalKits,role,ninth?announce:undefined,pilotBench?{
  label:i=>(eleventh?'AI · ':'')+pilotBench.seatLabel(i),
  title:(i,seatRole)=>pilotBench.seatTitle(i,seatRole),
  open:(i,seatRole)=>pilotBench.open(i,seatRole,config(),announce,roster)
}:undefined):undefined
const redEquipment=eleventh?raidLoadouts(originalKits,i=>'红 '+i,undefined,{
  label:i=>'AI · '+pilotBench!.seatLabel(i+3),
  title:(i,label)=>pilotBench!.seatTitle(i+3,label),
  open:(i,label)=>pilotBench!.open(i+3,label,config(),announce,roster)
},'aa1.formation.red.v1'):undefined
let battle=orbit&&params.get('mode')==='battle',redCount=redEquipment?.count??2
let manualTarget:number|undefined
let pendingRadio:RaidInput['radio'],pendingRequest:RaidInput['request']
const kits=equipment?.kits??originalKits
const bosses=['spar','ace','elite'] as const
const difficulty={spar:'陪练',ace:'王牌',elite:'极限'}
const modes:CameraMode[]=['chase','track','wide','missile']
const names={chase:'追尾',track:'跟拍',wide:'全局',missile:'导弹',portrait:'特写'}
const cockpitModes=['chase','hud','cockpit'] as const
const cockpitNames:Record<'chase'|'hud'|'cockpit',string>={chase:'追尾',hud:'纯HUD',cockpit:'座舱'}
const overlay=$<HTMLCanvasElement>('hud').getContext('2d')!
let optical=!flyby,wingChoice=0,cockpitView:'chase'|'hud'|'cockpit'='chase'
let opening=-1,showIntro=true,followTarget=false,filmEnd=-1
const plans=[...recipes,...(diversity15?[{name:'掠阵',pack:'PPRRRRSL',first:'horizon' as const}]:[]),{name:'纯炮',pack:'FFBB----',first:'standard'}] as const
let count=equipment?.count??(seventh?2:blackSun?1:2),boss:RaidConfig['boss']='ace',preview=0,enabled=!silent,hidden=false
let cinema=false,rideUntil=-1,stage3Tick=-1,stage3Source:Tape|undefined
const randomSeed=()=>1+Math.floor(Math.random()*999999)
seed.value=String(params.has('seed')?+params.get('seed')!:randomSeed())
let free:FreeRoom|undefined
let awardEligible=false,awardText='',manualStart=false,challengeRun:Opponent|undefined
const playerSeat=(c:RaidConfig)=>free?.seat(c)??1
function members(id:number){
 return s.p.map((_,i)=>i).filter(i=>s.sides?s.sides[i]===s.sides[id]:i>0)
}
function opponentsOf(id:number){
 return s.p.map((_,i)=>i).filter(i=>s.sides?s.sides[i]!==s.sides[id]:!i)
}
function config(manualSortie=true):RaidConfig{
  let n=Number(seed.value)
  if(!Number.isSafeInteger(n)||n<1||n>2147483647)seed.value=String(n=randomSeed())
  const roster=tenth?Array.from({length:count},(_,i)=>({name:pilotBench!.rosterName(i,manualSortie),role:role(i+1)})):undefined
  const c:RaidConfig={...(tenth?{rules:diversity15?'R15C' as const:balance15?'R15B' as const:wargame15?'R15' as const:teams14?'R14' as const:twelfth?'R12' as const:eleventh?'R11' as const:'R10' as const,paints:equipment!.paints(),roster}:ninth?{rules:'R9' as const,paints:equipment!.paints()}:eighth?{rules:'R8' as const}:seventh?{rules:'R7' as const}:ember?{rules:'R6' as const}:flyby?{rules:'R5' as const}:lastClass?{rules:'R4' as const}:blackSun?{rules:'R3' as const}:eclipse?{rules:'R2' as const}:{}),seed:n,team:kits.slice(0,count).map(x=>({...x})),boss:battle?'spar':boss,...(battle?{
    rivals:redEquipment!.kits.slice(0,redCount).map(k=>({...k})),
    redRoster:Array.from({length:redCount},(_,i)=>({name:pilotBench!.rosterName(i+3,false)}))
  }:{}),limit:eighth?14400:9000}
  if(review141&&!battle&&pilotBench)c.team=c.team.map((k,i)=>manualSortie&&i===0?k:pilotBench!.fit(i,k))
 return free&&battle?free.configure(c,manualSortie):c
}
let s=createRaid(config()),cam:ReplayLens={focus:0,mode:'chase',hangar:true}
let staged=false
let drill:{kind:LessonKind,source:Projection,attempt?:Exercise,prior?:Exercise,pendingAudio?:boolean}|undefined
function drillResults(){
 return drill?.attempt?exerciseReport(drill.attempt,s.tick,drill.prior):''
}
let rec=new Recorder(s.config),film:Projection|undefined,lastTape:Tape|undefined
let phase:'base'|'sortie'|'film'|'outro'|'result'='base'
let lastFlownSeat=1
let control=-1,paused=false,speed=1,acc=0,last=performance.now(),endAt=0
let dialog='',messageId=0,lastRequest=0,autoCut=0,screenDirty=true,pendingSeek=-1,autoView=false
const mouse=orbit?new FlightMouse(canvas,state=>{
  if(state==='failed'&&flying()&&!dialog)announce('鼠标未锁定',1900)
},()=>{if(flying()&&!paused&&!dialog)pause()},()=>'L',()=>port?.preferences().raw??!!hub?.options.raw):undefined
if(mouse)mouse.motion.orbit=true
let pausedAim:{yaw:number,pitch:number}|undefined
const targetPress=new TargetGesture()
function resetTarget(){targetPress.reset();followTarget=false}
function targetAction(action?:TargetAction){
 if(!action||!flying()||paused||dialog||staged||opening>=0)return
 if(action==='next')cycleEnemy()
 else{
   followTarget=!followTarget
   mouse?.motion.reset()
   announce(followTarget?'目标跟随已开启':'目标跟随已关闭',850)
 }
 screenDirty=true
}
function targetDown(code:string){
 if(flight131)targetPress.down(code,seatKeys.targetView,performance.now())
 else followTarget=!toggleLook||!followTarget
}
function targetUp(code:string){
 if(flight131)targetAction(targetPress.up(code,performance.now()))
 else if(!toggleLook)followTarget=false
}
const playing=()=>phase==='sortie'||phase==='film'
const flying=()=>phase==='sortie'&&control>=0
function announce(value:string,ms=2400){
 if(hidden&&playing())return
 text('toast',value);show('toast',true);clearTimeout(messageId)
 messageId=window.setTimeout(()=>show('toast',false),ms)
}
function syncMusic(){
 if(!flight131||!port)return
 const active=!!s.network&&speed<=2&&enabled&&port.active&&!document.hidden
 // A director's last freeze frame and the scorecard are one presentation.
 const ending=phase==='outro'||phase==='film'&&desk?.automatic||phase==='result'&&(!dialog||dialog==='result')
 port.music(!!(active&&(ending||playing()&&!paused&&!dialog)))
}
function modal(name='',body=''){
 dialog=name;show('veil',!!name);panel.innerHTML=body
 if(flight131){
   const full=name==='pause'
   $('veil').classList.toggle('pause131',full)
   $('hud').style.visibility=$('battle').style.visibility=full?'hidden':''
   $('battle').inert=!!name
   panel.scrollTop=0
 }
 syncMusic()
 if(name){targetPress.reset();if(!flight131||!flying())followTarget=false;human.clear();unlock();sound.mute();show('toast',false)}
}
const action=(id:string,label:string,hot=false)=>'<button id="'+id+'" '+(hot?'class="hot"':'')+'>'+label+'</button>'
const row=(inside:string)=>'<div class="row">'+inside+'</div>'
const bar=(inside:string)=>'<div class="buttons">'+inside+'</div>'
function toggleAudio(){
 enabled=!enabled&&!silent
 port?.audio(enabled)
 if(enabled&&playing())sound.wake()
 if(!enabled)sound.mute()
 renderAudio()
}
function renderAudio(){
 syncMusic()
 text('sound',enabled?'声音 开':'声音 关');text('mute',enabled?'静音':'开声音')
}
function fullscreen(){
 if(document.fullscreenElement)void document.exitFullscreen()
 else document.documentElement.requestFullscreen?.().catch(()=>announce('浏览器不支持全屏'))
}
function hangar(){
 const cfg=config()
 s=createRaid(cfg);preview=Math.min(preview,s.p.length-1)
 cam={focus:preview,mode:'chase',hangar:true,cut:true}
 buttons('#difficulties button').forEach((b,i)=>press(b,boss===bosses[i]))
 text('intro',battle?'蓝红自由编队 · 4 分钟。歼灭对方获胜，超时比剩余机况比例。'+(flight131?'':'Y 换目标。'):boss==='spar'?'对手是标准型逆翎。练习瞄准、跟踪和规避。':
   seventh?'第一代无人机，都是他教出来的。现在，轮到你迎战余烬。':
   ember?'对手只有一架。余烬会高速脱离，再迎面开炮。你有 150 秒。':
   lastClass?'第一代无人机跟他学飞。今天，退役教官「折锋」驾驶一架有人机，闯入苍穹杯决赛。':
   blackSun?(count===1?'僚机已经撤离。日光渐暗，云岬上空只剩你和失联三年的教官。':'教官驾驶「黑曜」重返云岬。带队穿过赤潮齐射，利用他急转后的空当，抢到尾后开火。'):
   eclipse?(boss==='ace'?'失联三年的原型机在云岬上空重新应答。带领僚机，在 150 秒内截停昔日教官「折锋」。':'折锋已换装高威力弹药。分头接敌，诱使他做出大迎角反转，抢在他再度加速前开火。'):
   boss==='ace'?'带领僚机拦截矢量试验机「折锋」。诱使它急转，抓住掉速后的反击机会。':
   '折锋换装加强型机炮与近距弹。分散进场，从不同方向发起攻击。')
 const b=s.p[preview],enemy=!battle&&preview===0&&boss!=='spar'
 text('group',(battle?tag(s,preview):preview===0?'拦截目标':role(preview))+'　/　'+(enemy?(lastClass?'XF-01':blackSun?'XF-39':eclipse?'XF-27':'X-09 V'):fleet[b.jet].code))
 text('jet',enemy?(lastClass?'余烬':blackSun?'折锋 · 黑曜':'折锋'):fleet[b.jet].name)
 text('profile',enemy?(ember?'敌方王牌　 /　可变翼双发截击机':lastClass?'折锋　 /　可变翼双发截击机　 /　有人驾驶':blackSun?'剪刀翼矢量试验机　·　赤潮齐射　·　贯星重炮　·　日冕激光':eclipse?'双发矢量试验机　·　霜刃双联弹　·　鹞击速射炮':'前掠翼改型　·　推力矢量　·　双轨格斗弹'):roleNote[b.jet])
 if(lastClass){
   show('shapes',!!b.relic)
   cam.wingPreview=[undefined,0,.55,1][wingChoice]
   buttons('#shapes button').forEach((el,i)=>{
     press(el,wingChoice===i);el.onclick=()=>{wingChoice=i;hangar()}
   })
 }
 html('models',s.p.map((_,i)=>'<button>'+(battle?tag(s,i):role(i))+'</button>').join(''))
 buttons('#models button').forEach((b,i)=>{press(b,preview===i);b.onclick=()=>{preview=i;hangar()}})
 if(port){
   text('intro',battle?'云岬群岛　 /　 240 秒　 /　 歼灭或比较剩余机况':boss==='spar'?'云岬群岛　 /　 逆翎陪练':'云岬群岛　 /　 退役教官「余烬」')
    if(free&&battle){
      text('intro',count+' 对 '+redCount+'　 /　 歼灭或比较剩余机况')
      text('group',tag(s,preview)+'　 /　 '+fleet[b.jet].code)
    }
    text('profile',enemy?'可变翼双发截击机':fleet[b.jet].role+'　/　'+fleet[b.jet].design)
   if(!practice15)$('dossier').hidden=battle||boss==='spar'
   $('mix').hidden=battle
   if(flight131)show('fieldMusic',battle)
   if(!practice15)$('previewCuts').hidden=battle||boss==='spar'
   $('auto').textContent='观战'
   $('stamp').hidden=true
 }
 hub?.draw()
 view.reset();screenDirty=true
}
function roster(){
 const options=(names:string[],i:number)=>names.map((v,j)=>'<option '+(i===j?'selected':'')+'>'+v+'</option>').join('')
 if(blackSun)buttons('#team button').forEach((b,i)=>press(b,i+1===count))
 else text('size',count===2?'＋ 加入第三架':'− 返回双机')
 if(eleventh){
   base.classList.toggle('battle-mode',battle)
   root.querySelector('.brand i')!.textContent=battle?'自由对战':'王牌挑战'
   text('library',practice15?'导入录像':'战斗录像')
   if(!unifiedBattle){press($('modeBattle'),battle);press($('modeRaid'),!battle)}
   show('redGroup',battle);show('difficulties',!battle);if(!practice15)show('previewCuts',!battle)
   $('raidPrep').querySelector('h1')!.textContent=battle?(free?'自由对战':'编队对战'):'最后一课'
   text('blueTeamTitle',battle?(free?'蓝队':'蓝队 · 我方'):'出击编队')
   text('stamp',diversity15?'R15C　/　战术分化':balance15?'R15B　/　双机战术':wargame15?'R15　/　空战兵棋':review141?'R14.1　/　战术复盘':teams14?'R14　/　并肩作战':(twelfth?'R12':'R11')+'　/　'+(battle?'编队对战':twelfth?'回锋':'最后一课'))
   buttons('#redTeam button').forEach((b,i)=>press(b,i+1===redCount))
   if(battle)redEquipment!.show($('redLoadouts'),redCount,plans,(seat,saved)=>{
     preview=worldIndex(config(),seat+2);hangar()
     if(!saved)announce('红队配装仅在本页保存')
   })
 }
 if(equipment){
   equipment.show($('loadouts'),count,plans,(seat,persistent)=>{
     preview=seat
     hangar()
     if(!persistent)announce('浏览器未允许本地保存，当前页面仍可使用配装')
   })
   free?.display(battle,count,redCount)
   if(free&&battle&&preview>=count+redCount)preview=1
   hangar()
   return
 }
 html('loadouts',kits.slice(0,count).map((k,i)=>'<div class="seat"><b>'+role(i+1)+'</b>'+
    '<select aria-label="'+role(i+1)+'机型">'+options(jetIds.map(j=>fleet[j].name),jetIds.indexOf(k.jet))+'</select>'+
    '<select aria-label="'+role(i+1)+'主炮">'+options(primaryIds.map(j=>guns[j].name),primaryIds.findIndex(v=>v===k.gun))+'</select>'+
    '<select aria-label="'+role(i+1)+'挂载">'+options(plans.map(v=>v.name),plans.findIndex(v=>v.pack===k.pack))+'</select></div>').join(''))
 root.querySelectorAll<HTMLSelectElement>('.seat select').forEach((sel,j)=>sel.onchange=()=>{
   const i=Math.floor(j/3),k=kits[i],v=sel.selectedIndex
   if(j%3===0)k.jet=jetIds[v]
   if(j%3===1)k.gun=primaryIds[v]
   if(j%3===2){k.pack=plans[v].pack;k.missile=plans[v].first}
   preview=i+1;hangar()
 })
 hangar()
}
function leaveMission(){
 if(!port)return
 home();sound.mute();port.exit()
}
function home(){
 resetTarget()
  desk?.stop();primed15=undefined;journal=completed=undefined;post=undefined;fromBattle=false;rec.release()
  if(pilotBench)pilotBench.challenger=undefined
  challengeRun=undefined;awardEligible=false;awardText=''
 trace?.reset()
 staged=false;drill=undefined
 cinema=false;rideUntil=-1
 pilotBench?.dispose()
 lastRequest++;opening=-1;phase='base';film=undefined;control=-1;hidden=false;paused=false;acc=0;pendingSeek=-1
 modal();sound.mute();human.clear();unlock();hud.reset();show('battle',false);show('base',true);show('toast',false)
 preview=0;roster();base.scrollTop=0
}
function unlock(){if(mouse){mouse.leave();return}if(document.pointerLockElement===canvas)document.exitPointerLock()}
function lock(quiet=false){
 const testCapture=orbit&&navigator.webdriver&&params.has('test')&&params.has('capture')
 if(!flying()||human.pad.index>=0||paused||dialog||automated&&!testCapture||!document.hasFocus()||!canvas.requestPointerLock||document.pointerLockElement)return
 if(mouse){mouse.enter(true);return}
 try{canvas.requestPointerLock()?.catch(()=>{if(!quiet)announce('点游戏画面或按 L 锁定鼠标')})}catch{}
}
let journal:Review13|undefined,fromBattle=false
let completed:Review13|undefined
let lastReplay:{source:'local'|'file',openMs:number,first:number}|undefined
let post:{state:Raid,report:Review13,tape:Tape,seat:number,mode:ReplayLens,issues:string}|undefined
let finale:FinishClock141|undefined
let primed15:{film:Projection,clock?:FinishClock141}|undefined
const impactHold15=1.55
const desk=unifiedBattle?new Show13({
  prepareEnd(){
    if(!review141||!film)return
    const own=post?.tape===film.tape&&manualStart
    finale=primed15?.film===film?primed15.clock:FinishClock141.open(film,own?post!.seat:-1)
    primed15=undefined
    return finale?.tick
  },
  clearEnd(){finale=undefined},
  endInfo(){return finale?.info()},
  host:$('battle'),silent,
  seek(tick,lens,rate,play){
    if(!film)return
    autoView=false;cam=lens;setRate(rate);acc=0
    jump(tick,true,play);hidden=cinema=false
    if(!paused&&enabled)sound.wake()
    interfaceState()
  },
  select(lens){
    autoView=!lens;autoCut=0
    if(lens)cam={...lens,cut:true}
    hud.reset();interfaceState()
  },
  speed:setRate,
  pause(){paused=true;sound.mute();interfaceState()}
}):undefined
function setRate(n:number){
  speed=n
  const el=$<HTMLSelectElement>('speed')
  const at=Array.from(el.options).findIndex(v=>+v.value===n)
  el.selectedIndex=at
}
function syncDesk(){
  desk?.frame(s,cam,{watch:playing()&&!flying(),film:phase==='film',auto:autoView,paused,speed,audio:enabled,
    clean:hidden||cinema||!!drill||!!dialog||opening>=0})
  if(desk)show('analysis13',!!film&&!!journal?.final.winner&&!desk.automatic&&!drill)
}
function collectResult(){
  if(!desk||!journal||!s.network||!lastTape)return
  post={state:s,report:journal,tape:lastTape,mode:cam,seat:lastFlownSeat,
    issues:pilotBench?.formatErrorsForAi()??''}
}
function returnReport(){
  if(!post){home();return}
  desk?.stop();film=undefined;autoView=false;paused=false;hidden=false;cinema=false
  s=post.state;cam=post.mode;lastTape=post.tape;lastFlownSeat=post.seat;journal=post.report
  control=-1;pendingSeek=-1;phase='result';hud.clear();sound.mute();interfaceState()
  reportScreen(true)
}
function reportScreen(own=false){
  const report=own?post?.report:journal
  if(!report||!desk)return
  const summary=report.final
  if(!summary.winner)return
  const t=own?post?.tape:film?.tape
  if(!t)return
  const oldPause=paused
  if(!own){paused=true;desk.stop();sound.mute();interfaceState()}
  const source=own?'result':'analysis'
  const loss=own&&manualStart&&post?rec.highlights.find(e=>e.target===post!.seat&&(e.type==='kill'||e.type==='crash')):undefined
  modal(source,report.content()+(report.board?'<section class="board15" hidden></section>':'')+(own&&awardText?'<p class="yellow">'+safeText(awardText)+'</p>':'')+
    (own&&post?.issues?'<details><summary>驾驶程序异常</summary><p>'+safeText(post.issues)+'</p></details>':'')+
    bar((report.board?action('board15','兵棋分析'):'')+action('finish13','终局回放',!report.story)+action('best13','精彩集锦')+(loss?action('studyLoss','出局前 5 秒'):'')+
    (own?action('replay','完整回放'):action('done','继续回放'))+action('export','导出录像'))+
    (own?bar(action('retry','同开局再战')+action('leave','返回整备')+action('lobbyBack','返回机库')):''))
  panel.scrollTop=0
  const watch=async(next:(d:Show13)=>void)=>{
    if(own){await review(t);if(!film||film.tape!==t)return;fromBattle=true}
    else{modal();hidden=false;cinema=false;interfaceState()}
    next(desk)
  }
  if(report.board){
    const board=panel.querySelector<HTMLElement>('.board15')!,summary=panel.querySelector<HTMLElement>('.report13')!
    const toggle=$('board15')
    click('board15',()=>{
      if(!board.childElementCount)report.board!.mount(board,report.final,own&&manualStart&&post?post.seat:1,locate)
      board.hidden=!board.hidden;summary.hidden=!board.hidden
      toggle.textContent=board.hidden?'兵棋分析':'返回战报'
      panel.scrollTop=0
    })
  }
  if(report.story){
    click('tactics141',()=>watch(d=>d.strategy()))
    for(const b of buttons('.report141 [data-beat]'))b.onclick=()=>watch(d=>d.strategy(+b.dataset.beat!))
  }
  click('finish13',()=>watch(d=>d.ending()))
  click('best13',()=>watch(d=>{if(!d.playlist())announce('本局没有可用的精彩片段')}))
  click('export',()=>download(t))
  function locate(tick:number,seat:number){
    void watch(()=>{
      cam={focus:seat,mode:'track',cut:true};autoView=false
      jump(Math.max(0,tick-300),false,true);setRate(1);acc=0
      if(enabled)sound.wake()
      interfaceState()
    })
  }
  for(const b of buttons('.report13 [data-event]'))b.onclick=()=>locate(+b.dataset.event!,+b.dataset.seat!)
  if(loss)click('studyLoss',()=>locate(loss.tick,loss.target))
  if(own){
    click('replay',()=>watch(()=>{}))
    click('retry',()=>go(manualStart,summary.config,post!.seat))
    click('leave',home);click('lobbyBack',leaveMission)
  }else click('done',()=>{modal();paused=oldPause;if(!paused&&enabled)sound.wake();interfaceState()})
}
async function autoEnding(){
  const t=post?.tape
  if(!t||!desk){result();return}
  await review(t,false,()=>{
    fromBattle=true
    if(!desk.ending(returnReport))returnReport()
  })
}
function interfaceState(){
 syncMusic()
 const manual=flying(),review=phase==='film'
 if(twelfth&&!practice15){
   show('exercise12',!!drill&&(review&&cinema||staged))
   $('exercise12').classList.toggle('staged',staged)
   text('fly12',staged?'开始飞行':'起手接管')
 }
 if(hidden&&playing())show('toast',false)
 syncDesk()
 if(manual||!playing())cinema=false
 if(seventh){
   show('cinema',!manual)
   press($('cinema'),cinema)
   $('deck').classList.toggle('broadcast',cinema&&!paused)
 }
 show('base',phase==='base');show('battle',playing()&&!hidden&&opening<0)
 const team=manual&&members(control).some(i=>i!==control&&s.p[i].life)
 const lead=manual&&canOrder()
 show('commands',teams14?team:manual&&lead&&members(control).length>1)
 if(teams14)buttons('#commands [data-order]').forEach(b=>b.hidden=!lead)
 show('touch',manual);show('deck',!desk?.automatic&&(review||phase==='sortie'&&!manual))
 show('flightButtons',!review&&(!cinema||paused))
 if(eleventh){
   const multiple=manual&&!!s.network&&(!free||opponentsOf(control).length>1)
   show('pickEnemy',multiple||manual&&flight131&&matchMedia('(pointer:coarse)').matches)
 }
 show('view',!manual||tenth&&since(s.config.rules,10))
 for(const k of ['back','forward','save','timeline','chapters'])show(k,review)
 text('view',manual&&tenth?'视角·'+cockpitNames[cockpitView]:'镜头')
 text('exit',review?'返回':'结束观战')
 text('play',paused?(desk?.finishedStory||review&&film&&s.tick===film.tape.ticks&&(!finale||finale.complete)?'重播':'继续'):'暂停')
 text('cam',autoView?'导播':names[cam.mode])
 if(!practice15)$<HTMLButtonElement>('take').disabled=!!s.winner||!s.p.some((p,i)=>(unifiedBattle&&s.network||i>0&&i<=s.config.team.length)&&p.life>0)
 buttons('#commands [data-order]').forEach(b=>press(b,b.dataset.order===(s.network&&control>=0?s.network.orders[s.sides![control]]:s.order)))
 screenDirty=true
}
let benchActive=false
const safeText=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const liveConfigs=new WeakSet<RaidConfig>()
function initWorld(){
 desk?.stop()
 staged=false;drill=undefined;lastFlownSeat=1
 manualTarget=undefined;pendingRadio=undefined;pendingRequest=undefined
 cinema=false;rideUntil=-1;benchActive=false;stage3Tick=-1;stage3Source=undefined
 pilotBench?.clearSession()
 human.clear();film=undefined;control=-1;modal();unlock();hidden=false;speed=1;paused=false
 pendingSeek=-1;acc=0;autoCut=0;autoView=false;opening=-1;resetTarget();filmEnd=-1
 $<HTMLSelectElement>('speed').value='1'
 sound.mute();if(enabled)sound.wake()
 hud.reset();view.reset();screenDirty=true;last=performance.now()
}
function launchSortie(manual:boolean,c:RaidConfig,seat:number){
 trace?.reset()
 phase='sortie';benchActive=true
 s=createRaid(c);rec=new Recorder(s.config,flight131?s:undefined);liveConfigs.add(rec.config);completed=undefined
 if(enabled&&s.phase)sound.prime()
 desk?.reset(s);post=undefined;fromBattle=false
 journal=desk?new Review13(s):undefined
 manualStart=manual
 awardText='';awardEligible=manual&&!!challengeRun&&since(c.rules,13)&&c.rivals?.length===1&&c.team.length===1
 const pilot=seat
 lastFlownSeat=pilot
 cam={focus:pilot,mode:'chase',...(tenth&&manual?{cockpitView}:{}),cut:true}
 if(manual){control=pilot;human.enter(s.p[control]);lock()}
 else{autoView=true;cam.mode='track'}
 if(s.phase&&showIntro&&(!automated||params.has('intro'))){
   opening=0
   if(enabled)sound.intro()
 }
 interfaceState()
}
function go(manual:boolean,c=config(manual),seat=playerSeat(c)){
 const req=++lastRequest
 initWorld()
 const humanSeat=manual?seat:-1
 if(free&&c.rivals&&manual){
   // A retry after a live or recorded takeover keeps that actual pilot slot.
   const names=(red:boolean)=>Array.from({length:red?c.rivals!.length:c.team.length},(_,j)=>{
     const physical=red?(j?c.team.length+j:0):j+1
     const src=(red?c.redRoster:c.roster)?.[j]
     return {...src,name:physical===humanSeat?'玩家':challengeRun&&red?src?.name??'对手':pilotBench!.rosterName((red?3:0)+j,false)}
   })
   c={...c,roster:names(false),redRoster:names(true)}
 }
 const needSandbox=!!(pilotBench&&(c.rivals||c.team.some((_,idx)=>idx+1!==humanSeat&&(pilotBench.hasCustom(idx)||pilotBench.assignment(idx).mode==='preset'))))
 if(!needSandbox){
   launchSortie(manual,c,seat)
   return
 }
 modal('load','<h2>正在校验驾驶程序</h2>'+bar(action('cancel','取消')))
 click('cancel',home)
 void pilotBench!.prepare(c,humanSeat).then(res=>{
   if(req!==lastRequest)return
   if(!res.ok){
     modal('load','<h2>AI 僚机启动失败</h2><p>第 '+res.seat+' 席「'+safeText(res.name)+'」初始化出错：'+safeText(res.error)+'</p>'+
       bar(action('fixAi','打开 AI 僚机工坊修改',true)+action('backBase','返回整备')))
     click('backBase',home)
     click('fixAi',()=>{
       home()
       pilotBench!.open(benchIndex(c,res.seat),tag(s,res.seat),config(),announce,()=>roster())
     })
     return
   }
   modal()
   launchSortie(manual,c,seat)
 })
}
function startFlight(){
 opening=-1;last=performance.now();acc=0
 sound.mute();view.reset();hud.reset()
 if(flying())human.enter(s.p[control])
 interfaceState()
}
function step(){
 if(phase==='film'){
   if(!film?.next()){paused=true;sound.mute();interfaceState();return}
   s=film.state
 }else{
   const humanCmd=control>=0?human.command(s.p[control]):undefined
   if(s.network&&humanCmd&&manualTarget!==undefined){
     const live=s.p.some((a,i)=>s.sides![i]!==s.sides![control]&&a.life&&contactId(s.config,i)===manualTarget)
     if(live)humanCmd.targetId=manualTarget
     else manualTarget=undefined
   }
   if(humanCmd&&pendingRequest&&s.tick%6===0){humanCmd.request=pendingRequest;pendingRequest=undefined}
   if(humanCmd&&pendingRadio&&s.tick%6===0){
     humanCmd.radio=pendingRadio;pendingRadio=undefined
   }
   const overrides=pilotBench&&benchActive?pilotBench.stepOverrides(s,control,humanCmd,rec=>
     announce(`第 ${rec.seat} 席「${rec.name}」第 ${rec.tick} 步异常（${rec.message}），已切换至初训驾驶`,4500)):
     control>=0?[...Array(control),humanCmd]:[]
   stepRaid(s,overrides);rec.append(s);journal?.sample(s,true)
   const x=drill?.attempt
   if(x&&observeExercise(x,s)&&!s.winner&&control===x.seat&&s.p[x.seat].life)announce(port?exerciseToast(x).split('　·　')[0]:exerciseToast(x),2600)
   if(tenth&&s.phase?.index===2&&stage3Tick<0)stage3Tick=s.tick
 }
 // The finishing tick is shown and heard once, on impact in the replay.
 const rewind=review141&&!wargame15&&phase==='sortie'&&s.network&&s.winner
 if(!rewind){hud.events(s,cam.focus);view.effects(s)}
 const theaterCue=hud.theater.consumeCue()
 if(!rewind&&enabled&&speed<=2){
   const effects=twelfth&&s.p[0].drive?{mode:hud.theaterMode,cue:theaterCue,bpm:hud.theater.state(s).vitals.bpm}:undefined
   sound.play(s,cam.focus,view.camera.quaternion,effects,flying()?control:-1)
 }
 const shot=desk?.step(s,cam,autoView)
 if(shot)cam=shot
 if(autoView&&!(desk&&s.network))direct()
 if(!finale&&s.events.some(e=>e.type==='order'||teams14&&(e.type==='kill'||e.type==='crash'||e.type==='command')))interfaceState()
 if(phase==='film'){
   if(finale)return
   if(drill&&film===drill.source&&cinema&&s.tick===lessonEnd(drill.kind)){
     paused=true;sound.mute();interfaceState()
   }
   if(drill&&s.tick>lessonEnd(drill.kind)){drill=undefined;cinema=false;interfaceState()}
   if(s.tick>=film!.tape.ticks){
     paused=true;cam.outro=1.2
     if((s.p[0].duel||desk&&s.network)&&s.winner){
       filmEnd=performance.now();cam.outro=0
       const loss=s.events.find(e=>e.type==='kill'||e.type==='crash')
       if(loss&&s.p[0].duel&&autoView)cam={mode:'track',focus:loss.target,cut:true,outro:0}
     }
     if(!s.winner||!s.phase&&!(desk&&s.network))sound.mute();else sound.release()
     interfaceState()
   }
   return
 }
 if(s.winner){
   pilotBench?.dispose()
   if(awardEligible&&pilotBench?.runtimeErrors().length)awardText='驾驶程序异常　·　本局未计战绩'
   else if(awardEligible&&challengeRun&&port)awardText=port.award(challengeRun,s.winner==='team'?0:s.winner==='boss'?1:2)
   awardEligible=false
   lastTape=rec.finish(s);completed=journal;phase='outro';cam.outro=0;endAt=performance.now()
   if(s.events.some(e=>e.type==='kill'||e.type==='crash')){
     const dead=s.events.find(e=>e.type==='kill'||e.type==='crash')!.target
     cam=wargame15&&s.network?{focus:dead,mode:'track',impact15:dead,outro:0}:{focus:dead,mode:'track',cut:true,outro:0}
   }
   collectResult()
   resetTarget();human.clear();unlock();interfaceState()
   if(!practice15)void archive(lastTape).catch(()=>announce('浏览器未能保存录像，可用导出按钮保存到文件'))
 }else if(control>=0&&!s.p[control].life){
   const mate=members(control).find(i=>s.p[i].life>0)??0
   resetTarget();control=-1;human.clear();unlock();cam={mode:'chase',focus:mate,cut:true}
   announce('本机出局　·　僚机继续作战',3900);interfaceState()
 }
}
function direct(){
 // Follow the threatened pilot through the whole pass. In particular don't
 // cut to a new missile or stunt between barrel flash and the return shot.
 // This director never runs when the player controls a plane.
 if(since(s.config.rules,7)&&s.p[0].life){
   const r=s.p[0].arsenal
   if(r?.kind==='lance'&&s.p[r.target].life&&!r.fired){
     if(cam.mode!=='chase'||cam.focus!==r.target)cam={focus:r.target,mode:'chase',cut:true}
     rideUntil=s.tick+Math.max(0,r.charge-r.age)+174
   }
   if(s.tick<rideUntil&&s.p[cam.focus].life)return
 }
 if(s.p[0].duel&&s.p[0].life){
   const active=s.p[0].arsenal
   if(active&&!s.events.some(e=>e.type==='kill'||e.type==='crash')){
     const mode='track'
     if(cam.mode!==mode||cam.focus!==0){
       cam={mode,focus:0,cut:true}
     }
     autoCut=s.tick+80
     return
   }
   const aerobatics=s.events.find(e=>e.type==='maneuver')
   if(aerobatics){
     cam={focus:0,mode:'portrait',shotTime:1.5,cut:true}
     autoCut=s.tick+(aerobatics.detail==='跃升翻顶'||aerobatics.detail==='倒扣俯冲'?246:125)
     return
   }
   if(cam.mode==='portrait'&&cam.shotTime!==undefined)cam.shotTime+=1/90
 }
 const key=s.events.find(e=>['kill','phase','maneuver','launch','warning','burst'].includes(e.type))
 if(s.tick<autoCut&&!key&&s.p[cam.focus].life)return
 if(s.tick<autoCut-155&&key?.type!=='kill'&&key?.type!=='phase'&&s.p[cam.focus].life)return
 const focus=key?.actor??s.target[cam.focus]
 const close=key?.type==='phase'||key?.type==='warning'&&s.phase
 cam={focus,mode:close?'portrait':key?.type==='launch'?'missile':s.tick%840<190?'wide':'track',cut:true}
 autoCut=s.tick+(close?152:cam.mode==='missile'?120:320)
}
function take(hold=false){
 if(practice15)return
 if(!playing()||s.winner||opening>=0||desk?.automatic)return
 const seats=free&&s.network?s.p.map((_,i)=>i):members(1)
 const i=seats.includes(cam.focus)&&s.p[cam.focus].life?cam.focus:seats.find(j=>s.p[j].life)??-1
 if(i<0)return
 resetTarget();desk?.stop();awardEligible=false;post=undefined;fromBattle=false
 const fromFilm=!!film
 if(film){
   const branch=new Projection(film.tape)
   journal=desk?new Review13(branch.state):undefined
   rec=new Recorder(s.config,flight131?branch.state:undefined,s.tick)
   completed=undefined
   while(branch.state.tick<s.tick&&branch.next()){rec.append(branch.state);journal?.sample(branch.state,true)}
   s=branch.state;film=undefined
 }
 if(stage3Tick>=0&&s.tick<stage3Tick){stage3Tick=-1;stage3Source=undefined}
 manualTarget=undefined;pendingRadio=undefined;pendingRequest=undefined
 trace?.reset()
 phase='sortie';manualStart=true
 if(fromFilm){benchActive=false;pilotBench?.dispose();challengeRun=undefined;if(pilotBench)pilotBench.challenger=undefined}
 desk?.reset(s)
 paused=false;speed=1;control=i;lastFlownSeat=i;autoView=false;pendingSeek=-1;hidden=false
 $<HTMLSelectElement>('speed').value='1'
 human.clear();human.enter(s.p[i]);cam={focus:i,mode:'chase',...(tenth?{cockpitView}:{}),cut:true};hud.reset();modal()
 if(enabled)sound.wake()
 if(hold){
   if(drill){
     drill.attempt=beginExercise(drill.kind,s)
     drill.pendingAudio=true
   }
   paused=true;staged=true;acc=0;last=performance.now()
   sound.mute();show('toast',false);interfaceState();return
 }
 lock();interfaceState();last=performance.now();announce('接管 '+(s.network?'':role(i)+' · ')+nameOf(s,i)+(fromFilm&&s.p.length>2?'　其他机位由内置驾驶员接替':''))
}
function cyclePilotView(){
 if(!tenth||!flying()||!since(s.config.rules,10))return
 cockpitView=cockpitModes[(cockpitModes.indexOf(cockpitView)+1)%cockpitModes.length]
 cam.cockpitView=cockpitView;cam.cut=true
 interfaceState();announce('驾驶视角 · '+cockpitNames[cockpitView],1100)
}
async function retryStage3(sourceTape:Tape,targetTick:number){
 const req=++lastRequest
 initWorld()
 const p=new Projection(sourceTape)
 modal('load','<h2>准备第三幕练习分支</h2><p id="loadText">重建第一、二幕战斗序列…</p>'+bar(action('cancel','取消')))
 click('cancel',home)
 const nextRec=new Recorder(sourceTape.config,flight131?p.state:undefined,targetTick)
 const retryReport=desk?new Review13(p.state):undefined
 const local=!!pilotBench&&liveConfigs.has(sourceTape.config)&&since(sourceTape.config.rules,10)
 // Replay the observations for stateful programs. Recorded commands alone
 // advance the authoritative simulation and own the reconstructed prefix.
 if(local){
   const result=await pilotBench!.prepare(sourceTape.config,1)
   if(req!==lastRequest)return
   if(!result.ok){home();announce('无法恢复原编队程序，请重新预检');return}
   liveConfigs.add(nextRec.config)
 }
 while(p.state.tick<targetTick){
   if(local&&p.state.tick%6===0)pilotBench!.stepOverrides(p.state,1,undefined)
   if(!p.next())break
   if(req!==lastRequest)return
   nextRec.append(p.state);retryReport?.sample(p.state,true)
   if(p.state.tick%600===0){
     text('loadText','同步至第三幕 '+Math.round(100*p.state.tick/Math.max(1,targetTick))+'%')
     await new Promise<void>(r=>setTimeout(r,0))
   }
 }
 if(req!==lastRequest)return
 const sAt=p.state
 const seat=sAt.p[1]?.life>0?1:sAt.p.findIndex((u,j)=>j>0&&u.life>0)
 if(seat<1){home();announce('前两幕编队已全灭，无法从第三幕接管练习');return}
 modal()
 s=sAt;rec=nextRec;journal=retryReport;completed=undefined;stage3Tick=targetTick;stage3Source=sourceTape
 phase='sortie';benchActive=local;control=seat;lastFlownSeat=seat;paused=false;speed=1
 autoView=false;pendingSeek=-1;hidden=false
 $<HTMLSelectElement>('speed').value='1'
 cam={focus:seat,mode:'chase',cockpitView,cut:true}
 if(enabled&&s.phase)sound.prime()
 if(enabled)sound.wake()
 human.enter(s.p[seat]);lock(true);interfaceState();last=performance.now()
 announce('已进入第三幕起点练习 · '+(local?'原编队已恢复':'录像分支，其他机位由内置驾驶员接替'),3600)
}
const normalKeys=defaults()
let seatKeys=normalKeys,toggleLook=false
let tacticsKeys=['Digit1','Digit2','Digit3','Digit4','Digit5']
function commandKeys(){
  const alternatives=['Digit6','Digit7','Digit8','Digit9','Digit0','Numpad1','Numpad2','Numpad3','Numpad4','Numpad5']
  const occupied=(key:string)=>{
    const id=bindingFor(seatKeys,key,false)
    return id&&!(key==='Digit1'&&id==='cockpit')
  }
  const spare=alternatives.filter(k=>!occupied(k))
  return [1,2,3,4,5].map(i=>occupied('Digit'+i)?spare.shift()??'Digit'+i:'Digit'+i)
}
function canOrder(){
 return s.requests?captain14(s,control)===control:wingSlot(s.config,control)===1
}
function operatePod(){
 const a=s.p[control]
 if(!hasPod(a.pack)){announce('未挂载双岚',850);return}
 human.input(normalKeys.swapPod,true)
 announce(!a.podLinked?'双岚联动 · 开':a.podBurst?'双岚 · 本轮结束后停火':'双岚联动 · 关',900)
}
function controlCode(code:string){
 if(!port||code==='Escape')return code
 const action=bindingFor(seatKeys,code,!flying())
 if(action&&seatKeys[action]!==normalKeys[action])return normalKeys[action]
 if(['KeyI','KeyY','KeyU','KeyB','Digit1','Digit2','Digit3','Digit5','Digit6'].includes(code))return code
 if(action)return normalKeys[action]
 return bindingFor(normalKeys,code,!flying())?'':code
}
function applyPrefs(o:FlightPrefs){
 seatKeys=o.keys;toggleLook=o.toggleView
 if(teams14){tacticsKeys=commandKeys();buttons('#commands button').forEach((b,i)=>{b.textContent=keyName(tacticsKeys[i])+'　'+['进攻','掩护','分进','求援','集火'][i]})}
 if(flight131&&$('pickEnemy')){
   const key=legends(seatKeys).targetView
   text('pickEnemy',matchMedia('(pointer:coarse)').matches?'目标':key+' 换目标')
   $('pickEnemy').title='短按换目标，长按切换持续跟随'
 }
 human.padEnabled=o.pad;human.invert=o.invert;human.dead=o.dead;human.showLead=o.assistGun
 human.sensitivity=o.sensitivity
 human.pilot.maneuverLook=o.maneuver
 human.pilot.springStick=o.spring
 human.pilot.lookSensitivity=o.look
 if(human.sky){human.sky.enabled=o.enabled;human.sky.protect=o.protect}
}
function pause(){
 if(staged){staged=false;interfaceState()}
 if(!playing())return
 if(opening>=0)startFlight()
 if(!flying()){
   if(desk?.replayStory())return
   if(finale?.complete){desk?.ending();return}
   if(!finale&&phase==='film'&&s.tick===film!.tape.ticks){jump(0,false,true)}else paused=!paused
   if(paused)sound.mute();else if(enabled)sound.wake()
   last=performance.now();interfaceState();return
 }
 if(dialog==='pause'){resume();return}
 paused=true
 const canRetry3=!practice15&&tenth&&stage3Tick>0
 if(dialog!=='help'&&dialog!=='mix')pausedAim=human.sky?.active?human.sky.savePoint():undefined
 const previous=dialog
 modal('pause',flight131?pause131(!!s.network,clock(s.tick),drillResults(),!!drill,canRetry3):'<div class="small yellow">'+arenas[s.p[0].map].name+'　/　开局 '+s.config.seed+'</div><h2>飞行暂停</h2>'+
 drillResults()+(port?'<div id="flightPrefs"></div>':hub?.pauseMarkup()??'')+row('鼠标灵敏度<input type="range" id="sens" min="0.4" max="2.0" step=".1" value="'+human.sensitivity+'">')+
 bar(action('resume','继续飞行',true)+action('controls','操作说明')+(eclipse&&!(free&&s.network)?action('mixPaused','音轨'):'')+(free?action('photo13','飞行留影'):'')+action('spectate','切到观战'))+
 bar((drill?action('retryLesson','重练这招',true):'')+action('again','重新挑战')+(canRetry3?action('retry3','第三幕重试'):'')+action('partial','导出至此')+(orbit?action('trace121','导出白圈记录'):'')+action('leave','返回整备')+(port?action('lobbyBack','返回机库'):'')))
 $('sens').oninput=()=>human.sensitivity=+$<HTMLInputElement>('sens').value
 hub?.bind()
 if(port){
   const fields=$('flightPrefs')
   if(!flight131)fields.innerHTML='<label><input type="checkbox" id="assistBox"> 低空辅助</label><label>自由观察 <input aria-label="自由观察灵敏度" type="range" min=".4" max="2" step=".05" id="lookSpeed"></label>'
   const aim=$<HTMLInputElement>('sens'),look=$<HTMLInputElement>('lookSpeed'),guard=$<HTMLInputElement>('assistBox')
   click('lobbyBack',leaveMission)
   const label=()=>{
     for(const input of [aim,look]){
       input.title=Math.round(+input.value*100)+'%'
       if(flight131)text(input.id+'Read',input.title)
     }
   }
   const sync=()=>{
     const o=port.preferences()
     if(flight131&&s.network)text('track131',port.trackName())
     guard.checked=o.protect;look.value=String(o.look);aim.step='.05';aim.value=String(o.sensitivity)
     label()
   }
   sync()
   if(flight131){
     inspection(s.p[control],clock(s.tick),(s.network?'自由对战':'王牌挑战')+' · '+tag(s,control),root)
     const open=(id:string,tab:'settings'|'sortieMusic')=>click(id,()=>port.flightMenu(tab,()=>{
       sync();$(id).focus({preventScroll:true})
     }))
     open('settingsIn131','settings')
     if(s.network)open('pauseMusic131','sortieMusic')
     $('partial').title='从开局到 '+clock(s.tick)+' 的游戏录像（.raid.json）'
     $('partial').setAttribute('aria-label','保存从开局到 '+clock(s.tick)+' 的游戏录像')
     $<HTMLButtonElement>('partial').disabled=!s.tick
     $(previous==='help'?'controls':previous==='mix'?'mixPaused':'resume').focus({preventScroll:true})
   }
   const set=()=>{label();applyPrefs(port.preferences({...port.preferences(),look:+look.value,sensitivity:+aim.value,protect:guard.checked}))}
   guard.onchange=set;aim.oninput=set;look.oninput=set
 }
 trace?.bind($<HTMLButtonElement>('trace121'))
 if(drill)click('retryLesson',()=>runLesson(true))
 click('resume',resume);click('again',()=>go(true,s.config,control));click('controls',()=>help(true));click('leave',home)
 if(eclipse&&!(free&&s.network))click('mixPaused',()=>mix(true))
 if(free)click('photo13',()=>photo13(false))
 if(canRetry3)click('retry3',()=>{const tick=stage3Tick,src=stage3Source??rec.finish(s);void retryStage3(src,tick)})
 click('partial',()=>s.tick?download(rec.finish(s)):announce('还未起飞'))
 click('spectate',()=>{awardEligible=false;if(drill&&!drill.attempt?.finished)delete drill.attempt;resetTarget();control=-1;autoView=true;resume()})
}
// A staged takeover has already integrated the warning tick. Play it
// once when the pilot starts. Advancing another physics step here would
// shorten the reaction window and change the recorded branch.
function wakeFlight(){
 if(enabled)sound.wake()
 if(!drill?.pendingAudio)return
 drill.pendingAudio=false
 if(enabled&&flying()&&s.tick===drill.attempt?.start){
   sound.play(s,control,view.camera.quaternion,{mode:hud.theaterMode,bpm:hud.theater.state(s).vitals.bpm},flying()?control:-1)
 }
}
function resume(){
 modal();paused=false;last=performance.now();acc=0
 if(flying()){
   human.enter(s.p[control])
   if(pausedAim&&human.sky?.enabled)Object.assign(human.sky,pausedAim,{active:true})
 }
 pausedAim=undefined
 wakeFlight()
 lock();interfaceState()
}
function mix(back=false){
 let demo=-1
 const trial=ember?'<div class="sample-head">分幕试听</div><div class="sample-row">'+
   ['高速交会','近距缠斗','迎头截击'].map((v,i)=>action('song'+i,v)).join('')+'</div>':''
 modal('mix','<h2>演出与音轨</h2>'+
   row('动态配乐'+action('score',''))+row((ember?'余烬 · 中文配音':'中文无线电 · 合成声')+action('speech',''))+row('出击前镜头'+action('prologue',''))+
   (twelfth?row('王牌战演出'+action('theaterMode',''))+'<p class="small">剧场字幕与精简字幕使用提示音。</p>':'')+
   trial+bar(action('done',back?'返回暂停页':'完成',true)))
 const sync=()=>{
   if(ember){
     if(!enabled||!sound.music&&!sound.radio)demo=-1
     if(demo<0)sound.mute()
     else sound.preview(demo)
     for(const [i,name] of ['高速交会','近距缠斗','迎头截击'].entries()){
       text('song'+i,demo===i?'■  停止':'▶  '+name)
       press($('song'+i),demo===i)
     }
   }
   for(const [id,on] of [['score',sound.music],['speech',sound.radio],['prologue',showIntro]] as const){
     text(id,on?'开启':'关闭');press($(id),on)
   }
   if(twelfth){
     const mode=hud.theaterMode
     text('theaterMode',mode==='radio'?'中文配音':mode==='full'?'剧场字幕':'精简字幕')
     press($('theaterMode'),mode!=='radio')
   }
 }
 click('speech',()=>{sound.radio=!sound.radio;sync()})
 click('score',()=>{sound.music=!sound.music;sync()})
 if(twelfth)click('theaterMode',()=>{
   const mode=hud.theaterMode
   hud.setTheaterMode(mode==='full'?'compact':mode==='compact'?'radio':'full')
   sync()
 })
 if(ember)for(let i=0;i<3;i++)click('song'+i,()=>{
   if(!enabled||!sound.music&&!sound.radio){announce('声音或音轨已关闭');return}
   demo=demo===i?-1:i;sync()
 })
 click('prologue',()=>{showIntro=!showIntro;press($('prologue'),showIntro);text('prologue',showIntro?'开启':'关闭')})
 click('done',()=>{sound.mute();if(back)pause();else modal()})
 sync()
}
function help(back=false){
 if(port){
   const k=legends(seatKeys),section=(t:string)=>'<p>'+safeText(t)+'</p>'
   modal('help','<h2>战斗操作</h2>'+section(k.centerAim+' 回中　·　'+k.look+' 自由观察　·　'+k.camera+' 视角')+
     section(k.powerUp+' / '+k.powerDown+' 油门　·　'+k.boost+' 加力')+
     section(k.dive+' / '+k.pull+' 俯仰　·　'+k.bankLeft+' / '+k.bankRight+' 滚转　·　'+k.yawLeft+' / '+k.yawRight+' 偏航')+
     section(k.fire+' 主炮　·　'+k.zoom+' 放大　·　'+k.missile+' 导弹　·　'+k.cycleStore+' 换弹　·　'+k.flare+' 诱饵')+
     (teams14?section(tacticsKeys.map((key,i)=>keyName(key)+' '+['进攻','掩护','分进','求援','集火'][i]).join('　·　'))+
       section(k.swapPod+' 双岚联动　·　'+k.reload+' 装填　·　'+k.lock+' 锁定鼠标'+(battle?'　·　U 自动选敌':'')):
       section('1 / 2 / 3 编队指令　·　5 求援　·　6 集火'+(battle?flight131?'　·　U 自动选敌':'　·　Y 换目标　·　U 选敌':'')))+
     section((flight131?(battle?'短按 '+k.targetView+' 更换目标　·　':'')+'长按 '+k.targetView+' 开关镜头跟随':k.targetView+' 跟踪目标'))+
     section((practice15?'':k.take+' 观战接管　·　')+k.pause+' 暂停　·　'+k.audio+' 声音　·　'+k.full+' 全屏')+
     bar(action('done','返回',true)))
   click('done',()=>{if(back)pause();else modal()})
   return
 }
 if(hub?.active){
   modal('help','<h2>经典飞行</h2><p>左侧是你的长机。自由试飞与单机对战可任选战区。尾追靶场从云岬群岛开始，机动试飞在更高处开局，方便练习越顶。</p>'+
     '<p>移动白圈指定方向。越过屏幕边缘继续拉，镜头会跟着转。小尖角指向机头。点画面锁定鼠标，中键回中。按 Esc 暂停，选「返回总机库」切换模式。</p>'+
     '<p>完整经典机库保留自由飞行、靶场、单挑、程序对战和首届档案。首届按原规则运行。经典对战与编队战各用自己的录像。</p>'+bar(action('done','返回',true)))
   click('done',()=>modal());return
 }
 modal('help','<h2>飞行手册</h2>'+(hub?'<p>环视指向开启时，可把白圈拉到后半球。尖角指向机头，角度显示还要转多少。中键回中。P 可开关低空辅助，场地边界仍会强制返航。</p>':'')+'<p>'+(eleventh&&battle?'蓝红两队各 1 至 3 架，消灭对方全部飞机。240 秒后按各队剩余机况占开局比例判胜。按 Y 换目标并持续跟踪，锁定会重新计时。按 U 恢复自动选敌。':(eighth?'240':'150')+' 秒内击落目标，至少一架友机存活。')+'队友可能误伤，注意交叉航线。长机阵亡后僚机继续出击。</p>'+
 (eleventh?'<h3>通用驾驶程序</h3><p>点每行的 AI 按钮，可复制指南、载入范例或导入自己的代码。勾选整队应用后，同一份程序分别驾驶本队各机，能选敌、互相报点和求援。驾驶时按 5 请求掩护，按 6 呼叫集火当前目标。程序可自行决定是否响应。驾驶出击时你接管蓝方长机，观战编队则由所有程序自主驾驶。</p><p>实弹继承发射时的飞行速度，参考提前量标记。赤潮开舱时先大幅转向，等分散的导弹点火接近，再投诱饵。</p>':'')+
 '<h3>驾驶</h3><p>鼠标指向，滚轮调整油门。W / S 俯冲与拉起，A / D 滚转，Q / E 偏航，Shift 加力，F 襟翼，Z 回正。C 环视，'+(tenth?'V 切换驾驶视角（追尾/纯HUD/座舱），':'')+(blackSun?'按住 T 跟看视野内的目标，松开回到追尾，':'')+'右键放大，中键回中，X 专家操控。L 锁定鼠标，Esc 或 P 暂停。</p>'+
 '<h3>交火与指挥</h3><p>左键主炮，R 装填，空格发射，Tab 换弹，G 诱饵，4 切换双岚。导弹锁定看金色框。长机按 1 自由攻击、2 掩护长机、3 分进合击。星弦直接瞄准，不显示主炮提前量。</p>'+
 (tenth&&!eleventh?'<h3>AI 驾驶员工坊</h3><p>整备时点击各机位右侧的蓝色按钮，可在网页内切换「初训僚机」「内置标杆」或直接粘贴你让 AI 编写的 JS 僚机代码，内置一键复制给大模型的开发指南。</p>':'')+
 (twelfth?(battle?'':'<h3>回锋试炼</h3><p>整备页下方选一招。先看实战，点“起手接管”停在动作开始的时刻。空格起飞，或直接按方向键 W、A、S、D。录像中按 T 可立即接手当前机位，接管后其他机位切回内置驾驶。起手接管后，按 P 暂停可看本段战果，重练后可对照上次得失。</p><p>蓝白尾焰亮起，余烬可能斜掠或转回。鹞击预转时橙弧指向来敌，倒计时归零后才可能短扫。直飞时横切炮线，已在急转就别急着拉平。青色回正和散热是反击机会。橙色回正时机头仍朝你，先避开炮线。被贯星追瞄时别太早转弯，等“已锁线”再拉离。按住 T 跟看，I 切换光电窗。</p>'):eighth?'<h3>迎战余烬</h3><p>整备时可点每架飞机旁的「'+(ninth?'整备」或「涂装':'自定义')+'」。余烬突然抬头时，收油并向侧方脱离，别冲到他前面。越肩霜刃先弹射再掉头，横切后按 G 投诱饵。</p><p>赤潮瞄准多人时分两拨发射，别刚躲过第一波就回头。断层会封住侧转或上拉的路线。看橙圈分布和剩余时间，朝空隙转弯。贯星锁线后立刻离开原航线，发射后抓住散热机会反击。</p><p>按住 T 跟看，I 切换光电窗。</p>':
 ember?'<h3>迎战余烬</h3><p>看翼尖航迹判断余烬的回转方向。贯星锁线后立刻改变方向，趁机身散热反击。</p><p>断层空爆在预警时就固定爆点，3 秒后引爆。用鼠标向一侧移出橙圈，平飞时也可按住 S 拉起。看到「航线已避开」再保持航向，别只收油或原地滚转。</p><p>按住 T 跟看，按 I 切换光电窗。音轨菜单可单独开关配乐和配音。</p>':
 flyby?'<h3>最后一课　/　迎头决战</h3><p>滚剪交会时别丢掉空速。展翼后留心赤潮和反咬。第三幕注意两条翼尖气流，他会收翼加速，再展翼折返。接近速度显示你们每秒缩短的距离。</p><p>贯星锁线后立刻改变方向，持续直飞和匀速盘旋都容易中炮。空爆前飞离标记，散热时打机身和发动机。雷达损坏会削弱他对转弯的预判。</p><p>按住 T 跟看可见目标。按 I 可开启光电窗，默认收起。</p>':
 lastClass?'<h3>最后一课</h3><p>首轮交会注意机炮。展翼后留意机头反转、赤潮齐射和霜刃。在第三幕保持侧向余速，贯星锁线时立即转向，断层空爆前飞离橙圈。躲过电磁炮后沿波痕反向寻找射手。</p><p>光电窗会按你的实际视线放大翼面和火力动作。按 I 收起或重新启用。云层和山体可以阻断跟踪。按住 T 跟看可见敌机，松开恢复。</p>':
 blackSun?'<h3>黑日决战</h3><p>在整备页切换单机决斗或双机、三机协同。开场可按空格跳过。留心上方黄色警报和小地图上的来弹。</p><p>贯星重炮 · 沿着预判航线三连射，蓄力读条接近结束时侧滚拉起。赤潮 · 两翼射出六枚导弹，横向穿过来袭方向，接近时转向配合 G。日冕 · 机背激光按预定轨迹横扫，迅速改变高度或利用地形遮挡。</p><p>雷达受损会阻止下一轮赤潮、霜刃和日冕。击伤尾舵可缩短鹞击，打坏作动器能破坏矢量动作。黑曜能跃升翻顶、倒扣俯冲和反咬，抢到尾后不要一直加力。</p>':
 eclipse?'<h3>迎击折锋</h3><p>开场按空格或点击跳过。按 3 让僚机拉开夹角。交会后，霜刃会从两侧合拢。听到三声告警立即横切，接近时按 G。最后阶段小心他在急转中回头短扫，拉开后再从侧后方进攻。</p><p>可击伤机首雷达、尾舵和喷口作动器，分别压制霜刃、缩短鹞击点射、阻止矢量反转。三个阶段共用一条耐久，切换时照常受伤。</p>':
 '<p>掩护时，僚机会优先在远处跟进，敌机逼近后脱离编队迎击。分进时，僚机在交会前拉开侧向距离。折锋的改型叠羽带近炸引信，看到来弹时配合转向和诱饵，别一直直冲。</p>')+
 '<h3>观战与回放</h3><p>Tab 换机，C 换镜头，H 隐藏或显示界面，M 声音，N 全屏，T 接管友机。空格暂停，回放时方向键逐帧。接管录像会新开分支，原录像不变。</p>'+
 (seventh?'<p>B 开关电影模式，只留无线电字幕。空格暂停可调出控制条。点「迎头交锋」从实战录像中直接看贯星交会，按 T 也能亲自接管这一刻。</p>':'')+
 (eighth?'<p>点「尾追反杀」从追击机开始看余烬反咬。空格暂停后可用「跳转事件」重看眼镜蛇或越肩霜刃，按 T 可接管追击机。</p>':'')+
 '<p>触屏横屏操作左侧方向盘与右侧按钮。标准手柄左摇杆驾驶、右扳机加力、A 开火、B 导弹、X 换弹、双摇杆按下投诱饵。驾驶时不要同时操作另一款游戏。</p>'+
 '<details><summary>引擎录音与许可</summary><p>Work With Sounds / Torsten Nilsson 录制，Flygvapenmuseum 提供。'+
 '<a target="_blank" rel="noopener noreferrer" href="https://commons.wikimedia.org/wiki/File:WWS_SaabJ35DDrakenstartengineandtaxiing.ogg">原始录音</a>和处理样本按 <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 使用。节选两段，转为单声道，滤波、限制峰值、降采样和交叉淡化，游戏内动态调整音量与音高。</p></details>'+
 bar(action('done',back?'返回暂停页':'明白了',true)))
 click('done',()=>{if(back)pause();else modal()})
}
function result(){
 phase='result';sound.mute();hud.clear();screenDirty=true
 const errs=pilotBench?.runtimeErrors()??[]
 const usedRookie=!port&&!!pilotBench&&s.config.team.length>1&&s.config.roster?.[0]?.name==='玩家'&&
   s.config.team.some((_,idx)=>idx>0&&pilotBench.isRookie(idx))
 const benchHint=errs.length?`<div class="pb-report-tip err"><b>本局自定义 AI 触发运行异常（已自动切回初训兜底）：</b><br>${errs.map(e=>`第 ${e.seat} 席「${safeText(e.name)}」第 ${e.tick} 步：${safeText(e.message)}`).join('<br>')}</div>`:
   !port&&usedRookie&&s.winner!=='team'?'<div class="pb-report-tip"><b>想换一种战术？</b>点下方「打开 AI 僚机工坊」，可以更换内置标杆或载入自己的驾驶程序。</div>':''
 const order=s.p.map((_,i)=>i)
 if(s.network)order.sort((i,j)=>benchIndex(s.config,i)-benchIndex(s.config,j))
 const live=(side:number)=>s.p.filter((p,i)=>s.sides?.[i]===side&&p.life).length
 const canRetry3=!practice15&&tenth&&stage3Tick>0&&!!(stage3Source||lastTape)
 const loss=twelfth?reviewLoss(s,rec.highlights,lastFlownSeat):undefined
 modal('result','<div class="small yellow">战斗报告　/　'+(s.network?'蓝 '+s.config.team.length+' 对 红 '+s.config.rivals!.length:difficulty[s.config.boss])+'　　 '+(s.tick/60).toFixed(1)+' 秒</div><h2>'+s.reason+'</h2>'+
 (awardText?'<p class="yellow">'+safeText(awardText)+'</p>':'')+closing({...s,events:rec.highlights})+drillResults()+
 (loss?'<section class="flightLoss">'+action('studyLoss','回看前 5 秒')+'<b>'+clock(loss.tick)+' · '+role(loss.seat)+'出局　/　'+loss.cause+'</b>'+(port?'':'<p>'+loss.hint+'</p>')+'</section>':'')+
 '<p>开局 '+s.config.seed+'　 ·　'+(s.network?'蓝队剩余 '+live(1)+' 架　/　红队剩余 '+live(0)+' 架':'编队剩余 '+s.p.slice(1,s.config.team.length+1).filter(p=>p.life>0).length+' 架')+'</p>'+
 order.map(i=>{
   const a=s.p[i],team=s.network?(s.sides![i]?' class="blue11"':' class="red11"'):''
   return row('<b'+team+'>'+(s.network?'':role(i)+' · ')+safeText(nameOf(s,i))+'</b><span>输出 '+Math.round(s.damage[i])+'</span><span>误伤 '+Math.round(s.friendly[i])+'</span><span>'+(a.life?'剩余 '+Math.ceil(a.life):'出局')+'</span>')
 }).join('')+
 benchHint+
 bar((drill?action('retryLesson','重练这招',true):'')+action('replay','回看本局',!drill)+action('export','导出录像')+action('retry','同开局再战')+
   (canRetry3?action('retry3','第三幕重试'):'')+
   (errs.length?action('copyErrReport','复制报错给 AI'):usedRookie?action('openWingWorkshop','打开 AI 僚机工坊'):'')+
   action('leave','整备')))
 if(free&&lastTape&&s.winner){
   const t=lastTape
   $('replay').insertAdjacentHTML('beforebegin',action('finish13','终局回放')+action('best13','精彩集锦'))
   click('finish13',async()=>{await review(t);if(film?.tape===t)desk?.ending()})
   click('best13',async()=>{await review(t);if(film?.tape===t)desk?.playlist()})
 }
 if(drill)click('retryLesson',()=>runLesson(true))
 if(loss)click('studyLoss',async()=>{
   const source=lastTape!
   await review(source)
   if(!film||film.tape!==source)return
   passView(loss.tick,loss.seat,300)
   announce('出局前回放',2300)
 })
 click('replay',()=>review(lastTape!));click('export',()=>download(lastTape!));click('retry',()=>go(free?manualStart:true,s.config,lastFlownSeat));click('leave',home)
 if(canRetry3)click('retry3',()=>{const tick=stage3Tick,src=(stage3Source??lastTape)!;void retryStage3(src,tick)})
 if(errs.length)click('copyErrReport',()=>{
   void navigator.clipboard?.writeText(pilotBench!.formatErrorsForAi()).then(()=>announce('已复制报错详情，贴给 AI 即可修复'),()=>announce('请手动复制界面上的报错文本'))
 })
 else if(usedRookie)click('openWingWorkshop',()=>{
   home()
   pilotBench!.open(1,role(2),config(),announce,()=>roster())
 })
}
async function library(){
 const req=++lastRequest
 let saved:Awaited<ReturnType<typeof list>>=[]
 try{saved=await list()}catch{}
 if(req!==lastRequest||phase!=='base')return
 if(lastTape&&!saved.some(e=>e.record.signature===lastTape?.signature))saved.unshift({date:Date.now(),record:lastTape})
 if(port&&free){
   const meta=(r:Tape)=>arenas[r.config.map??'coast'].name+'　'+(r.config.rivals?r.config.team.length+' 对 '+r.config.rivals.length:'余烬 · '+difficulty[r.config.boss])+'　'+clock(r.ticks)
   const groups=['全部','自由对战','王牌挑战','精选']
   const tabs='<div class="archiveTabs">'+groups.map((t,i)=>action('filter'+i,t)).join('')+'</div>'
   const recap=(id:string,r:Tape)=>review141&&r.config.rivals&&since(r.config.rules,13)?action(id,'复盘'):''
   const source=saved.map(({date,record:r},i)=>'<div class="row archive13" data-film="'+(r.config.rivals?'1':'2')+'"><b>'+meta(r)+'<br><small>'+new Date(date).toLocaleString()+'　#'+r.config.seed+'</small></b>'+action('read'+i,'回放')+recap('summary'+i,r)+action('write'+i,'导出')+'</div>').join('')
   const featured:Record<number,string>=review141?{51008:'接连交锋',51007:'指挥交接',52009:'交叉火力'}:{}
   const clips=reels.map((r,i)=>({r,i}))
   if(balance15)clips.sort((a,b)=>Number(b.r.config.rules===(diversity15?'R15C':'R15B'))-Number(a.r.config.rules===(diversity15?'R15C':'R15B')))
   const demos=clips.flatMap(({r,i})=>r.config.rivals&&since(r.config.rules,13)?['<div class="row archive13" data-film="3"><b>'+meta(r)+'<br><small>'+r.config.rules+'　/　#'+r.config.seed+(balance15&&(r.config.rules==='R15B'||r.config.rules==='R15C')?'　·　'+(r.config.roster?.[0].name??'蓝队')+' 对 '+(r.config.redRoster?.[0].name??'红队'):wargame15&&r.config.seed===730155?'　·　飞萤'+(r.config.team[0].jet==='wisp'?'蓝方':'红方'):featured[r.config.seed]?'　·　'+featured[r.config.seed]:'')+'</small></b>'+action('demo'+i,'回放')+recap('example'+i,r)+action('last'+i,'终局')+'</div>']:[]).join('')
   const names=['单机迎击','双机合围','三机截击','R8 · 双机极限','R9 · 双机极限','双机协同','极限 · 反咬','R12 · 3 对 3','极限 · 回锋']
   modal('library','<h2>战斗录像</h2>'+bar(action('import','导入 .raid.json',true)+action('done','返回'))+tabs+source+
     '<div data-film="3"><h3>精选实战</h3>'+demos+
     bar([8,6,5,7].map(i=>action('demo'+i,names[i])).join(''))+
     '<details><summary>历史对照</summary>'+bar([0,1,2,3,4].map(i=>action('demo'+i,names[i])).join(''))+'</details></div>'+
     '<p hidden id="none13">暂无录像</p>')
   function filter(index:number){
     groups.forEach((_,i)=>press($('filter'+i),index===i))
     let any=false
     for(const el of panel.querySelectorAll<HTMLElement>(':scope > [data-film]')){
       el.hidden=!!index&&Number(el.dataset.film)!==index
       any||=!el.hidden
     }
     show('none13',!any)
   }
   groups.forEach((_,i)=>click('filter'+i,()=>filter(i)));filter(0)
   function summary(id:string,r:Tape){
     if(!review141||!r.config.rivals||!since(r.config.rules,13))return
     click(id,async()=>{
       await review(r)
       if(film?.tape!==r)return
       if(journal?.final.winner)reportScreen()
       else announce('录像未到终场')
     })
   }
   saved.forEach(({record},i)=>{
     click('read'+i,()=>review(record));click('write'+i,()=>download(record));summary('summary'+i,record)
   })
   reels.forEach((r,i)=>{
     click('demo'+i,()=>review(r));summary('example'+i,r)
     if(r.config.rivals&&since(r.config.rules,13))click('last'+i,async()=>{await review(r);if(film?.tape===r)desk?.ending()})
   })
   click('done',()=>modal());click('import',()=>$('open').click())
   return
 }
 if(port){
   const listRows=saved.map(({date,record:r},i)=>row('<b>'+ (r.config.rivals?r.config.team.length+' 对 '+r.config.rivals.length:difficulty[r.config.boss]+' · '+r.config.team.length+' 机')+'　#'+r.config.seed+'<br><small>'+new Date(date).toLocaleString()+'　'+(r.ticks/60).toFixed(1)+' 秒</small></b>'+action('read'+i,'回放')+action('write'+i,'导出'))).join('')
   const names=['单机迎击','双机合围','三机截击','R8 · 双机极限','R9 · 双机极限','双机协同','极限 · 反咬','编队 · 3 对 3','极限 · 回锋']
   const cards=(idx:number[])=>bar(idx.map(i=>action('demo'+i,names[i])).join(''))
   modal('library','<h2>战斗录像</h2>'+bar(action('import','导入 .raid.json',true)+action('done','返回'))+
     (listRows?'<h3>最近对局</h3>'+listRows:'')+'<h3>精选实战</h3>'+cards([7,6,8,5])+cards([0,1,2])+
     '<details><summary>历史对照</summary>'+cards([3,4])+'</details>')
   saved.forEach(({record},i)=>{click('read'+i,()=>review(record));click('write'+i,()=>download(record))})
   reels.forEach((r,i)=>click('demo'+i,()=>review(r)))
   click('done',()=>modal());click('import',()=>$('open').click())
   return
 }
 modal('library','<h2>战斗录像</h2><p>可回看最近 8 局，也可以导入训练录像。需要长期保存或换电脑时，请导出文件，保留同版游戏。</p>'+
 bar(action('import','打开录像文件',true)+action('done','返回整备'))+
 (eleventh&&reels.length>=8?'<h3>'+(twelfth?'回锋':'破阵')+' · 通用程序实战</h3><p>一份程序独立驾驶两队六架飞机。可跟看任意机位，按 T 接管蓝队。王牌战片段可从受威胁的座位练习规避。</p>'+
   bar(action('demo7','蓝 3 对红 3',true)+action('demo6',twelfth?'极限双机 · 反咬':'极限双机挑战')+
     (twelfth&&reels.length>=9?action('demo8','极限双机 · 回锋'):'')+action('playSlice',twelfth?'矢量回锋':'矢量斜切')+action('playTide','赤潮齐射')):'')+
 (eighth?'<h3>尾追反杀 · 实战片段</h3><p>从追击机跟入，侧面近看余烬的反击。按 T 接管追击机。</p>'+
   bar(action('showCobra',clipName.cobra)+action('showShoulder',clipName.shoulder)+
     (ninth?action('flyCounter','抬头瞬间接管',true):'')):'')+
 (ninth&&reels.length>=5?'<h3>双机极限 · 同开局对照</h3><p>两架逆翎，同一套驾驶程序、同一组挂载。长机吸引余烬，僚机从侧后方用星弦跟射。</p>'+
   bar(action('demo3','R8 · 原版')+action('demo4','R9 · 破局',true)):'')+
 (tenth&&reels.length>=6?'<h3>双机协同示范 · 双向电台</h3><p>双机使用双向战术电台与数据链绕山包抄协同迎战余烬，可直接回看或按 T 接管。</p>'+
   bar(action('demo5','播放双机协同示范',true)):'')+
 (seventh?'<h3>迎头交锋 · 实战片段</h3><p>从被瞄准的飞机看这一炮。按 T 接管，空格暂停，B 显示仪表。</p>'+
   bar(reels.slice(0,3).map((_,i)=>action('pass'+i,['单机迎击','双机掩护','三机突围'][i],i===1)).join('')):'')+
 '<h3>试飞精选 · 内置飞行员实战</h3>'+
 reels.slice(0,3).map((r,i)=>row('<b>'+(ember?['单机迎击','双机合围','三机拦截']:flyby?['第七课 · 四次炮击','双机 · 交叉掩护','三机 · 拦截余烬']:lastClass?['教官与学员','双机拦截','最后一架']:blackSun?['双机突围','王牌单挑','三机绝境']:['双机掩护','三机围攻','极限对决'])[i]+'　#'+r.config.seed+'<br><small>'+difficulty[r.config.boss]+'　'+r.config.team.length+' 对 1　'+(r.ticks/60).toFixed(1)+' 秒</small></b>'+action('demo'+i,'回放'))).join('')+
 (saved.length?'<h3>本机录像</h3>':'')+
 saved.map(({date,record:r},i)=>row('<b>'+(free?arenas[r.config.map??'coast'].name+'　':'')+(r.config.rivals?r.config.team.length+' 对 '+r.config.rivals.length:difficulty[r.config.boss]+' · '+r.config.team.length+' 机')+'　#'+r.config.seed+'<br><small>'+new Date(date).toLocaleString()+'　'+(r.ticks/60).toFixed(1)+' 秒</small></b>'+action('read'+i,'回放')+action('write'+i,'导出'))).join('')+
 '')
 reels.forEach((r,i)=>click('demo'+i,()=>review(r)))
 if(eleventh&&reels.length>=8){
   click('playSlice',()=>previewCut('slice'))
   click('playTide',()=>previewCut('salvo'))
 }
 if(ninth)click('flyCounter',async()=>{
   await previewCut('cobra')
   const c=cam.counter?.[0]
   if(phase!=='film'||!c||c.kind!=='cobra')return
   jump(c.tick)
   take()
 })
 if(eighth){
   click('showCobra',()=>previewCut('cobra'))
   click('showShoulder',()=>previewCut('shoulder'))
 }
 if(seventh)reels.slice(0,3).forEach((r,i)=>click('pass'+i,()=>review(r,true)))
 saved.forEach(({record},i)=>{click('read'+i,()=>review(record));click('write'+i,()=>download(record))})
 click('done',()=>modal());click('import',()=>$('open').click())
}
type Feature='pass'|'counter'|'salvo'|'slice'|'talon'|ClipKind
function previewCut(kind:Feature){
 if(twelfth&&kind!=='counter'){
   const key=kind==='slice'?'hook':kind
   return review(reels[lessons[key].reel],key)
 }
 if(eleventh){
   // In the dual stock reel the last survivor has 8% and no missiles
   // at the pass. Use a viable wing with enough stores to counterattack.
   const entry=kind==='cobra'?6:kind==='slice'?2:5
   return review(reels[entry]??reels[0],kind)
 }
 const fallback=tenth&&(kind==='cobra'||kind==='shoulder')&&reels.length>=6?5:(kind==='pass'?1:0)
 const first=tenth&&(kind==='cobra'||kind==='shoulder')?fallback:Number($('reels').dataset[kind==='pass'?'pass':'counter']??fallback)
 return review(reels[first]??reels[0],kind)
}
async function review(t:Tape,highlight:boolean|Feature=false,automatic?:()=>void){
 const start=performance.now(),request=++lastRequest
 const cancel=()=>{
   if(lastRequest!==request)return
   if(post&&post.tape===t){lastRequest++;returnReport()}
   else home()
 }
 try{
  // The recorder can hand the current local sortie straight to the director.
  // Imports and older sessions must still be checked from beginning to end.
  const local=flight131&&!highlight&&completed?
    (automatic&&primed15?.film.tape===t?primed15.film:rec.playback(t)):undefined
  if(!automatic)primed15=undefined
  initWorld();phase='base'
  if(!local){
    modal('load','<h2>正在校验录像</h2><p id="loadText">重建飞行状态和镜头索引…</p>'+bar(action('cancel','取消')))
    click('cancel',cancel)
  }
  let p=local??new Projection(t)
  if(review141&&!highlight)p.prepareFinish()
  if(enabled&&p.state.phase)sound.prime()
  let insert:Clip|undefined,practice:{tick:number,seat:number,lead:number}|undefined
  // Featured reels may change between builds. Play only a verified event.
  // A regular replay always opens its own tape, even if it has no counters.
  const lesson=twelfth&&typeof highlight==='string'&&Object.hasOwn(lessons,highlight)?highlight as LessonKind:undefined
  const pool=typeof highlight==='string'?reels.filter(x=>x!==t&&x.config.rules===t.config.rules):[]
  if(local)journal=completed
  else for(;;){
    journal=desk?new Review13(p.state):undefined
    const indexPart=()=>{
      // Inspect contact directions as we verify. Only the graph needs a
      // snapshot each second. Imports still go through the full verifier.
      const stride=journal?.bearings?1:60
      for(let i=0;i<600;i+=stride){
        const done=p.index(stride)
        journal?.bearings?.record(p.state);journal?.board?.record(p.state)
        if(done||p.state.tick%60===0)journal?.sample(p.state)
        if(done)return true
      }
      return false
    }
    while(!indexPart()){
      if(request!==lastRequest)return
      text('loadText','已校验 '+Math.round(100*p.state.tick/t.ticks)+'%')
      await new Promise<void>(done=>setTimeout(done,0))
      if(request!==lastRequest)return
    }
    if(lesson){
      if(t.format!=='AA-R12'||!p.events.some(e=>matchesLesson(e,lessons[lesson])))throw Error('本场没有对应试炼动作')
      break
    }
    if(typeof highlight!=='string')break
    if(highlight==='talon')throw Error('请选择回锋版本的鹞击试炼')
    if(highlight==='salvo'||highlight==='slice'){
      const shot=highlight==='slice'?p.events.find(e=>e.type==='maneuver'&&e.detail==='矢量斜切'):
        p.events.find(e=>e.type==='launch'&&e.weapon==='salvo')
      if(shot){practice={tick:shot.tick,seat:shot.target,lead:highlight==='salvo'?195:133};break}
    }else if(highlight==='pass'){
      if(p.events.some(e=>e.type==='launch'&&e.weapon==='lance'&&e.actor===0))break
    }else{
      insert=selectCut(counterCuts(p.events),highlight)
      if(insert)break
    }
    const fallback=pool.shift()
    if(!fallback){home();announce('本版精选录像里没有这一动作，可打开战斗录像观看全局。');return}
    t=fallback;p=new Projection(t)
  }
  if(!local)journal?.indexed(p.events)
  desk?.reset(p.state,p.events,journal?.story,journal?.bearings?.hits15)
  film=p;phase='film';modal();cam={focus:1,mode:'track',cut:true};autoView=true
  const opened=()=>{
    lastReplay={source:local?'local':'file',openMs:performance.now()-start,first:s.tick}
  }
  if(automatic){
    // Begin on the chosen shot in the same frame. Neither the timeline nor
    // an opening pose should flash over the end of a live battle.
    automatic();opened();return
  }
  if(tenth){
    const ph3=p.events.find(e=>e.type==='phase'&&e.value===3)
    if(ph3){stage3Tick=ph3.tick;stage3Source=t}
  }
  $('cues').replaceChildren()
  const chapters=$<HTMLSelectElement>('chapters')
  chapters.replaceChildren(new Option('跳转事件',''))
  const counters=eighth?counterCuts(p.events):[]
  for(const c of counters){
    const op=new Option(clipName[c.kind]+'　'+clock(c.tick)+'　'+role(c.seat),'counter-'+c.tick)
    op.dataset.seat=String(c.seat)
    chapters.add(op)
  }
  const passes=p.events.filter(e=>e.type==='launch'&&e.weapon==='lance'&&e.actor===0)
  if(seventh)for(const e of passes){
    const op=new Option('迎头交锋　'+clock(e.tick)+'　'+role(e.target),'pass-'+e.tick)
    op.dataset.seat=String(e.target);chapters.add(op)
  }
  let burst=-Infinity,lastCall=-Infinity,lastOrder=-Infinity
  for(const event of p.events)if(['kill','launch','maneuver','crash','order','warning','module','phase','burst','radio','flank'].includes(event.type)){
    if(since(t.config.rules,11)){
      if(event.type==='radio'){
        if(event.tick-lastCall<180||event.weapon==='engage'||event.weapon==='clear'||event.weapon==='regroup')continue
        lastCall=event.tick
      }
      if(event.type==='order'){
        if(event.tick-lastOrder<102)continue
        lastOrder=event.tick
      }
    }
    if(event.type==='burst'){
      const grouped=event.tick-burst<90;burst=event.tick
      if(grouped)continue
    }
    const cue=document.createElement('i');cue.style.left=(100*event.tick/t.ticks)+'%';cue.dataset.kind=event.type;cue.title=caption(p.state,event);$('cues').append(cue)
    if(!counters.some(c=>c.tick===event.tick&&event.detail===clipName[c.kind]))
      chapters.add(new Option(clock(event.tick)+'　'+caption(p.state,event),String(event.tick)))
  }
  seek.max=String(t.ticks)
  const final=p.events.find(e=>e.type==='phase'&&e.value===3)?.tick??0
  const encounter=highlight&&passes.length?(passes.find(e=>e.tick>=final&&e.target===1)??passes.find(e=>e.tick>=final)??passes[0]):undefined
  if(lesson){drill={kind:lesson,source:p};runLesson(false)}
  else if(practice)passView(practice.tick,practice.seat,practice.lead)
  else if(insert)counterView(insert)
  else if(encounter)passView(encounter.tick,encounter.target)
  else jump(0,false,true)
  opened()
 }catch(e){cancel();announce('无法回放 · '+(e instanceof Error?e.message:'录像无效'),4800)}
}
function jump(t:number,clip=false,play=false){
 if(!film)return
 if(!clip)desk?.stop()
 rideUntil=-1
 filmEnd=-1
 sound.mute();view.reset();hud.reset()
 s=film.seek(t,v=>{view.effects(v,flight131);hud.events(v,cam.focus)})
 while(hud.theater.consumeCue()){}
 if(wargame15&&s.network&&autoView&&!clip)cam=nextLens13(s,cam.focus,'track')
 autoCut=0;cam.cut=true;cam.outro=s.winner?1.2:0
 paused=!play;last=performance.now();interfaceState()
}
function runLesson(fly:boolean){
 if(!drill)return
 const {kind,source}=drill,l=lessons[kind]
 if(drill.attempt?.finished)drill.prior=drill.attempt
 delete drill.attempt;delete drill.pendingAudio
 const third=source.events.find(e=>e.type==='phase'&&e.value===3)
 stage3Tick=third?.tick??-1;stage3Source=third?source.tape:undefined
 staged=false;phase='film';film=source;control=-1;modal();human.clear();unlock()
 autoView=false;hidden=false;cinema=true;pendingSeek=-1;autoCut=0;speed=1
 $<HTMLSelectElement>('speed').value='1'
 text('exerciseTitle',l.detail+'　/　'+role(l.seat)+(fly?'　·　已暂停':''))
 text('exerciseTip',port?(fly?'等待接管':'实战回放')+'　·　'+(source.tape.config.team.length===1?'单机':source.tape.config.team.length===2?'双机':'三机'):l.tip)
 const clip=counterCuts(source.events).find(c=>c.tick===l.at&&c.kind===kind)
 cam={focus:l.seat,mode:clip?'track':'chase',cut:true}
 if(clip)cam.counter=coverage(source,clip)
 jump(fly?lessonControl(kind,source.events):lessonStart(kind))
 paused=false;acc=0;last=performance.now()
 if(enabled)sound.wake()
 interfaceState()
 if(fly)take(true)
}
function startLesson(){
 if(!staged)return
 staged=false;paused=false;last=performance.now();acc=0
 wakeFlight()
 human.clear();human.enter(s.p[control]);lock();interfaceState()
}
function passView(tick:number,seat:number,lead=246){
 autoView=false;hidden=false;cinema=lead===246
 cam={focus:seat,mode:'chase',cut:true}
 jump(Math.max(0,tick-lead))
 paused=false;acc=0;last=performance.now()
 if(enabled)sound.wake()
 interfaceState()
 if(tenth)announce('实战回放',3600)
}
function counterView(c:Clip){
 if(!film)return
 autoView=false;hidden=false;cinema=true
 cam={focus:c.seat,mode:'track',cut:true}
 const shots=coverage(film,c)
 jump(c.inPoint);cam.counter=shots
 paused=false;acc=0;last=performance.now()
 if(enabled)sound.wake()
 interfaceState()
 if(tenth)announce('实战回放',3600)
}
function toggleCinema(){
 if(!seventh||flying()||!playing())return
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
 cinema=!cinema;hidden=false;hud.clear();interfaceState()
}
function cycle(){
 if(flying())return
 desk?.stop()
 delete cam.counter
 if(wargame15){delete cam.projectile;delete cam.partner}
 if(autoView){autoView=false;cam.mode='chase'}
 else if(cam.mode===(s.phase?'portrait':'missile')){autoView=true;autoCut=0;cam.mode='track'}
 else cam.mode=cam.mode==='missile'?'portrait':modes[modes.indexOf(cam.mode)+1]
 cam.cut=true;interfaceState()
}
function nextFocus(){
 if(flying())return
 desk?.stop()
 delete cam.counter
 if(wargame15){delete cam.projectile;delete cam.partner}
 autoView=false;cam.focus=(cam.focus+1)%s.p.length;cam.cut=true
 if(cam.mode==='wide'||cam.mode==='missile')cam.mode='track'
 hud.reset();interfaceState()
}
function callWing(kind:'evade'|'engage'){
 if(!flying()||!since(s.config.rules,11))return
 if(!members(control).some(i=>i!==control&&s.p[i].life)){
   announce('当前没有存活队友',1050);return
 }
 if(s.requests){
   pendingRequest=kind==='evade'?'help':'focus'
   return
 }
 const id=s.network?manualTarget??contactId(s.config,s.target[control]):0
 const a=s.p[control],target=id===0?1:id-2
 pendingRadio={intent:kind,tag:kind==='evade'?'我被咬住，请掩护':s.network?'集火'+(s.sides![control]?'红 ':'蓝 ')+target:'集火余烬',
   data:[id,0,Math.ceil(a.life),a.rockets]}
 announce('电台 · '+pendingRadio.tag,1250)
}
function send(order:Order){
 if(members(control).length<2)return
 if(!canOrder()){announce('只有长机可以发出指令');return}
 human.order=order
 if((s.network?s.network.orders[s.sides![control]]:s.order)===order)announce('保持 · '+orders[order],1200)
}
function photo13(ink:boolean){
  if(finale){view.draw(finale.sample.state,finale.sample.camera,0);ink=false}
  else view.draw(s,cam,0)
  if(ink)hud.draw(s,cam,view.camera,human,flying(),phase==='film',view.relief)
  savePhoto13(canvas,ink?overlay.canvas:undefined,'苍穹竞技场-'+s.config.seed+'-'+s.tick,announce)
}
function speedChange(){
 const select=$<HTMLSelectElement>('speed')
 const value=+select.value
 if(!desk?.retime(value))desk?.stop()
 setRate(value);select.blur();acc=0;interfaceState()
 if(speed>2)sound.mute()
}
function toggle(){
 hidden=!hidden;interfaceState();hud.clear()
}
let lastMenu=-Infinity
function scheduleRender(){if(!port)requestAnimationFrame(render)}
function render(now:number){
 view.reviewing15=wargame15&&phase==='film'&&!!s.network
 syncMusic()
 if(targetPress.active)targetAction(targetPress.poll(performance.now()))
 if(orbit)view.liveCursor=flying()&&!human.expert&&human.sky?.enabled?human.pilot.displayCursor(s.p[control]):undefined
 if(equipment?.active||pilotBench?.active){scheduleRender();return}
 if(stepped&&!finale&&!screenDirty&&phase!=='outro'&&filmEnd<0&&pendingSeek<0){scheduleRender();return}
 if(phase==='film'&&filmEnd>=0){
   cam.outro=Math.max(0,Math.min(3.1,(now-filmEnd)/1000))
   if(cam.outro>=3.1)filmEnd=-1
   screenDirty=true
 }
 if(!screenDirty&&pendingSeek<0&&(paused||dialog||phase==='base'&&now-lastMenu<32)){
   scheduleRender();return
 }
 if(phase==='base')lastMenu=now
 const dt=Math.max(0,Math.min(.15,(now-last)/1000));last=now
 if(pendingSeek>=0){jump(pendingSeek);pendingSeek=-1}
 if(opening>=0){
   if(!params.has('holdIntro')||!automated)opening+=dt
   const introMax=twelfth&&s.p[0].drive?3.5:5.2
   if(opening<introMax){
     view.draw(pass(s,opening),{focus:0,mode:'portrait',shotTime:opening,cut:true,outro:opening},dt)
     hud.clear();titles(overlay,opening,!!s.p[0].duel,!!s.p[0].relic,s)
     scheduleRender();return
   }
   startFlight()
 }else if(finale){
   if(!paused&&!dialog&&!document.hidden&&!(stepped&&params.has('holdFinish'))){
     if(finale.complete)desk?.finishClassic()
     else{
       finale.advance(dt*speed)
       while(finale&&s.tick<finale.tick&&!s.winner&&!paused)step()
     }
   }
 }else if(playing()&&!paused&&!stepped){
   acc+=dt*speed*60
   while(acc>=1&&playing()&&!paused){acc--;step();if(desk?.advancing){desk.advance();break}}
 }
 if(phase==='outro'){
   const finale=twelfth&&!!s.p[0].drive
   const r10WinSlow=tenth&&s.winner==='team'&&cam.impact15===undefined
   const hold=finale?(s.winner==='team'?4.2:4.0):r10WinSlow?3.6:s.p[0].duel?3.14:s.phase?3:2
   const elapsed=Math.max(0,(now-endAt)/1000)
   cam.outro=r10WinSlow?(elapsed<=1.4?elapsed*.28:.392+(elapsed-1.4)):Math.min(hold,elapsed)
   const impact=cam.impact15!==undefined
   if(impact&&post&&elapsed>.1&&!primed15){
     const copy=rec.playback(post.tape)
     if(copy)primed15={film:copy,clock:FinishClock141.open(copy,manualStart?post.seat:-1)}
   }
   if(post&&s.network&&(impact?elapsed>=impactHold15:review141||elapsed>=(flight131?.58:1.05)))void autoEnding()
   else if(elapsed>=hold)result()
 }
 if(flying()&&!paused){
   human.pilot.center(dt,human.expert)
   cam.look=human.pilot.viewAngles(s.p[control]);cam.zoom=human.pilot.keys.has('zoom')
   if(blackSun){
     const foe=s.p[s.target[control]],pilot=s.p[control]
     const track=followTarget&&(!flight131||!human.pilot.keys.has('look'))&&foe?.life&&inSight(pilot,{...foe,clouded:pilot.clouded})
     const mode=track?'track':'chase'
     if(cam.mode!==mode){
       cam.mode=mode;cam.cut=true
       if(tenth&&mode==='chase')cam.cockpitView=cockpitView
     }
   }
 }
 if((!paused&&!dialog||screenDirty)&&phase!=='result'){
   view.deckInset15=wargame15&&s.network&&innerHeight<580&&playing()&&!flying()&&!hidden&&!desk?.automatic&&!cinema?
     $('deck').offsetHeight:0
   cam.optic=!!s.p[0].relic&&optical&&!hidden&&flying()
   if(finale){
     const sample=finale.sample
     view.draw(sample.state,sample.camera,paused||dialog?0:dt)
   }else view.draw(s,cam,paused||dialog?0:dt)
   if(flying()&&!paused&&human.sky){
     const a=s.p[control],visible=cam.mode==='chase'&&!hidden&&!human.expert&&Math.hypot(...(cam.look??[0,0]))<=.12
     const mark=visible?skyMark(view.camera,a,human.pilot.displayCursor(a),innerWidth,innerHeight):undefined
     trace?.frame(s.tick,a,human.sky,cam.mode==='chase'?cockpitView:cam.mode,mark,!!mouse?.locked,human.sensitivity)
   }
   cam.cut=false
 }
 syncDesk()
 if(!hidden&&playing()){
   if(finale||cinema||desk?.automatic){
     hud.clear()
     if(drill&&film){
       const {kind}=drill,first=lessonStart(kind),end=lessonEnd(kind)
       $('lessonBar').style.transform='scaleX('+Math.max(0,Math.min(1,(s.tick-first)/(end-first)))+')'
       const me=cam.focus,r=s.p[0].arsenal
       if(kind==='talon')gunCue(overlay,s,me,view.camera,false)
       if(kind==='salvo')tideAlert(overlay,s,me)
       if(kind==='pass'&&r?.kind==='lance'&&r.target===me)
         railCue(overlay,s,me,Math.PI*.5,matchMedia('(pointer:coarse)').matches,Math.max(148,innerHeight*.25))
     }
     if(!finale&&!desk?.automatic)transmission(overlay,s.requests?{...s,comms:undefined}:s,innerHeight-(paused?164:Math.max(44,innerHeight*.096)),false,undefined,hud.theater.state(s,cam.outro??0))
   }else hud.draw(s,cam,view.camera,human,flying(),phase==='film',view.relief)
   if(!flying()){
     seek.value=String(s.tick)
     text('position',clock(s.tick)+' / '+clock(film?.tape.ticks??s.config.limit)+'　 ·　'+(film?'回放':'实况')+'　#'+s.config.seed+'　'+(s.winner?s.reason:''))
     text('trackLabel',(autoView?'导播 · ':'')+names[cam.mode]+'　'+nameOf(s,cam.focus))
   }
 }else{
   hud.clear()
   if(phase==='outro'&&!hidden){
     if(!hud.drawOutroOverlay(s,cam.outro??0))transmission(overlay,s.requests?{...s,comms:undefined}:s,innerHeight*.82,true)
   }
 }
 screenDirty=false;scheduleRender()
}

function cycleEnemy(){
 if(!flying()||!s.network)return
 const alive=s.p.flatMap((a,i)=>s.sides![i]!==s.sides![control]&&a.life?[i]:[])
 if(!alive.length||free&&opponentsOf(control).length===1)return
 const selected=flight131&&manualTarget!==undefined?alive.find(i=>contactId(s.config,i)===manualTarget):undefined
 const next=alive[(alive.indexOf(selected??s.target[control])+1)%alive.length]
 manualTarget=contactId(s.config,next)
 announce((flight131?'目标　':'跟踪 ')+(s.requests?unit14(s,next):tag(s,next)),1100)
}
if(eleventh){
 const menu=document.createElement('div')
 menu.id='modes11';menu.className='tabs'
 menu.innerHTML='<button id="modeRaid">王牌战</button><button id="modeBattle">编队对战</button>'
 if(hub)menu.append(menu.querySelector('#modeRaid')!)
 $('raidPrep').querySelector('.small')!.replaceWith(menu)
 $('team').parentElement!.querySelector('b')!.id='blueTeamTitle'
 const red=document.createElement('div')
 red.id='redGroup';red.hidden=true
 red.innerHTML='<div class="row"><b>红队 · 对手</b><div class="tabs" id="redTeam"><button>单机</button><button>双机</button><button>三机</button></div></div><div id="redLoadouts"></div>'
 $('loadouts').after(red)
 buttons('#redTeam button').forEach((b,i)=>b.onclick=()=>{redCount=i+1;preview=0;roster()})
 click('modeBattle',()=>{if(hub)hub.active=false;battle=true;preview=1;roster()})
 click('modeRaid',()=>{if(hub)hub.active=false;battle=false;preview=0;roster()})
 if(hub){
   hub.active=params.get('mode')==='classic'
   if(hub.active||battle)preview=1
   hub.mount(()=>{hub.active=true;battle=false;preview=1;roster()},()=>kits[0],()=>{
     modal('sky','<div class="small yellow">R12.1　/　键鼠驾驶</div><h2>鼠标飞控</h2>'+
       row('灵敏度<input aria-label="鼠标灵敏度" type="range" id="sens" min=".4" max="2" step=".1">')+hub.pauseMarkup()+
       '<p>白圈是你要飞去的方向。小幅移动可跟瞄，大幅向任意方向拉，视线会跟到后半球。白圈边的尖角指向机头，炮弹从机头方向打出。</p>'+
       '<p>中键回中，按住 C 只看不转，V 切换视角。低空辅助关掉后要自己避山。飞出边界仍会自动返航。</p>'+
       '<p>原始输入在下次锁定时生效。取消环视指向可切回原来手感。经典飞行和当前机库通用这些设置。</p>'+
       bar(action('done','返回整备',true)))
     hub.bind();click('done',()=>modal())
   })
 }
 const change=document.createElement('button')
 change.id='pickEnemy';change.textContent=flight131?'换目标':'Y 换目标';$('flightButtons').append(change)
 if(flight131){
   change.style.touchAction='none'
   change.onpointerdown=e=>{
     if(e.isPrimary&&!e.button&&targetPress.down('TargetButton','TargetButton',performance.now()))change.setPointerCapture(e.pointerId)
   }
   change.onpointerup=e=>{if(e.isPrimary&&e.button===0)targetUp('TargetButton')}
   change.onpointercancel=()=>targetPress.reset()
   change.onclick=e=>{if(!e.detail)cycleEnemy()}
   change.oncontextmenu=e=>e.preventDefault()
 }else change.onclick=cycleEnemy
}
let bossCount=count
if(unifiedBattle&&port){
  try{
    const size=Number(localStorage.getItem('aa1.r13.aceSize'))
    if([1,2,3].includes(size))bossCount=size
  }catch{}
  const refresh=()=>{
    count=free!.options.blue;redCount=free!.options.red
    preview=worldIndex({team:kits.slice(0,count)} as RaidConfig,free!.options.seat)
    roster()
  }
  const launch=(id:Opponent)=>{
    pilotBench!.challenger=id
    challengeRun=id
    go(true,free!.configure(config(),true,id))
  }
  if(!practice15)port.records=library
  port.challengeFromLobby=launch
  hud.layers=readLayers13()
  $('save').insertAdjacentHTML('beforebegin','<button id="layersButton13">界面</button><button id="analysis13" hidden>战报</button>')
  click('layersButton13',()=>{
    const held=paused
    paused=true;sound.mute();interfaceState()
    controls13(port.root,hud,()=>{
      if(!playing())return
      paused=held;last=performance.now()
      if(!held&&enabled)sound.wake()
      interfaceState()
    },toggle,photo13)
  })
  click('analysis13',()=>reportScreen())
  free=new FreeRoom(port,equipment!,redEquipment!,pilotBench!,{refresh,launch,notice:announce})
  $('redTeam').parentElement!.querySelector('b')!.textContent='红队'
  $('modes11').remove()
}
click('pilot',()=>go(true,config(true)));click('auto',()=>go(false,config(false)))
if(blackSun)buttons('#team button').forEach((b,i)=>b.onclick=()=>{count=i+1;if(!battle){bossCount=count;if(free)try{localStorage.setItem('aa1.r13.aceSize',String(count))}catch{}};preview=battle?1:0;roster()})
else click('size',()=>{count=count===2?3:2;roster()})
click('shuffle',()=>{seed.value=String(randomSeed());hangar()})
seed.onchange=hangar
buttons('#difficulties button').forEach((b,j)=>b.onclick=()=>{preview=0;boss=bosses[j];hangar()})
if(lastClass&&!practice15)click('dossier',()=>{
  const brief='<div class="archive returnCard"><div class="code">XF-01　 /　 云岬群岛</div><h2>最后一课</h2>'+
    '<p>第一代无人机跟着余烬的飞行记录学会了空战。今天，退役教官驾驶改装截击机，闯进了苍穹杯决赛。</p>'+
    '<blockquote>“今天换你来教我。你会怎么接下一招？”</blockquote>'+
    '<p>限时 240 秒。击落余烬，编队至少一架生还。</p>'+
    '<h3>Ⅰ　高速交会</h3><p>斜掠突进　 /　 短时推力爆发，横切航线。</p>'+
    '<h3>Ⅱ　近距缠斗</h3><p>矢量回锋　 /　 机头先于航迹转向。鹞击预转后短扫。</p>'+
    '<h3>Ⅲ　迎头截击</h3><p>贯星电磁炮　 /　 锁线、开火、散热。</p>'+
    '<p>雷达、喷口与尾舵可受损。心率为剧情演出，过载来自飞行模拟。</p></div>'
  modal('archive',(port?brief:archiveCard)+bar(action('done','返回整备',true)))
  click('done',()=>modal())
})
if(eclipse)click('mix',()=>mix())
click('sound',toggleAudio);click('mute',toggleAudio);click('fullscreen',fullscreen)
click('library',practice15?()=>$('open').click():library);click('help',()=>help());click('pause',pause)
click('view',()=>tenth&&flying()?cyclePilotView():cycle());click('cam',cycle);click('focus',nextFocus);if(!practice15)click('take',take)
if(seventh){
  click('cinema',toggleCinema)
  if(!practice15&&tenth){
    if(twelfth){
      const box=document.createElement('aside')
      box.id='exercise12';box.hidden=true
      box.innerHTML='<div class="lessonBody"><div><b id="exerciseTitle"></b><p id="exerciseTip"></p></div>'+
        '<div class="choice"><button id="replay12">重看</button><button id="fly12">从头接管</button><button id="leave12">返回</button></div></div><i id="lessonBar"></i>'
      $('battle').append(box)
      $('fly12').title='从动作起点接管'
      click('replay12',()=>runLesson(false));click('fly12',()=>staged?startLesson():runLesson(true));click('leave12',home)
    }
    const strip=document.createElement('div')
    strip.id='previewCuts'
    const mk=(id:string,label:string,tip:string)=>{
      const b=document.createElement('button');b.id=id;b.textContent=label;b.title=tip;return b
    }
    const b1=mk('trialCobra','▶ 试炼Ⅰ·反咬','眼镜蛇反咬实战切片，按 T 立即接管')
    const b2=mk('trialShoulder','▶ 试炼Ⅱ·越肩','越肩霜刃冷弹射实战切片，按 T 立即接管')
    const b3=mk('trialLance','▶ 试炼Ⅲ·贯星','第三幕贯星迎头截击实战切片，按 T 立即接管')
    if(eleventh){
      b1.textContent='反咬';b2.textContent='越肩';b3.textContent='贯星'
      const slice=mk('trialSlice','斜切','从追兵位置看矢量斜切，按 T 接管')
      const tide=mk('trialSalvo','赤潮','开舱前切到受威胁席，按 T 接管后转向规避')
      slice.onclick=()=>previewCut('slice');tide.onclick=()=>previewCut('salvo')
      const name=document.createElement('b');name.textContent='试炼'
      if(twelfth){
        strip.classList.add('return12')
        const burst=mk('trialSurge','突进',lessons.surge.tip),gun=mk('trialTalon','鹞击',lessons.talon.tip)
        slice.textContent='回锋';slice.title=lessons.hook.tip
        burst.onclick=()=>previewCut('surge');gun.onclick=()=>previewCut('talon')
        strip.append(name,burst,slice,gun,b1,b2,tide,b3)
      }else strip.append(name,b1,slice,b2,tide,b3)
    }else strip.append(b1,b2,b3)
    if(port)for(const item of strip.querySelectorAll('button'))item.removeAttribute('title')
    $('feature').replaceWith(strip)
    click('trialCobra',()=>previewCut('cobra'))
    click('trialShoulder',()=>previewCut('shoulder'))
    click('trialLance',()=>previewCut('pass'))
  }else if(!practice15&&eighth){
    const strip=document.createElement('div'),counter=document.createElement('button')
    strip.id='previewCuts';counter.id='counter'
    counter.textContent='▶　尾追反杀';counter.title='眼镜蛇反咬或越肩霜刃，按 T 接管追击机'
    const feature=$('feature')
    feature.textContent='▶　迎头交锋';feature.title='贯星迎头截击，按 T 接管被瞄准的飞机'
    feature.replaceWith(strip);strip.append(feature,counter)
    click('counter',()=>previewCut('counter'))
    click('feature',()=>previewCut('pass'))
  }else if(!practice15)click('feature',()=>review(reels[1],true))
}
click('play',pause);click('exit',()=>fromBattle&&post?returnReport():home());click('save',()=>{if(film)download(film.tape)})
click('back',()=>jump(s.tick-300));click('forward',()=>jump(s.tick+300))
$('speed').onchange=speedChange;seek.oninput=()=>{pendingSeek=Number(seek.value)}
$('chapters').onchange=()=>{
 const el=$<HTMLSelectElement>('chapters')
 if(el.value.startsWith('pass-'))passView(Number(el.value.slice(5)),Number(el.selectedOptions[0].dataset.seat))
 else if(el.value.startsWith('counter-')&&film){
   const c=counterCuts(film.events).find(item=>item.tick===Number(el.value.slice(8)))
   if(c)counterView(c)
 }
 else if(el.value)jump(+el.value-120)
 el.selectedIndex=0;el.blur()
}
buttons('#commands button').forEach(b=>b.onclick=()=>send(b.dataset.order as Order))
if(teams14){
 for(const [id,intent] of [['help14','evade'],['focus14','engage']] as const){
   const btn=document.createElement('button')
   btn.id=id;btn.onclick=()=>callWing(intent);$('commands').append(btn)
 }
}
$<HTMLInputElement>('open').onchange=async()=>{
 const input=$<HTMLInputElement>('open'),file=input.files?.[0];input.value=''
 if(!file)return
 if(file.size>32*1024*1024){announce('请选择 32 MB 以内的游戏录像');return}
 try{await review(JSON.parse(await file.text()))}catch{announce('无法读取，请检查录像文件')}
}
window.addEventListener('keydown',e=>{
 if(port&&(!port.active||e.defaultPrevented||root.querySelector('dialog[open]')))return
 if(equipment?.active){equipment.key(e);return}
 if(pilotBench?.active)return
 const k=playing()?controlCode(e.code):e.code
 if(mouse&&['KeyC','KeyX','KeyT','KeyW','KeyS','KeyQ','KeyE'].includes(k)&&!e.repeat)mouse.motion.reset()
 if(e.repeat&&(k==='KeyP'||k==='Escape'))return
 if(desk?.automatic){
   if((k==='Escape'||k==='Space'||review141&&k==='Enter')&&!e.repeat){e.preventDefault();desk.skip()}
   return
 }
 if(dialog){
   if(flight131&&dialog==='pause'&&pauseArrow(e,root))return
   if(k==='Escape'||k==='KeyP'){
     if(dialog==='analysis'){$('done').click();return}
     if(dialog==='pause')resume()
     else if(dialog==='help'||dialog==='mix'||dialog==='archive'||dialog==='sky')$('done').click()
     else if(dialog==='library')modal()
     else if(dialog==='load')$('cancel')?.click()
     else if(dialog==='result')home()
   }
   return
 }
 if(!playing()){
   if(port&&phase==='base'&&k==='Escape'&&!e.repeat)leaveMission()
   return
 }
 if(staged&&!e.repeat){
   if(k==='Space'||k==='Enter'){e.preventDefault();startLesson();return}
   if(['KeyA','KeyD','KeyW','KeyS','KeyQ','KeyE'].includes(k))startLesson()
 }
 if(opening>=0){
   e.preventDefault()
   if(!e.repeat){
     if(k==='Space'||k==='Enter')startFlight()
     if(k==='KeyM')toggleAudio()
     if(k==='Escape'||k==='KeyP')pause()
   }
   return
 }
 if(e.composedPath()[0] instanceof HTMLSelectElement&&k!=='Escape')return
 if(['Tab','Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k))e.preventDefault()
 if(e.repeat)return
 if(k==='KeyP'||k==='Escape'){pause();return}
 if(k==='KeyH'){toggle();return}
 if(k==='KeyB'&&seventh&&!flying()){toggleCinema();return}
 if(k==='KeyM'){toggleAudio();return}
 if(k==='KeyN'){fullscreen();return}
 if(flying()){
   if(teams14){
     const hot=tacticsKeys.indexOf(e.code)
     if(hot>=0){
       if(hot<3)send((['attack','cover','split'] as const)[hot])
       else callWing(hot===3?'evade':'engage')
       return
     }
     if(k===normalKeys.swapPod){operatePod();return}
   }
   if(!teams14&&since(s.config.rules,11)&&(k==='Digit5'||k==='Digit6')){if(free&&members(control).length<2)return;callWing(k==='Digit5'?'evade':'engage');return}
   if(!flight131&&k==='KeyY'&&s.network){cycleEnemy();return}
   if(k==='KeyU'&&s.network){if(free&&opponentsOf(control).length<2)return;manualTarget=undefined;announce('恢复自动选敌',900);return}
   if(lastClass&&!s.network&&k==='KeyI'){optical=!optical;announce(optical?'光电跟踪已开启':'光电跟踪已收起',950);return}
   if(tenth&&k==='KeyV'){cyclePilotView();return}
   if(blackSun&&k==='KeyT'){targetDown(e.code);return}
   if(k==='KeyL'){if(document.pointerLockElement)unlock();else lock();return}
   if(!teams14&&['Digit1','Digit2','Digit3'].includes(k)){send((['attack','cover','split'] as const)[+k.slice(-1)-1]);return}
   human.input(k,true)
   if(k==='KeyX')announce(human.expert?'专家操控':'鼠标指向')
 }else{
   if(k==='Space')pause()
   if(!practice15&&k==='KeyT')take()
   if(k==='KeyC')cycle()
   if(k==='Tab')nextFocus()
   if(film&&(k==='ArrowLeft'||k==='ArrowRight'))jump(s.tick+(k==='ArrowRight'?1:-1))
 }
})
window.addEventListener('keyup',e=>{
 if(port&&!port.active)return
 const k=controlCode(e.code)
 if(k==='KeyT')targetUp(e.code)
 if(mouse&&['KeyC','KeyT','KeyW','KeyS','KeyQ','KeyE'].includes(k))mouse.motion.reset()
 human.input(k,false)
})
if(mouse)canvas.addEventListener('pointermove',e=>{if(mouse.locked)mouse.motion.collect(e)})
const pointerSurface:EventTarget=port?canvas:window
pointerSurface.addEventListener('mousemove',evt=>{
 const e=evt as MouseEvent
 if(port&&!port.active)return
 if(opening<0&&flying()&&!paused&&!dialog&&(mouse?.locked||document.pointerLockElement===canvas||e.composedPath()[0]===canvas)){
   if(mouse&&mouse.locked!==(mouse.state==='locked'))return
   const {dx,dy}=mouse&&(mouse.locked||e.isTrusted)?mouse.motion.read(e):{dx:e.movementX,dy:e.movementY}
   const stretch=!mouse?.locked&&human.sky?.enabled&&!human.expert&&!human.pilot.looking(false)
   const x=stretch?windowAxis(e.clientX,dx,innerWidth,innerHeight):dx
   const y=stretch?windowAxis(e.clientY,dy,innerHeight,innerHeight):dy
   trace?.input(e,x,y)
   human.move(s.p[control],x,y,cockpitView)
 }
})
canvas.addEventListener('pointerdown',()=>{if(free&&hidden&&playing()&&!flying())toggle()})
canvas.addEventListener('mousedown',e=>{
 if(opening>=0){e.preventDefault();startFlight();return}
 if(staged){e.preventDefault();startLesson();return}
 if(!flying()||paused||dialog)return
 e.preventDefault()
 if(!document.pointerLockElement&&e.button===0)lock()
 const k=controlCode('Mouse'+e.button)
 if(teams14&&k===normalKeys.swapPod)operatePod()
 else if(k==='KeyV')cyclePilotView()
 else if(k==='KeyT')targetDown('Mouse'+e.button)
 else human.input(k,true)
})
window.addEventListener('mouseup',e=>{
 if(port&&!port.active)return
 const k=controlCode('Mouse'+e.button)
 if(k==='KeyT')targetUp('Mouse'+e.button)
 human.input(k,false)
})
canvas.addEventListener('contextmenu',e=>e.preventDefault())
canvas.addEventListener('wheel',e=>{if(opening<0&&flying()&&!paused){e.preventDefault();const k=controlCode(e.deltaY<0?'WheelUp':'WheelDown');if(e.deltaY&&(k==='WheelUp'||k==='WheelDown'))human.pilot.wheel(k==='WheelUp'?-1:1)}},{passive:false})
let locked=false
document.addEventListener('pointerlockchange',()=>{
 const current=mouse?.locked??(document.pointerLockElement===canvas)
 if(mouse){if(current&&!flying())unlock();return}
 if(locked&&!current&&flying()&&!paused&&!dialog)pause()
 if(current&&!flying())unlock()
 locked=current
})
if(port)window.addEventListener('gamepaddisconnected',e=>{
 if(port.active&&human.pad.index===e.gamepad.index&&flying()&&!paused&&!dialog)pause()
})
window.addEventListener('blur',()=>{if(flying()&&!paused&&!dialog)pause()})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&playing()&&!paused&&!dialog&&!desk?.automatic)pause()
 if(port?.active)syncMusic()
})
for(const el of buttons('#weapons button')){
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);human.input(el.dataset.key!,true)}
 el.onlostpointercapture=()=>human.input(el.dataset.key!,false)
}
const stick=$('stick')
stick.onpointerdown=e=>stick.setPointerCapture(e.pointerId)
stick.onpointermove=e=>{
 if(!stick.hasPointerCapture(e.pointerId))return
 const b=stick.getBoundingClientRect(),clip=(v:number)=>Math.min(1,Math.max(-1,v))
 human.stick=[clip((e.clientX-b.left-b.width/2)/48),clip((b.top+b.height/2-e.clientY)/48)]
}
stick.onlostpointercapture=()=>human.stick=[0,0]
window.addEventListener('resize',()=>{if(!port||port.active){view.resize();hud.resize();screenDirty=true}})
if(port){
 const back=document.createElement('button')
 back.id='hangarBack';back.textContent='‹　机库';back.onclick=leaveMission
 base.querySelector('header')!.prepend(back)
 const settings=document.createElement('button')
 settings.textContent='设置';settings.id='missionSettings';settings.onclick=port.settings
 $('help').before(settings)
 if(flight131){
   const music=document.createElement('button')
   music.id='fieldMusic';music.textContent='战斗音乐'
   music.onclick=()=>port.flightMenu('sortieMusic',()=>music.focus())
   settings.before(music)
 }
 $('mix').textContent='演出';$('help').textContent='键位'
 $('sound').title='全局声音';$('pilot').textContent='驾驶出击'
 port.refresh=()=>{
   enabled=port.audio();renderAudio()
   const prefs=port.preferences();applyPrefs(prefs)
   human.expert=prefs.expert
   view.steady=prefs.steady;view.ride=prefs.ride
   if(human.sky)human.sky.ride=prefs.steady?0:prefs.ride
   view.haze=prefs.haze;view.mist=prefs.mist
   view.quality=prefs.quality;view.adaptive=prefs.adaptive
   view.budget.reset();sound.setLevels(prefs.levels)
   view.resize();hud.resize();screenDirty=true;last=performance.now()
 }
 const padMenu=new MenuPad()
 port.render=now=>{
   const editor=root.querySelector<HTMLElement>('dialog[open]')
   const menu=editor??(dialog?panel:phase==='base'?base:undefined)
   const key=padMenu.poll(document.hasFocus()&&!document.hidden?standardPad(navigator):undefined,
     menu?editor?.id||dialog||phase:'flight',now)
   if(key==='Start'&&!editor&&(dialog==='pause'||playing()&&!dialog))pause()
   else if(key==='Escape'&&menu){
     if(editor instanceof HTMLDialogElement)editor.close()
     else window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}))
   }else if(menu&&key)navigateRoster(menu,root.activeElement,key)
   if(port.active)render(now)
 }
 port.suspend=()=>{
   port.music(false)
   if(playing()&&!paused&&!dialog)pause()
   sound.mute()
 }
 port.enter=team=>{
   kits[0]={...port.leader()}
   port.refresh!()
   battle=team
   if(free){
     count=team?free.options.blue:bossCount
     redCount=free.options.red
   }
   home();preview=team?1:0;hangar()
   view.resize();hud.resize()
   last=performance.now();back.focus({preventScroll:true})
 }
}
renderAudio();home()
if(ninth)void loadPaints().then(()=>{if(phase==='base'&&!equipment?.active)hangar()})
view.draw(s,cam,0);show('boot',false);scheduleRender()
// The headless acceptance runner uses these only to compare camera-independent
// results and equal-time seeks. No desktop control or audio is involved.
if(automated&&params.has('test'))Object.assign(window,{raidTest:{
 get sight(){
   const a=s.p[control]
   if(!a)return
   const b=s.p[s.target[control]],v=inSight(a,{...b,clouded:a.clouded}),pos=view.camera.position
   const cursor=human.pilot.displayCursor(a)
   return {visible:v,cursor,assist:human.sky?.protect,rejected:mouse?.motion.rejected,lock:mouse?.state,sky:orbital(cursor,a)?skyMark(view.camera,a,cursor,innerWidth,innerHeight):undefined,camera:[pos.x,pos.y,pos.z],optic:cam.optic}
 },
 get classic(){
   if(!finale)return
   const {elapsed,sample,ending}=finale,{plan}=ending
   return {elapsed,cut:sample.cut,renderTick:sample.renderTick,pre:plan.pre,hero:plan.hero,duration:plan.duration,route:!!plan.route,actor:ending.actor,target:ending.target,eye:view.camera.position.toArray()}
 },
 advanceEnd(seconds:number){
   if(!finale||!stepped||seconds<0||seconds>12)return
   const until=finale.elapsed+seconds
   while(!finale.complete&&finale.elapsed<until-1e-7){
     finale.advance(until-finale.elapsed)
     while(s.tick<finale.tick&&!s.winner&&!paused)step()
   }
   screenDirty=true
 },
 get prepared15(){return !!primed15},get lastReplay(){return lastReplay},get issues(){return pilotBench?.runtimeErrors()},get state(){return s},get flow(){return {phase,paused,control,cam,dialog,opening,followTarget,manualTarget,voices:sound.voices,song:sound.song}},
 jump,step(n:number){
   if(finale){
     for(let i=0;i<n&&finale&&!paused;i++){
       if(finale.complete){desk?.finishClassic();break}
       finale.advance(1/60)
       while(s.tick<finale.tick&&!s.winner&&!paused)step()
     }
   }else for(let i=0;i<n&&playing()&&!s.winner;i++){
     step()
     if(desk?.advancing){desk.advance();break}
     if(desk?.tactics&&paused)break
   }
   screenDirty=true
 },
 record(){return rec.finish(s)},review,pose(t:number){if(opening>=0){opening=t;screenDirty=true}},
 frame(t:number,focus:number,mode:CameraMode,clean=true){
   if(!film)return
   autoView=false;hidden=clean
   cam={mode,focus,cut:true};jump(t)
 }
}})

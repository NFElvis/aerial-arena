import {setRange,parseDrill,drillName,drone,type Drill} from './e6/range.ts'
import {gunLine} from './e6/telemetry.ts'
import {sense} from './e6/observe.ts'
import {FilmWindow} from './filmWindow.ts'
import {LandscapeMode} from './landscape.ts'
import {touchFlight} from './touchFlight.ts'
import {crossExposure,endPortrait} from './endPortrait.ts'
import {readyIn} from './armament.ts'
import {fleet,jetName} from './fleet.ts'
import {broadcastDesk} from './broadcastDesk.ts'
import {booth} from './announcer.ts'
import {advanceCredits,cameraAt,playThrough,type StudioShot} from './airEdit.ts'
import {cupPanel} from './cupPanel.ts'
import type {Reel} from './cupViews.ts'
import type {Moment} from './cupMoments.ts'
import {watchLobby} from './watchLobby.ts'
import type {WatchLine} from './watchRoster.ts'
import {flyingStyles} from './pilotProfile.ts'
import {blindPanel,blindView,drawJet} from './blindTrial.ts'
import {HZ,STEP,BRAIN,setupOf,create,clone,bot,relative,clamp,calls,type Pilot,type Slot,type Match,type Action} from './core.ts'
import {flightFor,practiceStep} from './e8/session.ts'
import * as e6 from './e6/weapons.ts'
import {availableFlap} from './e5/flaps.ts'
import {linkedTestPoint,setTestPoint,type TestPoint} from './e2/entry.ts'
import type {FlightStep} from './flightStep.ts'
import {revision as energyRevision} from './e8/revision.ts'
import {trainingPilot,trainingLevels,trainingKit} from './training.ts'
import {interpolate,replayBetween} from './interpolate.ts'
import {exampleFor} from './legacy.ts'
import {FlightControls} from './controls.ts'
import {SkyDirection,windowAxis} from './skyDirection.ts'
import {practice15,diversity15,balance15,wargame15,review141,teams14,flight131,unifiedBattle,united,mountMissions,missions,type FlightPrefs} from './missionHost.ts'
import {paintShelf} from './localPaint.ts'
import {updateLobby} from './lobby122.ts'
import {mountSchemes,type Launch} from './raid/hangar9.ts'
import {classicPanel} from './skyClassic.ts'
import {SkyTrace} from './skyTrace.ts'
declare const R121_EDITION:boolean
import {reviewBlend} from './chase.ts'
import {inSight} from './sight.ts'
import {FlightPad,padLaunchHint,pads,standardPad} from './gamepad.ts'
import {MenuPad,navigate} from './padMenu.ts'
import {ReviewLook,replayAtTop} from './reviewLook.ts'
import {cameras,endingChoices,linkedView} from './replayTools.ts'
import {reviewMenu} from './reviewMenu.ts'
import {bindingFor,fromSaved,saveBindings,legends,type Binding} from './bindings.ts'
import {keyEditor,updateGuide} from './keyEditor.ts'
import {pointerBank,windowSweep} from './steering.ts'
import {FlightMouse,WindowStart,type LockState} from './mouseLock.ts'
import {flyTour,flightRoute,trackingCue,powerCue,handoffCue,clockCue,diagonalCue,type FlightRoute} from './tour.ts'
import {guns,rangeStatus,kitCapacity,arenaIds,fromLink,matchSetup,missiles,configure,kitName,type Setup} from './catalog.ts'
import {arenas} from './venues.ts'
import {defaultPack,hasPod,nextType,type Special} from './payload.ts'
import {originalKit} from './stores.ts'
import {aircraftStudio} from './hangar.ts'
import {loadout,type Side} from './loadout.ts'
import {arenaPicker,showAirspace} from './arenaPicker.ts'
import {diagramSvg} from './airframeDiagram.ts'
import {inspection,pauseArrow} from './flightMenus.ts'
import {preparation} from './preparation.ts'
import {Parking} from './parking.ts'
import {clipPosition,crossingClip,difficulties,duelOpening,exhibition,exhibitionPilots,playerOpening} from './exhibition.ts'
import {aceLink,callsign,isAce,squad,type AceId} from './aceReplay.ts'
import {aceFrames,recoverPilot,scorebook,recordLine,type Challenge} from './aceMatch.ts'
import type {Opponent} from './challengers.ts'
import {newCourt} from './contestRules.ts'
import {skyCup,isSkyId,skyLabel,skyEntry,halfName,skySetup,type SkyId} from './skyCup.ts'
import {skyBay} from './skyBay.ts'
import {aceBay} from './aceBay.ts'
import {loadPaints,selection} from './localPaint.ts'
import {playerPaint} from './paint.ts'
import {filmOwner,screening} from './inviteFilm.ts'
import {paintNumber} from './acePaint.ts'
import {crew,isOpponent,isCompetitive,cardOwner,challengeSetup,roster} from './challengers.ts'
import {pickOverhead} from './overhead.ts'
import {highlights,practicePoint,type SceneMark} from './chapters.ts'
import {analyseFlight,drawDebrief} from './debrief.ts'
import {View,views} from './view.ts'
import {TargetGesture,type TargetAction} from './targetGesture.ts'
import {ViewHold} from './targetView.ts'
import {Hud,clock} from './hud.ts'
import {reviewInterface,reviewLayers,stepRate} from './reviewInterface.ts'
import {advanceEnding,endingOffset,endingPlan,endingShot,practiceDuration,type Ending} from './duelEnd.ts'
import {director,endingCaption} from './finishStory.ts'
import {closingTime} from './duelHud.ts'
import {Sound} from './sound.ts'
import {mixDefaults,type Group} from './mixer.ts'
import {librarySettings} from './librarySettings.ts'
import {cockpitIndicators,alertLabels as sampleLabels,type AlertCue} from './cockpitAlerts.ts'
import {publicSite} from './publicSite.ts'
import {languagesFor,packIds,savedPack,savedVoice,voiceNames,voicePacks,type SpokenVoice,type VoicePack} from './voicePacks.ts'
import type {AlertStatus} from './cockpitAudio.ts'
import {hasLocalVoice,loadVoiceClips,readVoiceFolder,saveVoiceClips,type VoiceClips} from './localCockpitVoices.ts'
import {Program} from './runtime.ts'
import {contestPanel,courtBuild} from './contestPanel.ts'
import {reviewSortie,type Sortie} from './sortie.ts'

declare const EXAMPLE:string
declare const RIVAL:string
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const show=(id:string,yes=true)=>$(id).hidden=!yes
const btn=(id:string,fn:()=>void)=>$(id).onclick=()=>fn()
const onClass=(name:string,fn:()=>void)=>document.querySelectorAll<HTMLButtonElement>('.'+name).forEach(b=>b.onclick=()=>fn())
const write=(id:string,v:string)=>$(id).textContent=v
const input=(id:string)=>$<HTMLInputElement>(id)
const read=(key:string,defaultValue:string)=>{try{return localStorage.getItem('aa1.'+key)??defaultValue}catch{return defaultValue}}
const save=(key:string,v:string)=>{try{localStorage.setItem('aa1.'+key,v);return true}catch{return false}}
const link=new URLSearchParams(location.search)
const invitation=screening(document.getElementById('inviteFilm')?.dataset)
if(invitation){
  document.title='苍穹竞技场 · '+invitation.heading
  if(!link.has('watch'))link.set('watch','ruling')
  if(!link.has('frame')&&!link.has('at'))link.set('frame',String(invitation.frame))
}
const visitingAce=aceLink(link)
const blind=link.get('blind')==='1'
const landscape=new LandscapeMode(window)
const touch=landscape.mobile
const touchHint='左杆操纵 · 拖屏环视'
document.documentElement.classList.toggle('touchPilot',touch)
if(touch){
  for(const id of ['maneuverLook','springStick'])input(id).closest('p')!.hidden=true
  for(const [value,title,detail] of [
    ['mouse','触控普通','左杆左右转向，上推俯冲、下拉抬头。右手拖屏环视。'],
    ['mouse-expert','触控专家','左杆左右滚转、上下俯仰。底部可单独踩舵，按住回正。']
  ]){
    const label=document.querySelector<HTMLInputElement>('#controlMode input[value="'+value+'"]')!.closest('label')!
    label.querySelector('span')!.firstChild!.textContent=title
    label.querySelector('small')!.textContent=detail
  }
  for(const icon of document.querySelectorAll('#guide use,#helpIn use'))icon.setAttribute('href','#finger')
}
show('touchGuide',touch)
show('mouseGuide',!touch)
const obscured=()=>document.hidden||landscape.blocked
let bindings=fromSaved(read('keys','')),labels=legends(bindings)
const hud=new Hud($<HTMLCanvasElement>('hud'),labels),sound=new Sound()
const pressed=new Map<string,Binding>()
let view:View
let modal='',game=false,loading=false,paused=false,replay=false,manual=false,clean=false
let noticeJob=0,cycle=0
let hideControls=0
let camera=0,focus:Slot=0,speed=1,lastTime=0,accumulator=0,readyAt=-1,calculating=false
let chaseEntry=-Infinity
const flightPad=new FlightPad()
const liveSky=typeof R121_EDITION!=='undefined'&&R121_EDITION?new SkyDirection():undefined
const flightTrace=liveSky?new SkyTrace():undefined
const controls=new FlightControls(liveSky),keyset=controls.keys,dest=controls.cursor
const reviewLook=new ReviewLook()
const observation=new ReviewLook(true),endLook=new ReviewLook(true)
const reviewAngles=[reviewLook,observation,endLook]
const gaze=(s:Match)=>watching()&&camera===8?observation.pose:camera===6&&watching()?reviewLook.pose:controls.viewAngles(s.p[focus])
let endCamera=10
const picker=reviewMenu((kind,id)=>{
  if(kind==='endCam'){
    endCamera=id
    write('endCam',views[id])
    $('finale').classList.toggle('inspect',id===8)
    dirty=true
  }else{
    offAir()
    if(id===2&&camera!==2)lastView=camera
    camera=id
    controls.resetLook()
    show('notice',false);syncBar()
    if(camera===8&&!clean)say('拖动环视　·　滚轮调远近　·　单击回正',2100)
  }
})
let flapToggle=false
let shoot=false,decoy=false,refill=false,tap=false,launchTap=false
let selectedStore:Special|undefined,selectedPod:boolean|undefined
let outro=0,suspendOnStart=false
let ending:Ending|undefined
const touchPad=touch?touchFlight($,controls,{
  driving:()=>!landscape.blocked&&driving(),
  pilot:()=>state.p[focus],
  chase:()=>camera===0,
  expert:()=>manual,
  fire:down=>{shoot=down;if(down)tap=true},
  launch:requestLaunch,decoy:requestDecoy,flaps:requestFlaps,reload:requestReload,
  group:()=>switchEquipment('cycleStore'),pod:()=>switchEquipment('swapPod')
}):undefined
const stick:[number,number]=touchPad?.stick??[0,0]
type Choice=Pilot|'customB'|AceId|SkyId
type Slots=[Choice,Choice]
type RecordGame={simulate:FlightStep,drill?:Drill,testPoint?:TestPoint,frames:Match[],pilots:Slots,seed:number,free:boolean,from:number,source:[string,string],original?:RecordGame,takenAt?:number,crossing?:boolean,
  reel?:Reel,lineup?:WatchLine,official?:Sortie,invited?:boolean,challenge?:Challenge,scored?:boolean,liveries?:[number,number],featured?:Challenge,training?:boolean}
let run:RecordGame,state:Match,at=0,last:RecordGame|undefined
let livePlayer:Slot|null=null
let tour:ReturnType<typeof flyTour>|undefined
let openedLast=false
let beforeReplay:ReturnType<typeof replayOrigin>|undefined
let dirty=true
const transport=$('bar')
hud.review=reviewLayers(read('reviewLayers',''))
const displayMenu=reviewInterface(hud.review,()=>{
  dirty=true
  return save('reviewLayers',JSON.stringify(hud.review))
},wakeControls)
let folded=false,above=false,measureBar=true
const promptArea=$('windowStart')
const measureControls=new ResizeObserver(()=>{measureBar=dirty=true})
measureControls.observe(transport)
measureControls.observe(promptArea)
if(touch)measureControls.observe($('touch'))
function placeBar(){
  const top=camera===6&&watching()&&replayAtTop(reviewLook.angles[1],above)
  if(top!==above){
    above=top
    transport.classList.toggle('raised',top)
    measureBar=true
  }
  // Only remeasure on layout changes, including when playback is paused.
  if(!measureBar)return
  measureBar=false
  displayMenu.place()
  const box=transport.hidden?undefined:transport.getBoundingClientRect()
  hud.barHeight=box?.height??0
  hud.upperBar=above?box:undefined
  hud.prompt=promptArea.hidden?undefined:promptArea.getBoundingClientRect()
  if(touch&&!$('touch').hidden){
    const pad=$('pad').getBoundingClientRect(),throttle=$('touchPower').getBoundingClientRect()
    const topKey=!$('tgroup').hidden?'tgroup':!$('tswap').hidden?'tswap':'touchPower'
    const tools=document.querySelector<HTMLElement>('#play .tools')!.getBoundingClientRect()
    hud.thumbArea={stickX:pad.left+pad.width*.5,stickTop:pad.top,keysLeft:throttle.left,throttleTop:throttle.top,
      keysTop:$(topKey).getBoundingClientRect().top,right:tools.right,toolsBottom:tools.bottom}
  }else hud.thumbArea=undefined
  if(air)$('broadcast').style.setProperty('--transport-inset',(!above&&box?Math.ceil(innerHeight-box.top):0)+'px')
}
const brains:(Program|undefined)[]=[]
const actions:[Action,Action]=[{},{}]
const players=difficulties
const label=(p:Choice)=>isSkyId(p)?skyEntry(p).pilot.name:isAce(p)?callsign(p):p==='customB'?'程序 B':p==='custom'?'程序 A':calls[p]
const challengeName=(id:Challenge)=>isSkyId(id)?skyLabel(id):crew[id].callsign
const bayTitle=()=>run.lineup?'返回 赛事中心':isSkyId(run.featured)?'返回苍穹杯':united?'返回飞行员挑战':'返回王牌挑战'
function names(){
  if(tour)return [tour.title,'']
  if(run.drill)return ['试飞机','无武装靶机']
  if(run.crossing)return ['蓝方试飞','红方试飞']
  if(run.official)return run.official.fixture.players.map(p=>p.callsign)
  if(run.lineup)return run.pilots.map((p,i)=>p==='custom'||p==='customB'?run.lineup!.names[i]:label(p))
  const names=run.pilots.map(label)
  if(names[0]===names[1]&&run.featured)
    return names.map((name,i)=>isOpponent(run.pilots[i])?name:name+'（初代）')
  return names
}
let level=0
let padLevelShown=false
let cuePreview=false
const showCue=()=>cuePreview||input('gunAssist').checked
const buttons=['padInvert','rawMouse','maneuverLook','springStick','toggleView','gunAssist','lowAssist','flightPath','stable','heatHaze','condensation','groundMotion','gEffects','adaptive','fps','audio','centerTour']
const pilotModes=Array.from(document.querySelectorAll<HTMLInputElement>('#controlMode input'))
const savedMode=read('controlMode','')
let controlMode=pilotModes.find(o=>o.value===savedMode)??pilotModes[read('expert','0')==='1'?1:0]
controlMode.checked=true
const prefersPad=()=>controlMode.value.startsWith('pad')
const padMode=()=>flightPad.index>=0
const connectPad=()=>prefersPad()&&flightPad.connect(navigator)
const expertMode=()=>controlMode.value.endsWith('-expert')
input('deadZone').value=read('deadZone','8')
const deadZone=()=>Number(input('deadZone').value)/100
function showDeadZone(){write('deadValue',input('deadZone').value+'%')}
input('deadZone').oninput=showDeadZone
input('deadZone').onchange=()=>{showDeadZone();save('deadZone',input('deadZone').value)}
showDeadZone()
const layoutWarning='检测到手柄，但布局不是标准，可能无法使用。'
function showPadStatus(){
  const available=!!standardPad(navigator)
  show('padOptions',prefersPad())
  const warning=pads(navigator).some(p=>p?.connected&&p.mapping!=='standard')?layoutWarning:''
  write('padStatus',warning+(available?(prefersPad()?'进入游戏前松开按键、扳机并回中。':'手柄可操作菜单。驾驶请先选手柄模式。'):
    prefersPad()?(touch?'暂用触控。':'暂用键鼠。')+'接好标准手柄后按一下按键，再继续飞行。':''))
}
for(const mode of pilotModes)mode.onchange=()=>{
  if(!mode.checked)return
  controlMode=mode
  save('controlMode',controlMode.value)
  manual=expertMode()
  flightPad.clear()
  controls.resetAim()
  showPadStatus()
}
window.addEventListener('gamepadconnected',e=>{
  showPadStatus()
  if(e.gamepad.mapping!=='standard')say(layoutWarning,4500)
  else if(!game&&!modal)say('A 确认 · B 返回 · LB / RB 切页'+(prefersPad()?'':' · 驾驶请在设置中选择手柄'),4500)
})
window.addEventListener('gamepaddisconnected',e=>{
  if(flightPad.index===e.gamepad.index){
    flightPad.clear()
    if(loading)suspendOnStart=true
    else if(driving())pausePilot()
  }
  showPadStatus()
})
const silentVisit=blind||link.get('silent')==='1'
const enabledByDefault=[...(united?[]:['maneuverLook','lowAssist']),'gunAssist','audio','rawMouse','heatHaze','condensation','groundMotion','gEffects','adaptive','flightPath','centerTour']
// A single set of flight rules for every new lobby session. Old links
// and replays choose their own rules when they are explicitly opened.
function lobbySetup():Setup{
  return {...equipment.active(),physics:'realistic'}
}
for(const id of buttons)input(id).checked=read(id,enabledByDefault.includes(id)?'1':'0')==='1'
function mouseOptions(){
  controls.maneuverLook=input('maneuverLook').checked
  controls.springStick=input('springStick').checked
  controls.resetAim()
}
mouseOptions()
// An explicitly silent visit never opens the audio device or changes the
// normal game's saved master switch, even after a settings edit.
if(silentVisit){
  input('audio').checked=false
  input('audio').disabled=true
  for(const el of document.querySelectorAll<HTMLButtonElement>('.sound')){
    el.disabled=true;el.title='静音试玩，正常入口沿用原有声音设置'
  }
}
// Apply the 5% slider steps before the browser rounds the saved value.
if(united&&liveSky)updateLobby(touch)
for(const id of ['quality','sens','ride'])input(id).value=read(id,'1')
if(liveSky&&!united)classicPanel(liveSky,link)
if(united&&liveSky){
  const gain=input('lookGain')
  gain.value=read('lookGain','1')
  const refreshAim=()=>{
    controls.lookSensitivity=+gain.value
    liveSky.protect=input('lowAssist').checked
    for(const id of ['sens','lookGain']){
      const bar=input(id)
      bar.nextElementSibling!.textContent=Math.round(+bar.value*100)+'%'
    }
  }
  gain.oninput=refreshAim
  gain.onchange=()=>save('lookGain',gain.value)
  input('lowAssist').addEventListener('change',refreshAim)
  refreshAim()
}
const hangarMotion=$<HTMLSelectElement>('hangarMotion')
hangarMotion.value=read('hangarMotion','system')
if(!hangarMotion.value)hangarMotion.value='system'
function refreshRide(){
  const gain=Number(input('ride').value)
  $('rideValue').textContent=Math.round(gain*100)+'%'
  input('ride').disabled=input('stable').checked
  if(view){
    view.ride=gain
    if(liveSky)liveSky.ride=gain
    view.condensation=!blind&&input('condensation').checked
  }
  dirty=true
}
input('ride').oninput=refreshRide
refreshRide()
// A linked quality preview lasts only until the first local quality change.
const linkedQuality=new URLSearchParams(location.search).get('quality')
let previewQuality=/^[012]$/.test(linkedQuality??'')
if(previewQuality)input('quality').value=linkedQuality!
function resize(){
  if(landscape.blocked)return
  measureBar=true
  hud.resize()
  if(view){
    refreshRide()
    view.heatHaze=input('heatHaze').checked
    view.resize(Number(input('quality').value))
  }
  dirty=true
}
const library=librarySettings(sound,read,save)
const announcer=booth(read,save,input('audio'),silentVisit,say)
const packSelect=$<HTMLSelectElement>('alertPack')
const language=$<HTMLSelectElement>('alertLanguage')
let localClips:VoiceClips={}
const hasImportedVoice=(id:SpokenVoice)=>hasLocalVoice(localClips,id)
const availableVoicePacks=():readonly VoicePack[]=>publicSite&&languagesFor('yuuka',hasImportedVoice).length
  ?['standard','yuuka']:packIds
let voicePack=savedPack(read('voicePack','standard'))
const rememberedVoices=new Map<VoicePack,string>(
  (['standard','yuuka'] as const).map(id=>[id,read(voicePacks[id].key,'')])
)
function applyVoicePack(){
  const available=availableVoicePacks()
  voicePack=savedPack(voicePack,available)
  packSelect.closest<HTMLElement>('.row')!.hidden=available.length<2
  packSelect.replaceChildren(...available.map(id=>new Option(
    publicSite&&id==='yuuka'?'优香 2.0（本机）':voicePacks[id].name,id)))
  packSelect.value=voicePack
  const ids=languagesFor(voicePack,hasImportedVoice)
  const voice=savedVoice(voicePack,rememberedVoices.get(voicePack)??'',ids)
  language.replaceChildren()
  for(const id of [...ids,'off'] as const)
    language.add(new Option(voiceNames[id]+(id!=='off'&&hasImportedVoice(id)?'（本机）':''),id))
  language.value=voice
  sound.setVoice(voice)
}
applyVoicePack()
let sample:AlertStatus='idle'
const alertSamples=(Object.keys(sampleLabels) as AlertCue[]).map(cue=>{
  const button=document.createElement('button')
  button.type='button'
  button.setAttribute('aria-label','试听'+sampleLabels[cue])
  button.innerHTML='<svg viewBox="0 0 12 12" aria-hidden="true"><path/></svg>'+sampleLabels[cue]
  button.onclick=()=>{
    if(!input('audio').checked||!input('alertsLevel').valueAsNumber)return
    if(sample===cue)sound.stopPreview()
    else sound.previewAlert(cue)
  }
  $('alertSamples').append(button)
  return {button,cue}
})
function showSamples(){
  const on=input('audio').checked
  const audible=input('alertsLevel').valueAsNumber>0
  for(const {button,cue} of alertSamples){
    button.disabled=!on||!audible
    button.setAttribute('aria-pressed',String(cue===sample))
    button.querySelector('path')!.setAttribute('d',sample===cue?'M1 1h10v10H1z':'M2 0l10 6L2 12z')
  }
  write('alertHint',silentVisit?'本页为静音试玩，无法试听。普通入口保留你的声音设置。':
    !on?'打开声音总开关后可试听。':
    !audible?'告警已静音。在「分项音量」调高座舱告警后可试听。':
    sample==='unavailable'?'浏览器暂时无法播放声音。':sample==='fallback'?'语音加载失败，已保留电子提示音。':
    sample!=='idle'?'正在试听「'+sampleLabels[sample]+'」，再点一次停止。':
    language.value==='off'?'仅保留电子提示音。点上方按钮试听。':'点击试听。驾驶时自动播报，观战和回放时不播报。')
}
sound.alertStatus=state=>{sample=state;showSamples()}
for(const group of Object.keys(mixDefaults) as Group[]){
  const key=group+'Level',slider=input(key)
  const value=Number(read(key,String(mixDefaults[group])))
  slider.valueAsNumber=Number.isFinite(value)?clamp(value,0,100):mixDefaults[group]
  const apply=()=>{
    sound.setMix(group,slider.valueAsNumber)
    write(group+'Percent',slider.value+'%')
    slider.setAttribute('aria-valuetext',slider.value+'%')
  }
  apply()
  slider.oninput=()=>{
    apply()
    if(group==='alerts'){
      if(!slider.valueAsNumber&&sample!=='idle')sound.stopPreview()
      showSamples()
    }
    if(!save(key,slider.value))write('alertHint','设置仅在本页生效。')
  }
}
packSelect.onchange=()=>{
  sound.stopPreview()
  voicePack=savedPack(packSelect.value,availableVoicePacks())
  applyVoicePack()
  sample='idle';showSamples()
  if(!save('voicePack',voicePack))write('alertHint','设置仅在本页生效。')
}
language.onchange=()=>{
  const voice=savedVoice(voicePack,language.value,languagesFor(voicePack,hasImportedVoice))
  rememberedVoices.set(voicePack,voice)
  sound.setVoice(voice)
  sample='idle';showSamples()
  if(!save(voicePacks[voicePack].key,voice))write('alertHint','设置仅在本页生效。')
}
if(publicSite){
  const row=document.createElement('div'),status=document.createElement('p')
  row.id='voiceImport';status.id='voiceImportHint'
  const picker=document.createElement('input')
  picker.type='file';picker.multiple=true;picker.hidden=true
  picker.setAttribute('webkitdirectory','')
  picker.accept='.mp3,audio/mpeg'
  const add=document.createElement('button'),remove=document.createElement('button')
  add.type=remove.type='button'
  add.textContent='导入本机告警'
  remove.textContent='移除本机告警'
  remove.hidden=true
  status.setAttribute('role','status')
  status.textContent='选择有权使用的 cockpit-voice 文件夹。录音只存本浏览器，不上传。'
  row.append(add,remove,picker)
  $('alertHint').after(row,status)
  const applyLocal=(clips:VoiceClips,restore=false)=>{
    if(!Object.keys(clips).length&&!Object.keys(localClips).length)return
    localClips=clips
    sound.setLocalVoice(clips)
    if(restore)voicePack=savedPack(read('voicePack','standard'),availableVoicePacks())
    applyVoicePack()
    sample='idle';showSamples()
    remove.hidden=!Object.keys(clips).length
  }
  const busy=(value:boolean)=>{add.disabled=value;remove.disabled=value}
  add.onclick=()=>picker.click()
  picker.onchange=async()=>{
    const files=Array.from(picker.files??[])
    picker.value=''
    if(!files.length)return
    busy(true)
    try{
      const decoder=new OfflineAudioContext(1,1,22050)
      const clips=await readVoiceFolder(files,async bytes=>{
        try{
          const audio=await decoder.decodeAudioData(bytes)
          return audio.numberOfChannels<=2&&audio.duration>=.05&&audio.duration<=6
        }catch{return false}
      })
      await saveVoiceClips({...localClips,...clips})
      applyLocal({...localClips,...clips})
      status.textContent='已导入 '+Object.keys(clips).length+' 种语言。请在上方选择告警语言。'
    }catch(err){
      status.textContent=err instanceof Error?err.message:'无法保存本机告警。录音未更改。'
    }finally{busy(false)}
  }
  remove.onclick=async()=>{
    busy(true)
    try{
      await saveVoiceClips({})
      applyLocal({})
      status.textContent='已移除本机告警，恢复内置声音。'
    }catch{status.textContent='暂时无法移除本机告警。'}
    finally{busy(false)}
  }
  busy(true)
  void loadVoiceClips().then(clips=>applyLocal(clips,true))
    .catch(()=>{status.textContent='浏览器拒绝存储权限，暂时无法导入本机告警。'})
    .finally(()=>busy(false))
}
function showSound(){
  const on=input('audio').checked
  if(!on)announcer.stop()
  announcer.refresh()
  document.querySelectorAll('.sound use').forEach(x=>x.setAttribute('href',on?'#sound':'#mute'))
  if(ending||modal==='finish')syncEndMusic()
  else if(!on)sound.mute()
  showSamples()
  if(!game)syncLobbyMusic()
  library.refresh()
}
function changeSettings(){
  dirty=true
  for(const id of buttons)if(!silentVisit||id!=='audio')save(id,input(id).checked?'1':'0')
  if(!previewQuality)save('quality',input('quality').value)
  save('hangarMotion',hangarMotion.value)
  save('sens',input('sens').value)
  save('ride',input('ride').value);refreshRide()
  showSound()
}
showSound()
for(const id of [...buttons,'quality','sens','ride','hangarMotion'])input(id).onchange=()=>{
  if(id==='quality')previewQuality=false
  if(id==='quality'||id==='adaptive')applyHangarQuality()
  if(id==='centerTour'||id==='hangarMotion')applyHangarCamera()
  changeSettings()
  if(id==='quality'||id==='heatHaze'||id==='adaptive')resize()
  if(id==='gunAssist')cuePreview=false
  if(id==='maneuverLook'||id==='springStick')mouseOptions()
  if(id==='audio'&&input('audio').checked&&canWakeEndAudio())sound.kick()
}
const toggleAudio=()=>{
  if(silentVisit)return
  input('audio').checked=!input('audio').checked;changeSettings()
  if(input('audio').checked&&canWakeEndAudio()){sound.kick();sound.click()}
}
onClass('sound',toggleAudio)
function say(msg:string,ms=1950){
  $('notice').classList.toggle('touchLaunch',msg===touchHint)
  $('notice').classList.toggle('padLaunch',msg===padLaunchHint)
  clearTimeout(noticeJob);write('notice',msg);show('notice')
  noticeJob=window.setTimeout(()=>show('notice',false),ms)
}
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(landscape.canLock){
      if(!await landscape.request(true))say('浏览器未能锁定方向，请保持横屏')
    }
    else await document.documentElement.requestFullscreen()
  }catch{say(touch?'当前浏览器未开放全屏，请保持横屏':'当前浏览器未开放全屏，请使用 F11')}
}
btn('full',fullscreen)
$('skyCupBtn').hidden=!skyCup
const modes=Array.from(document.querySelectorAll<HTMLButtonElement>('.launchList button:not([hidden])'))
let chosen=modes[0]
function highlightMode(next:HTMLButtonElement){
  if(chosen===next)return
  chosen.removeAttribute('aria-current')
  chosen=next
  write('homeDetail',next.dataset.detail??'')
  chosen.setAttribute('aria-current','true')
}
for(const mode of modes){
  mode.onpointermove=e=>{if(e.pointerType==='mouse')highlightMode(mode)}
  mode.onfocus=()=>highlightMode(mode)
  mode.addEventListener('click',()=>highlightMode(mode))
}
btn('confirmMenu',()=>chosen.click())
function pick(i:number){
  level=i
  players.forEach((key,index)=>$(key).setAttribute('aria-pressed',String(level===index)))
  const tier=trainingLevels[players[i]]
  write('trainingName',tier.name)
  write('trainingMode',tier.label)
  write('trainingKit','对手 · '+tier.armament)
  write('launchLabel','迎战'+calls[players[i]])
  $('difficulty').dataset.tier=players[i]
  $('launchDuel').setAttribute('aria-label','迎战'+calls[players[i]])
  describeRival(equipment.active().red)
}
function chooseDifficulty(i:number){
  pick(i)
  $('launchDuel').focus({preventScroll:true})
}
players.forEach((p,i)=>btn(p,()=>chooseDifficulty(i)))
function describePlane(key:'duelRival'|'duelPlayer',kit:Setup['red'],title:string){
  const note=document.createElement('small')
  for(const text of title.split(' · ')){
    const part=document.createElement('span')
    part.textContent=text
    note.append(part)
  }
  const model=jetName(kit.jet)
  $(key+'Label').replaceChildren(model,note)
  $(key).querySelector('.miniJet')!.innerHTML=diagramSvg(kit.jet)
  $(key).title='整备 '+model+' · '+title
}
function describeRival(kit:Setup['red']){
  const title=players[level]==='rookie'?'机动与热诱弹':players[level]==='hunter'?guns[kit.gun].name+' · '+e6.guns[kit.gun].tag:kitName(kit)
  describePlane('duelRival',kit,title)
}
const targetHold=new ViewHold()
const keyboardTarget=new TargetGesture()
let pinnedView=false
function applyTarget(action?:TargetAction){
  if(!action||!driving()||state.free)return
  if(action==='next')requestNextTarget()
  else pinnedView=!pinnedView
}
function release(){
  displayMenu.close()
  picker.close()
  keyboardTarget.reset()
  pinnedView=false
  targetHold.reset()
  view?.targetView.reset()
  flapToggle=false
  touchPad?.clear()
  shoot=decoy=refill=tap=launchTap=false
  selectedStore=undefined;selectedPod=undefined
  pressed.clear()
  flightPad.clear();controls.clear();mouse.leave()
  if(!game||loading||!watching()){reviewLook.reset();observation.reset()}
}
let holdSky:{yaw:number,pitch:number,snapshot:Match}|undefined
function dialog(id='',clip?:URLSearchParams,draftPair=false){
  if(liveSky&&game&&driving()&&!modal&&id==='paused'&&liveSky.active){
    holdSky={...liveSky.savePoint(),snapshot:state}
  }
  if(modal==='booth')announcer.close()
  if(id)announcer.stop()
  if(blind&&id==='paused')id='blindGuess'
  if(id)library.collapse()
  if(modal==='planeLab')studio.stop()
  if(modal==='referee'&&id!==modal)court.leave()
  if(modal==='cup'&&id!==modal)championship.leave()
  if(modal==='match'&&id!==modal)watchRoom.leave()
  if(id)parking.controls.stop()
  if(modal==='settings')sound.stopPreview()
  const fromMusic=modal==='sortieMusic'
  if(fromMusic!==(id==='sortieMusic'))library.inFlight(!fromMusic)
  const returning=!id&&(modal==='paused'||modal==='photo'||modal==='blindGuess'||fromMusic)
  modal=id
  if(id==='practice122'){
    const {blue,map}=lobbySetup()
    write('missionKit',jetName(blue.jet)+'　 /　 '+kitName(blue))
    write('freeArea',arenas[map].name)
  }
  $('overlay').dataset.screen=id
  $('overlay').classList.toggle('sortie',id==='maps'||id==='difficulty'||id==='match'||id==='referee'||id==='cup')
  $('overlay').classList.toggle('inflight',id==='paused'||id==='finish')
  $('play').classList.toggle('pausedFrame',!!id&&game)
  if(id==='difficulty'||id==='match')showAirspace(equipment.active().map)
  for (const section of document.querySelectorAll<HTMLElement>('#panel>section'))section.hidden=section.id!==id
  show('overlay',!!id);show('closeBtn',id!=='finish'&&id!=='error'&&id!=='blindResult')
  $('lobby').inert=!!id
  $('play').inert=!!id
  $('panel').scrollTop=0
  if(id){
    if(id==='finish')syncEndMusic()
    else if(game||loading||id==='error')sound.mute()
    release();show('notice',false)
  }
  syncLobbyMusic()
  const title=id?$(id).querySelector('h2'):null
  if(title){
    title.id||=id+'Heading'
    $('panel').setAttribute('aria-labelledby',title.id)
  }else $('panel').removeAttribute('aria-labelledby')
  if(id==='settings')showPadStatus()
  if(id==='cup')void championship.enter()
  if(id==='referee')court.enter(equipment.active().map,clip)
  if(id==='help'){
    const jet=game?(replay?run.frames[at]:state).p[focus].jet:equipment.active().blue.jet
    $('guideJet').innerHTML=diagramSvg(jet)
  }
  if(id==='paused'){
    show('pauseAces',!!run.featured||!!run.lineup)
    write('pauseBayTitle',bayTitle())
    show('restartMatch',!run.official)
    show('backCourt',!!run.official)
    show('filmPaint',!!run.invited)
    if(run.invited)write('filmPaintLabel',names()[focus]+' · 当前战机涂装')
    write('courtBackTitle',courtReturnLabel())
    const opponent=dareTarget()
    show('pauseDare',!!opponent)
    if(opponent)write('dareText','从头挑战'+crew[opponent].callsign)
    const frame=replay?run.frames[at]:state
    const mode=replay?'回放':watching()?'观战':run.drill?drillName[run.drill]:frame.free?'自由飞行':'对战'
    const flight=run.simulate===practiceStep?(diversity15?'R15C':balance15?'R15B':wargame15?'R15':review141?'R14.1':teams14?'R14':flight131?'R13.1':unifiedBattle?'R13':united?'R12.2':'试飞 '+energyRevision):frame.court?'首届规则':''
    inspection(frame.p[focus],clock(frame.tick),flight?mode+' · '+flight:mode)
    write('resumeText',replay?'返回回放':watching()?'继续观战':'继续飞行')
    show('resumePrep',!$('prep').hidden)
    const point=takeoverPoint()
    show('pausePractice',point!==undefined)
    if(point!==undefined)write('practiceText','从 '+clock(point)+' 重飞我的战机')
    show('pauseOriginal',!replay&&!!run.original)
    write('restartText',point===undefined?'重新开始':run.free?'从头自由飞行':'从整局开头重试')
  }
  ;(document.activeElement as HTMLElement)?.blur?.()
  if(id==='difficulty'){
    write('aceCount',records.cleared()+' / '+roster.length)
    $('launchDuel').focus({preventScroll:true})
  }
  if(id==='match')void watchRoom.enter(draftPair).then(()=>{
    if(modal==='match'&&!document.activeElement?.closest('#panel'))
      $($<HTMLButtonElement>('watchStart').disabled?'pickBlue':'watchStart').focus({preventScroll:true})
  })
  if(id==='paused'&&flightTrace){
    const trace=$<HTMLButtonElement>('trace121')
    trace.hidden=watching()||!liveSky?.using(state.p[focus])||touch
    if(!trace.hidden)flightTrace.bind(trace)
  }
  if(id==='paused')$(fromMusic?'pauseMusic':'resume').focus({preventScroll:!fromMusic})
  if(id==='booth')announcer.open()
  if(id==='sortieMusic'){
    $('sortieMusic').querySelector<HTMLElement>('.done')!.hidden=missionSettings
    write('resumeMusic',missionSettings?'完成':$('resumeText').textContent!)
    $('battleSong').focus({preventScroll:true})
  }
  if(returning&&driving()&&!connectPad()&&!touch){
    if(holdSky?.snapshot===state&&liveSky?.enabled&&!manual){
      const {snapshot,...point}=holdSky
      Object.assign(liveSky,point,{active:true})
    }
    mouse.enter(true)
  }
  if(!id)holdSky=undefined
  lastTime=performance.now()
}
let fitting=false
const parking=new Parking($('parkedJet') as HTMLCanvasElement)
const studio=aircraftStudio(practiceStep)
function applyHangarQuality(){parking.setQuality(Number(input('quality').value),input('adaptive').checked)}
function applyHangarCamera(){parking.controls.configure(hangarMotion.value,input('centerTour').checked)}
applyHangarQuality()
applyHangarCamera()
function refreshSetup(config:Setup){
  const name=arenas[config.map].name
  for(const id of unifiedBattle?['hangarMap','watchMapLabel']:['hangarMap','duelMapLabel','watchMapLabel'])write(id,name)
  for(const node of document.querySelectorAll('.sceneName .sceneTag small'))node.textContent=arenas[config.map].tag
  write('homeJet',jetName(config.blue.jet))
  if(!unifiedBattle){describePlane('duelPlayer',config.blue,kitName(config.blue));describeRival(config.red)}
  parking.show(config.blue)
}
const equipment=loadout(read('setup31',JSON.stringify(configure({blue:{pack:defaultPack}}))),config=>{
  refreshSetup(config)
  if(!save('setup31',JSON.stringify(config)))say('配置只在当前页面生效')
})
for(const key of players)write(key+'Note',trainingLevels[key].note)
pick(0)
refreshSetup(equipment.active())
void loadPaints().then(()=>{
  if(!game&&!loading&&!missions()?.active&&$('prep').hidden&&!currentBay())parking.show(equipment.active().blue)
})
write('flightEdition',practice15?'R15C.1':diversity15?'R15C':balance15?'R15B':wargame15?'R15':review141?'R14.1':teams14?'R14':flight131?'R13.1':unifiedBattle?'R13':united?'R12.2':liveSky?'R12.1 · 经典 '+energyRevision:'试飞 '+energyRevision)
const records=scorebook(read,save,diversity15?'R15C':balance15?'R15B':wargame15?'R15':teams14?'R14':unifiedBattle?'R13':energyRevision)
let choosingOpponent:((id?:Opponent)=>void)|undefined,choosingMap:(()=>void)|undefined
function pilotCardDone(id?:Opponent){
  const done=choosingOpponent
  choosingOpponent=undefined
  if(done){missionMenu!.active(true);missions()?.refresh?.();done(id)}
  else if(id){missionMenu!.open(true,$('duelBtn'));missions()?.challengeFromLobby?.(id)}
  else $('duelBtn').focus({preventScroll:true})
}
const bay=aceBay(parking,records,equipment.active,id=>{
  if(unifiedBattle){bay.close(false);pilotCardDone(id);return}
  void start(['user',id],false,undefined,undefined,undefined,undefined,challengeSetup(lobbySetup(),id,equipment.active().map),{challenge:id})
},id=>squad[id],()=>{
  if(unifiedBattle){pilotCardDone();return}
  dialog('difficulty')
  $('acesBtn').focus({preventScroll:true})
})
btn('acesBtn',()=>{library.collapse();dialog();bay.open()})
const sky=skyCup&&skyBay(skyCup,parking,records,equipment.active,id=>{
  void start(['user',id],false,undefined,undefined,undefined,undefined,skySetup(lobbySetup(),id),{challenge:id})
})
const currentBay=()=>sky?.active?'skyBay':bay.active?'aceBay':''
function closeBay(){bay.close(false);sky?.close(false)}
btn('skyCupBtn',()=>{library.collapse();dialog();sky?.open()})
function dareTarget(){
  if(!isOpponent(run.featured)||run.pilots.includes('user'))return
  const target=run.pilots[focus]
  return isOpponent(target)?target:run.featured
}
function dare(){
  const id=dareTarget()
  if(!id)return
  if(unifiedBattle){const area=run.frames[0].p[0].map;home();equipment.selectMap(area);pilotCardDone(id);return}
  const setup=challengeSetup(lobbySetup(),id,run.frames[0].p[0].map)
  void start(['user',id],false,run.seed,undefined,undefined,undefined,setup,{challenge:id})
}
btn('pauseDare',dare)
btn('finishDare',dare)
function returnToWatch(){home();dialog('match')}
function returnToBay(){
  if(run.lineup){returnToWatch();return}
  const id=run.featured
  home()
  if(isSkyId(id))sky?.open(id)
  else bay.open(id)
}
btn('backAces',returnToBay)
btn('pauseAces',returnToBay)

// Modal callers are restored independently. No picker opens another picker
// and no draft is written until its own confirmation button is activated.
let caller='',origin=''
let resumeFilm:{record:Sortie,mark:Moment}|undefined
function restoreCaller(){
  if(choosingMap){const done=choosingMap;choosingMap=undefined;origin=caller='';dialog();missionMenu!.active(true);missions()?.refresh?.();done();return}
  const target=origin
  if(caller==='invitation'&&resumeFilm){
    const {record,mark}=resumeFilm
    resumeFilm=undefined;caller=origin=''
    const options=new URLSearchParams({invite:'1',frame:String(mark.tick),view:mark.view})
    if(mark.directed)options.set('director','1')
    playOfficial(record,options,undefined,mark)
    return
  }
  if(caller==='skyBay'){dialog();sky?.open()}
  else if(caller==='aceBay'){dialog();bay.open()}
  else dialog(caller)
  if(target)$(target).focus({preventScroll:true})
  caller=origin=''
}
const maps=arenaPicker(map=>{equipment.selectMap(map);restoreCaller()})
function openMaps(source:string,query?:URLSearchParams){
  caller=currentBay()||modal;origin=source
  closeBay()
  const linkMap=query?fromLink(query).map:undefined
  dialog('maps')
  maps.open(linkMap&&query?.get('map')===linkMap?linkMap:equipment.active().map)
}
let fittingSeat:Slot=0,fittingStores=false
let seatRequest:Launch|undefined,priorSeat:HTMLElement|undefined
let presets:ReturnType<typeof mountSchemes>|undefined
const prep=preparation(parking,{
  mission:()=>!!seatRequest,
  redSeat:()=>!unifiedBattle&&!!seatRequest?.red,
  firstCup:()=>caller==='skyBay'||caller==='match'&&watchRoom.scoring,
  owner:side=>seatRequest?(seatRequest.red?'raid.red.'+seatRequest.seat:seatRequest.seat===1?playerPaint('blue'):'raid.seat.'+seatRequest.seat):watchRoom.owner(side==='red'?1:0),
  ephemeral:()=>say('涂装选择只在本次打开期间有效',2600),
  labels:()=>prefersPad()&&standardPad(navigator)?{cycleStore:'X',swapPod:'←'}:labels,
  read:()=>seatRequest?{...equipment.active(),blue:seatRequest.kit}:caller==='match'?watchRoom.setup():equipment.active(),
  cancelExport:studio.cancelExport,
  finish(side,kit){
    if(seatRequest){
      const req=seatRequest
      seatRequest=undefined
      caller=origin=''
      $('lobby').classList.remove('combatFit','redFit')
      presets!.openFiles.hidden=true
      if(kit)req.commit(kit)
      missionMenu!.active(true)
      priorSeat?.focus({preventScroll:true})
      priorSeat=undefined
      return
    }
    if(kit){
      if(caller==='match')watchRoom.equip(side,kit)
      else equipment.equip(side,kit)
    }
    restoreCaller()
  },
  inspect(kit,paint,query){
    dialog('planeLab')
    studio.open(kit,paint,query)
  },
  target(kit,paint,stores){
    fitting=false
    const drill=stores&&kit.pack?.includes('L')&&kit.missile==='horizon'?'far':
      stores&&kit.pack?.includes('S')&&kit.missile==='swift'?'cross':'trail'
    const setup=configure({map:'coast',physics:'realistic',blue:kit,
      red:{jet:'falcon',gun:'classic',pack:'--------',missile:'standard'}})
    void start(['user','rookie'],false,92,undefined,undefined,undefined,setup,{drill,paints:[paint,0]})
  },
  energy(kit,paint,testPoint){
    fitting=!testPoint
    const setup=configure({map:'coast',blue:kit,physics:'realistic'})
    void start(['user','rookie'],true,92,undefined,testPoint?undefined:'energy',undefined,setup,{paints:[paint,0],testPoint})
  },
  fly(kit,side,duel,paint){
    const config=caller==='match'?{...watchRoom.setup(),[duel?side:'blue']:kit}:equipment.preview(side,kit,duel)
    fitting=duel
    fittingSeat=side==='red'?1:0
    fittingStores=$('prep').dataset.category==='missile'
    const paints:[number,number]=[selection(playerPaint('blue'),config.blue.jet),selection(playerPaint('red'),config.red.jet,1)]
    paints[duel?fittingSeat:0]=paint
    if(duel)void start([...exhibitionPilots],false,1237,undefined,'trial',undefined,config,{paints})
    else void start(['user','rookie'],true,92,undefined,undefined,undefined,config,{paints})
  }
})
function flightPrefs(o?:FlightPrefs):FlightPrefs{
  if(o){
    for(const [id,val] of [['sens',o.sensitivity],['lookGain',o.look]] as const){
      input(id).value=String(val)
      input(id).dispatchEvent(new Event('input'))
    }
    input('lowAssist').checked=o.protect
    save('lookGain',String(o.look))
    changeSettings()
  }
  return {enabled:true,sensitivity:+input('sens').value,look:+input('lookGain').value,raw:input('rawMouse').checked,
    protect:input('lowAssist').checked,maneuver:controls.maneuverLook,spring:controls.springStick,expert:expertMode(),pad:prefersPad(),keys:bindings,dead:deadZone(),
    invert:input('padInvert').checked,assistGun:input('gunAssist').checked,toggleView:input('toggleView').checked,
    steady:input('stable').checked,ride:+input('ride').value,quality:+input('quality').value,
    adaptive:input('adaptive').checked,haze:input('heatHaze').checked,mist:input('condensation').checked,
    levels:[+input('flightLevel').value/100,+input('eventsLevel').value/100,+input('alertsLevel').value/100]}
}
let missionSettings=false,missionMusic=false,missionReturn:(()=>void)|undefined
function missionDialog(tab:'settings'|'sortieMusic',done?:()=>void){
  missionSettings=true;missionReturn=done
  missionMenu!.active(false)
  if(tab==='settings')settingPage('control')
  dialog(tab)
}
const missionMenu=united?mountMissions({
  shelf:paintShelf(),
  cockpit:sound.attachCockpit.bind(sound),
  area(next){
    if(next)equipment.selectMap(next)
    return equipment.active().map
  },
  pickMap(done){
    choosingMap=done;missionMenu!.active(false);openMaps('duelBtn')
  },
  challenge(done){
    choosingOpponent=done;missionMenu!.active(false);bay.open()
  },
  opponent(id){return {source:squad[id],paint:paintNumber(id)}},
  award(id,winner){
    const scored=records.award({challenge:id,pilots:['user',id]},winner)
    return scored?crew[id].callsign+'　'+recordLine(scored):''
  },
  settings:()=>missionDialog('settings'),
  flightMenu:missionDialog,
  trackName:()=>$('pauseSong').textContent??'',
  music(active){
    if(active){
      if(!missionMusic)sound.kick(false)
      sound.library.flight()
    }else if(missionMusic)sound.library.stop()
    missionMusic=active
  },
  preferences:flightPrefs,
  leader(kit){
    if(kit)equipment.equip('blue',kit)
    return equipment.active().blue
  },
  audio(on){
    if(!silentVisit&&on!==undefined&&on!==input('audio').checked){input('audio').checked=on;changeSettings()}
    return input('audio').checked
  },
  edit(request){
    priorSeat=missions()?.root.activeElement as HTMLElement|undefined
    seatRequest=request
    missionMenu!.active(false)
    $('lobby').classList.add('combatFit')
    $('lobby').classList.toggle('redFit',!unifiedBattle&&!!request.red)
    presets??=mountSchemes(prep,()=>seatRequest!)
    presets.openFiles.hidden=false
    caller='mission'
    prep.open('blue',true,request.paint?new URLSearchParams('hangar=paint'):undefined)
    $('prepHeading').textContent=request.name+'整备'
    $('copyKit').hidden=true
    $(request.paint?'choosePaint':'chooseJet').focus({preventScroll:true})
  }
},on=>{
  if(on){
    library.collapse();release();parking.suspend()
    show('notice',false);show('windowStart',false)
  }else{
    parking.resume();parking.show(equipment.active().blue)
  }
  syncLobbyMusic()
  lastTime=performance.now()
}):undefined
function openPrep(source:string,side:Side,query?:URLSearchParams){
  caller=currentBay()||modal;origin=source
  closeBay()
  dialog()
  prep.open(side,caller==='match',query,caller==='match'?watchRoom.paintOnly(side==='red'?1:0):undefined)
}
for(const id of ['fleetBtn','fleetPick','duelPlayer','watchBlue','acePlayer','skyPlayer'])btn(id,()=>openPrep(id,'blue'))
for(const id of ['duelRival','watchRed'])btn(id,()=>openPrep(id,'red'))
for(const id of ['footerKit','mapSelectBtn','duelMap','watchMap','aceMap','skyMap'])btn(id,()=>openMaps(id))
btn('tour',()=>{parking.controls.tour();$('tour').blur()})
btn('homeCamera',()=>{parking.reset();$('homeCamera').blur()})

const settingPages=['control','picture','camera','audio']
function settingPage(key:string){
  for(const id of settingPages){
    $(id+'Tab').setAttribute('aria-pressed',String(id===key))
    show(id+'Group',id===key)
  }
  $('panel').scrollTop=0
  if(key!=='audio')sound.stopPreview()
}
for(const key of settingPages)btn(key+'Tab',()=>settingPage(key))
function closeDialog(){
  if(modal==='booth'){dialog();syncBar();$('airTalk').focus({preventScroll:true});return}
  if(modal==='blindResult')return
  if(modal==='match'&&watchRoom.closeRoster())return
  if(modal==='error'&&!$('watchErrorBack').hidden){returnToWatch();return}
  if(modal==='bindings'){dialog('settings');return}
  if(missionSettings&&(modal==='settings'||modal==='sortieMusic')){
    const done=missionReturn
    dialog()
    missionMenu!.active(true);missionSettings=false;missionReturn=undefined
    missions()?.refresh?.();done?.()
    return
  }
  if(modal==='cup'){
    if(!championship.back())backToWatchRoom()
    return
  }
  if(modal==='workshop'||modal==='referee'){
    const target=modal==='workshop'?'editorBtn':'courtEntry'
    dialog('match');$(target).focus({preventScroll:true});return
  }
  if(modal==='difficulty'){dialog();$('duelBtn').focus({preventScroll:true});return}
  if(modal==='maps'){restoreCaller();return}
  if(modal==='planeLab'){dialog();$('inspectModel').focus({preventScroll:true});return}
  if(modal==='finish'||modal==='error'){home();return}
  if(modal==='match'){parking.show(equipment.active().blue);dialog();$('watchBtn').focus({preventScroll:true});return}
  if(modal==='photo'){releasePhoto();dialog(photoReturn);return}
  if(modal==='help'||modal==='settings'||modal==='sortieMusic')dialog(game?'paused':'')
  else dialog()
}
btn('closeBtn',closeDialog);onClass('done',closeDialog)
btn('pauseMusic',()=>dialog('sortieMusic'))
btn('resumeMusic',()=>missionSettings?closeDialog():dialog())
$('overlay').onclick=e=>{if(e.target===$('overlay')&&modal!=='finish'&&modal!=='error')closeDialog()}
for (const id of ['helpIn','guide'])btn(id,()=>dialog('help'))
for (const id of ['settingsIn','settingsButton'])btn(id,()=>dialog('settings'))
const keyPanel=keyEditor(next=>{
  bindings=next;labels=legends(bindings);hud.keys=labels
  updateGuide(bindings,labels)
  const ok=save('keys',saveBindings(bindings))
  closeDialog()
  say(ok?'键位已保存到本浏览器':'浏览器未开放存储，键位只在当前页生效')
},closeDialog)
function editKeys(){dialog('bindings');keyPanel.open(bindings,prefersPad())}
btn('keySettings',editKeys)
updateGuide(bindings,labels)
btn('watchBtn',()=>dialog('match'))
btn('swapFlight',()=>{
  if(!replay||tour?.route!=='handling')return
  const setup=setupOf(run.frames[0])
  setup.physics=setup.physics?undefined:'realistic'
  tour=flyTour('handling',setup)
  run={...run,frames:tour.frames}
  state=clone(tour.frames[tour.frames.length-1])
  accumulator=0;sound.mute();buildChapters();syncBar()
})
if(!unifiedBattle)btn('duelBtn',()=>dialog('difficulty'))
else if(!practice15)btn('archive13',()=>{dialog();missionMenu!.open(true,$('watchBtn'));missions()?.records?.()})
if(unifiedBattle)$('difficulty').remove()
else btn('launchDuel',()=>start(['user',players[level]],false))
if(missionMenu){
  for(const id of [unifiedBattle?'duelBtn':'teamBtn','emberBtn'])btn(id,()=>{
    try{missionMenu.open(id!=='emberBtn',$(id))}
    catch(err){console.error(err);say('任务初始化失败')}
  })
  btn('freeBtn',()=>dialog('practice122'))
  btn('soloFree',()=>start(['user','rookie'],true))
  btn('highFree',()=>start(['user','rookie'],true,92,undefined,undefined,undefined,
    {...lobbySetup(),map:'coast'},{testPoint:{kmh:810,height:1500}}))
  for(const drill of ['trail','cross'] as const)btn(drill+'Free',()=>start(['user','rookie'],false,92,
    undefined,undefined,undefined,{...lobbySetup(),map:'coast',red:{jet:'falcon',gun:'classic',pack:'--------',missile:'standard'}},{drill}))
  btn('practiceKit',()=>openPrep('practiceKit','blue'))
  btn('practiceMap',()=>openMaps('practiceMap'))
}else btn('freeBtn',()=>start(['user','rookie'],true))
btn('pauseButton',()=>{if(ending)finish();else dialog('paused')});btn('resume',()=>dialog())
let photoReturn='',photoData:HTMLCanvasElement|undefined,photoHud:HTMLCanvasElement|undefined,photoInstruments=true
let photoURL='',photoVersion=0
function releasePhoto(){
  photoData=photoHud=undefined
  photoVersion++
  if(photoURL)URL.revokeObjectURL(photoURL)
  photoURL=''
  $('still').removeAttribute('src');$('saveImage').removeAttribute('href')
  dirty=true
}
function makePrint(){
  if(!photoData)return
  const print=document.createElement('canvas')
  print.width=photoData.width;print.height=photoData.height
  const ctx=print.getContext('2d')!
  ctx.drawImage(photoData,0,0)
  if(photoInstruments&&photoHud)ctx.drawImage(photoHud,0,0,print.width,print.height)
  const version=++photoVersion
  const link=$<HTMLAnchorElement>('saveImage')
  $('still').style.aspectRatio=print.width+' / '+print.height
  link.removeAttribute('href')
  link.textContent='正在生成…'
  print.toBlob(blob=>{
    if(version!==photoVersion)return
    if(!blob){link.textContent='图像生成失败';return}
    if(photoURL)URL.revokeObjectURL(photoURL)
    photoURL=URL.createObjectURL(blob)
    $<HTMLImageElement>('still').src=photoURL
    link.href=photoURL
    link.textContent='保存照片'
  },'image/jpeg',.955)
  show('overlayImage',!!photoHud)
  write('overlayImage',photoInstruments?'隐藏仪表':'显示仪表')
}
function photo(){
  const film=ending
  if(film){
    if(film.timed||$('endReview').hidden)return
    seekEnd(outro)
  }
  photoReturn=modal;photoInstruments=!film&&!air&&!clean
  const s=replay?run.frames[at]:state
  let subject=focus,tick=s.tick
  const reduced=view.budget.scale<1
  if(reduced)view.rescale(1)
  const width=Math.max(view.renderer.domElement.width,hud.ctx.canvas.width)
  const height=Math.round(width*view.height/view.width)
  photoData=document.createElement('canvas')
  photoData.width=width;photoData.height=height
  photoHud=undefined
  // Capture WebGL before the browser clears the drawing buffer.
  try{
    if(film)subject=paintFinish(film,outro,endCamera).id
    else if(air){
      cutToShot()
      const studio=s.winner===null?undefined:air.studio()
      const {rendered,renderTick}=displayFrame(s)
      const shot=paintBroadcast(rendered,renderTick,studio)
      subject=shot?.id??focus;tick=studio?.tick??renderTick
      if(!shot)view.draw(rendered,run.frames,focus,camera,0,input('stable').checked,gaze(rendered),.53,null,false,renderTick)
    }
    else view.draw(s,run.frames,focus,camera,keyset.has('rear')?Math.PI:0,input('stable').checked,gaze(s),replay?.53:0)
    photoData.getContext('2d')!.drawImage(view.renderer.domElement,0,0,width,height)
  }finally{
    if(reduced){view.rescale();dirty=true}
  }
  if(!film&&!air){
    photoHud=document.createElement('canvas')
    const g=new Hud(photoHud,labels);g.resize()
    g.review=hud.review;g.eventLabel=hud.eventLabel
    g.draw(s,view,focus,camera,names(),watching(),replay,false,run.frames,0,false,'',showCue(),input('flightPath').checked)
  }
  makePrint()
  const model=fleet[s.p[subject].jet]
  const stamp=film?'-终场-'+endCamera+'-'+Math.round(outro*1000)+'ms':air?'-转播-'+Math.round(air.phase.elapsed*1000)+'ms':''
  write('photoZone',arenas[s.p[0].map].name+' · '+model.name+(film?' · 终场':air?' · 转播':''))
  $<HTMLAnchorElement>('saveImage').download=arenas[s.p[0].map].name+'-'+model.code+'-'+run.seed+'-'+Math.round(tick)+stamp+'.jpg'
  show('notice',false);dialog('photo')
}
btn('photoBtn',photo)
btn('endPhoto',photo)
btn('overlayImage',()=>{photoInstruments=!photoInstruments;makePrint()})
onClass('quit',()=>home())
btn('resumePrep',()=>home(true))
function restart(seed:number,remix=false){
  const preview=remix?undefined:tour?.route??(fitting?'trial':undefined)
  const challenge=run.takenAt===undefined?run.challenge:undefined
  void start([...run.pilots],!remix&&run.free,seed,undefined,preview,undefined,setupOf(state),{challenge,lineup:run.lineup,inherit:run.simulate,drill:remix?undefined:run.drill,testPoint:remix?undefined:run.testPoint})
}
onClass('retry',()=>restart(run.seed))
btn('otherSeed',()=>restart((run.seed+1+Math.floor(Math.random()*2999))%3000,true))
function takeoverPoint(){
  const point=run.takenAt
  return !replay&&livePlayer!==null&&point!==undefined&&point>=run.from&&run.frames[point]?point:undefined
}
btn('pausePractice',()=>{
  const point=takeoverPoint()
  if(point!==undefined)void start([...run.pilots],run.free,run.seed,point)
})
btn('practice',()=>{
  if(livePlayer===null)return
  const branch=practicePoint(run.frames,run.from,livePlayer,run.takenAt)
  if(branch!==undefined)start([...run.pilots],false,run.seed,branch)
})
let slot:Slot=0
const samples=[EXAMPLE,RIVAL]
const sources:[string,string]=[exampleFor(0,read('code0',EXAMPLE),EXAMPLE),exampleFor(1,read('code1',RIVAL),RIVAL)]
function playOfficial(record:Sortie,options?:URLSearchParams,reel?:Reel,mark?:Moment){
  const {map,players}=record.fixture
  if(input('audio').checked&&options!==link)sound.kick()
  const setup:Setup={map,blue:players[0].kit,red:players[1].kit,physics:'realistic'}
  void start(['custom','customB'],false,0,undefined,undefined,options??new URLSearchParams({view:'pair'}),setup,{official:record,reel,mark})
}
const court=contestPanel(playOfficial)
const watchRoom=watchLobby(lobbySetup,sources,{
  live({pilots,line},setup){
    void start(pilots,false,undefined,undefined,undefined,undefined,setup,{lineup:line})
  },
  trial(map,pair){
    dialog('referee')
    void court.start(map,pair)
  }
})
function backToWatchRoom(){dialog('match');$('cupEntry').focus({preventScroll:true})}
const championship=cupPanel({
  files:watchRoom.files,remember:watchRoom.remember,sources,
  paint(card){
    caller='cup';origin=''
    dialog()
    prep.open('blue',false,undefined,{scope:card.identity,name:card.callsign,kit:card.kit})
  },
  kit:()=>equipment.active().blue,back:backToWatchRoom,
  play(record,reel,mark){
    const q=new URLSearchParams({view:mark?.view??'pair'})
    if(mark)q.set('at',String(mark.tick/HZ))
    playOfficial(record,q,reel,mark)
  }
})
btn('cupEntry',()=>dialog('cup'))
btn('cupPin',async()=>{
  if(!run.reel)return
  const pose=camera===8?observation.pose:camera===6?reviewLook.pose:undefined
  try{say(await championship.pin(run.reel,{tick:at,focus,view:cameras[camera][0],pose,wide:view.wideMap,directed:!!air,tail:air?.phase.elapsed,review:air?.phase.include,full:!edited}),1700)}
  catch(e){say(errorDetail(e),2600)}
})
btn('watchErrorBack',returnToWatch)
btn('courtEntry',()=>dialog('referee'))
btn('courtBack',closeDialog)
btn('filmPaint',()=>{
  if(!run.invited||!run.official)return
  const card=run.official.fixture.players[focus]
  const pose=camera===8?observation.pose:camera===6?reviewLook.pose:undefined
  resumeFilm={record:run.official,mark:{tick:at,focus,view:cameras[camera][0],pose,wide:view.wideMap,directed:!!air}}
  home()
  caller='invitation';origin=''
  prep.open(focus?'red':'blue',false,undefined,{scope:filmOwner(card.identity),name:card.callsign,kit:card.kit})
})
function courtReturnLabel(){
  if(run.invited)return invitation?.visitor?'返回观众席':'本局详情'
  return run.reel?.list?.example==='voyager'?'返回竞技王牌':run.reel?'返回锦标赛':'返回试赛'
}
function returnToCourt(){
  if(run.invited&&invitation?.visitor){
    const q=new URLSearchParams({round:invitation.round!,no:invitation.number})
    if(silentVisit)q.set('silent','1')
    location.assign('/?'+q)
    return
  }
  if(run.reel?.list?.example==='voyager'){
    home();bay.open('voyager');return
  }
  const dest=run.reel?'cup':'referee'
  championship.locateReplay(run.reel?.list)
  home();dialog(dest)
}
btn('backCourt',returnToCourt)
let air:ReturnType<typeof broadcastDesk>|undefined
let changing=0,edited=link.get('pace')!=='full'
const autoPace=()=>edited&&speed===1
function canDirect(){
  return replay&&!run.free&&!tour&&!fitting&&run.frames.at(-1)?.winner!=null
}
function offAir(){
  changing++
  announcer.stop(true)
  air=undefined
  if(view)view.broadcastShot=undefined
  show('broadcast',false);$('play').classList.remove('onAir')
}
function goAir(){
  if(!canDirect())return
  displayMenu.close();picker.close()
  controls.resetLook()
  air=broadcastDesk(run.frames,run.from,names(),run.reel?.list,run.liveries)
  if(air.finish&&at<air.finish.tick-HZ)warmEnd(air.finish,10)
  $('play').classList.add('onAir')
  show('notice',false)
}
function resetPhase(){
  changing++
  announcer.stop(true)
  if(air)Object.assign(air.phase,{elapsed:0,settled:false,transition:false,include:false,showReport:false})
}
function hasNext(){
  const list=run.reel?.list
  return !!list&&list.cursor+1<list.episodes.length
}
async function advanceCast(){
  const list=run.reel?.list
  if(!air||!list||!hasNext()||air.phase.transition)return
  const context=air,stamp=++changing
  context.phase.transition=true
  announcer.stop()
  try{
    const {record,reel}=await championship.loadEpisode({...list,cursor:list.cursor+1})
    if(stamp!==changing||context!==air||modal||obscured())return
    const q=new URLSearchParams({view:'pair'})
    if(clean)q.set('clean','1')
    playOfficial(record,q,reel)
  }catch(e){
    if(stamp!==changing)return
    paused=true;clean=false;sound.mute();syncBar()
    say('连播已暂停 · '+errorDetail(e),3900)
  }finally{if(context===air)context.phase.transition=false}
}
btn('airNext',()=>void advanceCast())
btn('airTalk',()=>{if(air)dialog('booth')})
btn('airToggle',()=>{
  if(air)offAir()
  else goAir()
  syncBar()
})
btn('airMedals',()=>{
  if(!air)return
  air.phase.showReport=!air.phase.showReport
  syncBar()
})
btn('airFormat',()=>{
  announcer.stop()
  edited=!edited
  if(!edited&&air?.phase.include&&air.phase.elapsed<air.resultsAt()){
    if(air.phase.elapsed>=air.after)$('airSkip').click()
    else air.phase.include=false
  }
  speed=1
  syncBar()
})
btn('airSkip',()=>{
  if(!air)return
  air.phase.elapsed=air.resultsAt()
  if(input('audio').checked&&!paused&&!document.hidden)sound.endScene(true,true)
  syncBar()
})
function cutToShot(){
  if(!air)return
  const shot=cameraAt(air.plan,air.edit,at,autoPace(),air.second)
  view.broadcastShot=shot
  focus=shot.focus;camera=shot.mode
  const post=at===run.frames.length-1
  const title=post&&air.phase.elapsed>=air.after?(air.phase.elapsed<air.resultsAt()?'关键回放':'战报'):
    post&&air.finish?'终场':shot.lens||shot.cross!==undefined?shot.label:views[camera]
  const label='视角 · '+title
  if($('cam').textContent!==label)write('cam',label)
}
function rollCredits(dt:number){
  const desk=air!
  const {phase,finish}=desk
  const before=phase.elapsed
  phase.elapsed=Math.min(desk.duration(),advanceCredits(finish,before,Math.min(dt,.12)*Math.min(speed,2)))
  if(input('audio').checked&&!document.hidden){
    if(finish&&before<desk.after&&phase.elapsed>before)
      soundFinish(finish,finish.pre+before,finish.pre+phase.elapsed,10,before===0)
    if(before<desk.resultsAt()&&phase.elapsed>=desk.resultsAt()){
      sound.endScene(true,true);sound.broadcastCue('score')
    }
  }
  if(phase.elapsed>=desk.duration()){
    if(hasNext())void advanceCast()
    else{phase.settled=true;paused=true;sound.mute();syncBar()}
  }
}
const drafts=[...sources]
const editor=$<HTMLTextAreaElement>('source')
const status=(s:string)=>write('status',s)
function fieldGuide(active:boolean){
  $('fieldsBtn').setAttribute('aria-pressed',String(active))
  write('fieldsBtn',active?'编辑':'速查')
  $('workshop').classList.toggle('fieldsOpen',active)
}
btn('fieldsBtn',()=>fieldGuide(!$('workshop').classList.contains('fieldsOpen')))
function selectSlot(i:Slot){
  slot=i;editor.value=drafts[i]
  fieldGuide(false)
  $('slotA').classList.toggle('active',i===0);$('slotB').classList.toggle('active',i===1)
  $('slotA').setAttribute('aria-pressed',String(i===0));$('slotB').setAttribute('aria-pressed',String(i===1))
  status(drafts[i]===sources[i]?'':'草稿未保存')
}
btn('editorBtn',()=>{dialog('workshop');selectSlot(slot)})
btn('slotA',()=>selectSlot(0));btn('slotB',()=>selectSlot(1))
editor.oninput=()=>{drafts[slot]=editor.value;status('草稿未保存')}
btn('example',()=>{fieldGuide(false);editor.value=drafts[slot]=samples[slot];status('已载入示例，检验通过后可保存')})
let validating=false
async function validate(pair=false){
  if(validating)return false
  validating=true
  try{return await checkDrafts(pair)}finally{validating=false}
}
async function checkDrafts(pair:boolean){
  status('正在试飞前 2 秒…')
  const ids:Slot[]=pair?[0,1]:[slot]
  const pending=[...drafts]
  for(const i of ids){
    let p:Program|undefined
    const trial=practiceStep.create(false,0,lobbySetup())
    try{
      p=new Program()
      await p.request({source:pending[i]})
      // Run the real decision cadence with a fresh, disposable pilot.
      // Validate delayed state changes without touching the live match.
      for(;;){
        if(modal!=='workshop')return false
        const cmd=await p.request({view:sense(trial,i)})
        if(trial.tick>=2*HZ||trial.winner!==null)break
        for(let j=0;j<BRAIN;j++)practiceStep(trial,i?[{},cmd]:[cmd,{}])
      }
    }catch(e){status('程序 '+(i?'B':'A')+' · '+(trial.tick/HZ).toFixed(1)+' 秒 · '+errorDetail(e));return false}
    finally{p?.close()}
  }
  if(modal!=='workshop'||(!pair&&slot!==ids[0]))return false
  if(ids.some(i=>pending[i]!==drafts[i])){status('代码有改动，请重新检验');return false}
  let persisted=true
  for(const i of ids){
    sources[i]=pending[i]
    if(!save('code'+i,sources[i]))persisted=false
  }
  status(persisted?'✓ 前 2 秒试飞通过，已保存到本浏览器':'浏览器未开放存储，代码仅本次可用');return true
}
btn('testBtn',()=>validate())
btn('testFly',async()=>{if(await validate()&&modal==='workshop')start(['user',slot?'customB':'custom'],false)})
btn('testPair',async()=>{if(await validate(true)&&modal==='workshop')dialog('match',undefined,true)})
function stopWorkers(){
  cycle++;calculating=false;readyAt=-1
  brains.forEach(w=>w?.close());brains.length=0
  actions[0]={};actions[1]={}
}
function home(resumeDraft=false){
  flightTrace?.reset()
  offAir()
  if(blind){location.search='?silent=1';return}
  fitting=cuePreview=false
  beforeReplay=undefined
  if(game&&!openedLast&&run.frames.length>6)last=run
  tour=undefined;clearEnd();game=loading=replay=openedLast=false
  sound.mute();stopWorkers();release();dialog()
  show('loading',false);show('play',false);show('lobby');show('last',!!last)
  parking.resume()
  if($('prep').hidden)parking.show(equipment.active().blue)
  if(!resumeDraft&&!$('prep').hidden){caller=origin='';prep.close()}
  show('notice',false)
}
function errorDetail(e:unknown){
  return (e instanceof Error?e.message:String(e)).replace(/^(?:Error:\s*)+/,'').slice(0,260)
}
function fail(e:unknown,watch=game&&!!run?.lineup){
  show('watchErrorBack',watch)
  stopWorkers();loading=false;show('loading',false)
  write('errorText',errorDetail(e));dialog('error')
}
const frame=()=>new Promise<void>(r=>{requestAnimationFrame(()=>r());setTimeout(r,80)})
async function start(pilots:Slots,free:boolean,seed=Math.floor(Math.random()*3000),branch?:number,preview?:FlightRoute|'trial',link?:URLSearchParams,selected?:Setup,
  {challenge,official,lineup,reel,mark,paints,inherit,testPoint,drill}:Pick<RecordGame,'drill'|'challenge'|'official'|'lineup'|'reel'|'testPoint'>&{mark?:Moment,paints?:[number,number],inherit?:FlightStep}={}){
  if(loading)return
  flightTrace?.reset()
  const continuing=!!air&&!!reel?.list
  const carrySpeed=continuing?speed:1
  offAir()
  chaseEntry=branch!==undefined&&watching()&&camera===0&&!clean?branch:-Infinity
  if(branch!==undefined)fitting=false
  beforeReplay=undefined
  clearEnd();loading=true;stopWorkers()
  const version=cycle
  if(!link&&input('audio').checked)sound.kick()
  // Historical clip links and authored tours retain their original timing.
  // Restarts and takeovers always inherit the flight rules of their own match.
  const initial=branch!==undefined?setupOf(run.frames[branch]):
    selected??(link?(preview?fromLink(link):matchSetup(link)):preview?equipment.active():lobbySetup())
  const training=!free&&!lineup&&!official&&!preview&&pilots[0]==='user'&&players.find(id=>id===pilots[1])
  const config=training?{...initial,red:trainingKit(initial.red,training)}:initial
  if(link&&!link.has('physics')&&(preview==='handling'||preview==='pedals'||preview==='survey'||preview==='loop'||preview==='edge'||link.has('fly')))
    config.physics='realistic'
  const cupPilot=pilots.find(isSkyId)
  const bump=link?.get('watch')==='duel'?link.get('bump'):null
  const crossing=bump==='head'||bump==='wing'
  if(preview==='energy'){
    config.physics='realistic'
    config.map='coast'
  }
  const simulate=branch!==undefined?run.simulate:inherit??
    flightFor(config.physics==='realistic',!!(cupPilot||official),crossing?'crossing':preview)
  const ace=cupPilot??pilots.find(isOpponent)
  const where=arenas[config.map].name
  write('loadingName',reel?.list?reel.title+' · '+where:
    ace&&branch!==undefined?'正在恢复对局 · '+where:
    challenge?'挑战'+challengeName(challenge)+' · '+where:'正在进入'+where)
  $('loading').classList.toggle('nextBroadcast',continuing)
  if(continuing&&official)write('loadingName',reel!.title+'　/　'+official.fixture.players.map(p=>p.callsign).join('  VS  '))
  show('loading');dialog();release();parking.suspend();closeBay()
  suspendOnStart=false
  // Request while the choice, restart or takeover is still a user gesture.
  // A direct URL load has no such gesture. Leave L and the canvas available.
  if(pilots.includes('user')&&!preview){
    show('play')
    if(!connectPad()&&!touch)mouse.enter(!link)
  }
  try{
    await frame();await frame()
    await loadPaints()
    if(version!==cycle)return
    // Decode the embedded sky before compiling the first aircraft. Otherwise
    // a deep link compiles the fleet twice and warms an unlit missile variant.
    if(!view){
      view=new View($<HTMLCanvasElement>('world'),()=>{dirty=true})
      await view.skyReady
      if(version!==cycle)return
    }
    resize()
    const source=branch===undefined?lineup?.source??[...sources] as [string,string]:run.source
    if(!official)await Promise.all(pilots.map(async(p,i)=>{
      if(p!=='custom'&&p!=='customB'&&!isAce(p)&&!isSkyId(p))return
      const ai=brains[i]=new Program()
      try{await ai.request(isSkyId(p)?{source:skyEntry(p).entry.source,builtIn:true,cupSeed:seed>>>0}:
        isAce(p)?{source:squad[p],builtIn:true}:{source:source[p==='customB'?1:0]})}
      catch(e){throw Error((i?'红方':'蓝方')+' · '+(lineup?.names[i]??label(p))+' 的程序无法启动。请检查代码或重新换人。'+errorDetail(e))}
      if(branch!==undefined&&(isSkyId(p)||isAce(p)||run.lineup)&&cycle===version){
        const saved=await recoverPilot(ai,run.frames,i as Slot,branch)
        if(saved&&cycle===version){
          actions[i as Slot]=saved
          readyAt=Math.floor(branch/BRAIN)
        }
      }
    }))
    if(cycle!==version)return
    const mySlot=branch===undefined?-1:run.pilots.indexOf('user')
    tour=preview&&preview!=='trial'?flyTour(preview,config,simulate):undefined
    const endLink=link?.get('watch')==='duel'&&link.get('ending')==='1'
    const reportLink=link?.get('watch')==='duel'&&link.get('report')==='1'
    const clip=!!official||preview==='trial'||endLink||reportLink||crossing||link?.get('watch')==='duel'&&(link.has('frame')||link.has('at')||link.get('director')==='1')
    if(clip){
      const frames=official?reviewSortie(official,courtBuild()).frames:
        isAce(pilots[0])?await aceFrames(seed,config,brains[0]!,brains[1],simulate):
        crossing?crossingClip(bump==='wing'):exhibition(seed,config,link?duelOpening(link).pilots:exhibitionPilots,simulate)
      if(cycle!==version)return
      state=clone(frames[frames.length-1])
      run={simulate,free:false,seed:state.seed,pilots,source:official?['','']:source,frames,from:0,crossing,official,reel,invited:!!invitation&&link?.get('invite')==='1'}
    }else if(tour){
      state=clone(tour.frames[tour.frames.length-1])
      run={simulate,free:true,seed:state.seed,pilots,source,frames:tour.frames,from:0}
    }else if(branch!==undefined){
      state=clone(run.frames[branch])
      // Keep one complete reference, no chain of discarded practice runs.
      const original=run.original??(run.frames.at(-1)?.winner!=null?run:undefined)
      run={...run,original,takenAt:branch,pilots,frames:run.frames.slice(0,branch+1)}
    }else{
      state=(simulate.create??create)(free,seed,config)
      if(cupPilot)state.court=newCourt()
      if(blind)state.p[0].throttle=state.p[0].lever=1
      if(testPoint&&simulate===practiceStep)setTestPoint(state,testPoint,practiceStep.trim)
      if(drill&&simulate===practiceStep)setRange(state,drill,practiceStep.trim)
      run={simulate,free,seed,pilots,source,frames:[clone(state)],from:0,challenge,lineup,testPoint,drill}
    }
    if(branch===undefined){
      run.featured=lineup?undefined:ace
      run.training=!!training
      // Appearance is a local preference resolved after loading the match.
      // It must never enter the pilot text, observation, judge or tape.
      const paintFor=(i:Slot)=>{
        const pilot=pilots[i],jet=state.p[i].jet,card=official?.fixture.players[i]
        if(card)return selection(run.invited?filmOwner(card.identity):card.identity,jet,paintNumber(cardOwner(card)??'',i))
        if(paints)return paints[i]
        if(lineup?.paints)return lineup.paints[i]
        if(isSkyId(pilot))return skyEntry(pilot).entry.paint
        if(isOpponent(pilot))return paintNumber(pilot,i)
        if(pilot==='custom'||pilot==='customB')return selection('id:local.'+(pilot==='custom'?'A':'B'),jet,i)
        return selection(playerPaint(i?'red':'blue'),jet,i)
      }
      run.liveries=[paintFor(0),paintFor(1)]
    }
    view.liveries=run.liveries
    livePlayer=pilots[0]==='user'?0:pilots[1]==='user'?1:null
    const keepView=branch!==undefined&&(camera===3||camera===6)
    focus=livePlayer??mark?.focus??0;at=state.tick;camera=keepView?camera:0;speed=1;paused=replay=clean=openedLast=false
    folded=false
    manual=mySlot===focus?state.p[focus].manual:expertMode()
    if(branch!==undefined&&livePlayer!==null&&!manual&&!touch&&!padMode())dest.resume(state.p[focus])
    game=true;accumulator=0;controls.resumePower(state.p[focus])
    view.wideMap=false;lastView=0
    if(tour||clip){
      replay=openedLast=true;livePlayer=null
      const part=tour?.keys.indexOf(link?.get('part')||'')??-1
      const rate=Number(link?.get('rate'))
      if((tour||clip)&&(rate===.25||rate===.5))speed=rate
      const pos=clipPosition(link,tour&&part>=0?tour.chapters[part]:0,run.frames.length-1)
      at=pos.tick;paused=pos.paused
      if(preview==='trial'){
        focus=fittingSeat
        const first=run.frames.findIndex(f=>f.p[focus].shots||f.p[focus].rockets<kitCapacity(f.p[focus]))
        const departure=fittingStores?run.frames.findIndex(f=>f.p[focus].departure===f.tick):-1
        if(departure>0){
          at=Math.max(0,departure-42);camera=15;speed=.5
        }else{at=Math.max(0,first-2*HZ);camera=0}
      }
    }
    cuePreview=clip&&link?.get('cue')==='1'
    if(cuePreview)camera=0
    if(link?.get('view')==='cockpit')camera=6
    if(lineup&&livePlayer===null)camera=linkedView('pair',false)??camera
    if(watching()&&link){
      clean=link.get('clean')==='1'
      camera=linkedView(link.get('view'),run.free)??camera
      if(camera===6&&link.get('look')==='panel')reviewLook.angles=[0,.57]
      if(camera===6&&link.get('look')==='pedals')reviewLook.angles=[0,.84]
    }
    if(mark){
      if(mark.pose&&camera===6)reviewLook.restore(mark.pose)
      if(mark.pose&&camera===8)observation.restore(mark.pose)
      if(camera===2)view.wideMap=!!mark.wide
    }
    if(reel&&(!mark||mark.directed)){
      if(!link?.has('rate'))speed=carrySpeed
      goAir()
      if(air&&mark){
        if(mark.full!==undefined)edited=!mark.full
        air.phase.include=!!mark.review
        if(mark.tail)air.phase.elapsed=Math.min(mark.tail,air.duration())
      }
    }
    else if(!endLink&&!reportLink&&link?.get('director')==='1')goAir()
    buildChapters()
    show('lobby',false);show('play')
    if(reportLink&&state.winner!==null){replay=openedLast=false;syncBar();finish()}
    else if(endLink&&state.winner!==null){replay=openedLast=false;beginEnd(true,link?.get('shot'),link?.get('endView'))}
    else syncBar()
    if(ending&&!screenReady(performance.now()))dirty=true
    else draw()
    await frame()
    loading=false;show('loading',false);lastTime=base=performance.now();frames=0;fps=0
    if(livePlayer!==null&&(suspendOnStart||document.hidden||landscape.blocked&&!blind)){dialog('paused');return}
    if(input('audio').checked&&canWakeEndAudio()){
      if(!air)sound.click()
      else if(!paused&&!at)sound.broadcastCue('intro')
    }
    if(united){
      if(drill)say(drillName[drill]+'　·　靶机无武装')
      else if(branch!==undefined)say('接管'+(focus?'红方':'蓝方')+'战机')
      else if(official&&!air)say('原局回放')
      else if(reel&&!air)say(reel.title)
    }else if(blind)say('统一外形 · 试试连续压弯和反打 · 按 Esc 或暂停猜机型',4200)
    else if(drill)say(drillName[drill]+' · 靶机不还击 · '+(drill!=='trail'?'金色锁定后发射导弹':
      state.p[0].gun==='laser'?'持续照射，松开散热':'瞄准后按住主武器'),3000)
    else if(reel&&!air)say('锦标赛 · '+reel.title+'　可收藏当前时刻',2200)
    else if(official&&!air)say((run.invited?invitation!.heading:'试赛原局')+' · 只读回放，未运行参赛代码',2200)
    else if(tour?.route==='energy'){if(!paused&&!clean&&at===0)say('同速入弯  ·  先看机头和航迹，再看出弯  ·  按 T 接管',2400)}
    else if(tour){if(!paused&&!clean&&at===0)say(arenas[config.map].name+'  ·  可随时接管战机',1750)}
    else if(preview==='trial')say('挂载试战  ·  '+labels.take+' 接管  ·  '+labels.focus+' 换机',1620)
    else if(branch!==undefined)say('已接管'+(focus?'红方':'蓝方')+'战机')
    else if(livePlayer!==null){
      if(touch&&!padMode())say(manual?'左杆滚转 · 下拉抬头':touchHint,2400)
      else if(prefersPad()||!windowStart.waiting&&(mouse.state==='unsupported'||mouse.state==='failed'))say(pilotHint(),3500)
    }
    else if(!link&&camera!==2)say('按 '+labels.take+' 接管当前战机，'+labels.focus+' 切换观察对象')
  }catch(err){if(cycle===version)fail(err,branch!==undefined?!!run.lineup:!!lineup)}
}
function watching(){return replay||livePlayer===null}
function driving(){return game&&!loading&&!modal&&!watching()&&!ending&&state.winner===null}
function wakeControls(){
  window.clearTimeout(hideControls)
  $('bar').classList.remove('idle')
  if(game&&watching()&&!touch&&!paused&&!clean){
    hideControls=window.setTimeout(()=>{
      if(game&&watching()&&!paused&&!modal&&!picker.active&&!displayMenu.active)$('bar').classList.add('idle')
    },2150)
  }
}
window.addEventListener('pointermove',()=>{if(game&&watching()&&!modal)wakeControls()})
window.addEventListener('keydown',()=>{if(game&&watching()&&!modal)wakeControls()})
let chapters:SceneMark[]=[],activeChapter=-1
function buildChapters(){
  const bar=$('chapters')
  bar.replaceChildren()
  activeChapter=-1
  const clip=tour
  chapters=clip?clip.chapters.map((at,i)=>({at,label:clip.labels[i]})):
    replay?highlights(run.frames,run.from,run.takenAt):[]
  if(!chapters.length)return
  const heading=document.createElement('span')
  heading.textContent=tour?.route==='tour'?arenas[run.frames[0].p[0].map].name:tour?.title??'精彩时刻'
  bar.append(heading)
  for(const mark of chapters){
    const button=document.createElement('button')
    button.textContent=mark.label
    button.title=clock(mark.at)+'  '+mark.label
    button.onclick=()=>{
      resetPhase();at=mark.at;paused=false;accumulator=0;lastTime=performance.now()
      // Keep personal replays on the player's side unless explicitly switched.
      if(mark.focus!==undefined&&!run.pilots.includes('user'))focus=mark.focus
      sound.mute();syncBar()
    }
    bar.append(button)
  }
}
function updateChapter(){
  let i=-1
  for(const [idx,mark] of chapters.entries())if(at>=mark.at&&(tour||at<=mark.at+HZ*4))i=idx
  if(i===activeChapter)return
  activeChapter=i
  $('chapters').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
}
btn('foldBar',()=>{folded=!folded;syncBar()})
function toggleInterface(){
  if(!game||loading||modal)return
  clean=!clean
  displayMenu.close()
  picker.close()
  show('notice',false)
  syncBar()
}
btn('hideUI',toggleInterface)
function syncBar(){
  measureBar=dirty=true
  if(!air||clean||paused||speed!==1)announcer.stop()
  // Keep the input surface hit-testable; suppress its composited pixels in clean view.
  canvas.classList.toggle('clean-frame',clean)
  $('play').classList.toggle('ui-hidden',clean)
  show('lockMouse',mouse.state!=='off'&&!clean)
  canvas.style.cursor=''
  wakeControls()
  const watch=watching()
  if(air)cutToShot()
  show('broadcast',!!air&&!clean)
  show('airToggle',canDirect())
  show('airTalk',!!air)
  show('airMedals',!!air?.award&&air.phase.settled)
  write('airMedals',air?.phase.showReport?'颁奖':'本局战报')
  show('airFormat',!!air&&!(air.award&&air.phase.settled))
  write('airFormat',edited?'精编':'全程')
  $('airFormat').setAttribute('aria-pressed',String(edited))
  show('airSkip',!!air&&at===run.frames.length-1&&air.studio()?.kind==='review')
  $('airToggle').setAttribute('aria-pressed',String(!!air))
  show('airNext',!!air&&hasNext())
  show('openLayers',!air)
  const cockpit=watch&&camera===6
  const observer=watch&&camera===8
  $('play').classList.toggle('orbit-review',observer)
  $('play').classList.toggle('cockpit-review',cockpit)
  $('play').classList.toggle('ridge-review',watch&&tour?.route==='ridge'&&camera!==6)
  if(!cockpit)reviewLook.reset()
  if(!observer&&camera!==2)observation.reset()
  if(!cockpit&&!observer)folded=false
  show('foldBar',(cockpit||observer)&&!clean)
  if(cockpit||observer){
    const button=$('foldBar'),verb=folded?'展开':'收起'
    button.querySelector('span')!.textContent=verb
    button.title=verb+(replay?'回放栏':'观战栏')
    button.setAttribute('aria-label',button.title)
    button.setAttribute('aria-expanded',String(!folded))
  }
  canvas.title=clean?'':observer?'拖动环视，滚轮缩放，单击回正':cockpit?'拖动环视座舱，单击回正':''
  $('cam').title='选择视角（'+labels.watchCamera+'）'
  show('mapBtn',watch&&(!run.free||camera===2))
  show('mapRange',watch&&camera===2)
  $('mapBtn').setAttribute('aria-pressed',String(camera===2))
  write('mapRange',view.wideMap?'广域':'自动')
  show('chapters',!air&&replay&&!!chapters.length)
  show('bar',watch&&!clean&&!folded);show('scrub',replay)
  if(transport.hidden)displayMenu.close()
  show('escortBtn',replay&&tour?.route==='speed')
  show('swapFlight',replay&&tour?.route==='handling')
  if(tour?.route==='handling')write('swapFlight',run.frames[0].p[0].realistic?'切至经典':'切至拟真')
  write('escortBtn',camera===7?'切到追尾':'切到伴飞')
  show('backLive',replay);show('focus',!run.free);show('touch',!watch&&touch&&!clean)
  if(!practice15)show('take',!run.official)
  show('cupPin',!!run.reel)
  if(!practice15)write('take',run.free?'接管战机':focus?'接管红方':'接管蓝方')
  if(!practice15)$('take').title=labels.take+' · '+$('take').textContent
  if(touch&&!watch){
    const p=state.p[focus]
    show('tflaps',p.realistic)
    touchPad?.sync()
    show('td',!run.free)
    show('tm',!run.free&&kitCapacity(p)>0)
    show('tswap',hasPod(p.pack))
    show('tgroup',!run.free&&!!p.pack&&nextType(p.pack,p.missile)!==p.missile&&kitCapacity(p)>0)
  }
  document.querySelector<HTMLElement>('.tools')!.hidden=clean
  write('toggle',paused?'播放':'暂停');write('rateNormal',speed+'×')
  if(!air)write('cam','视角 · '+views[camera])
  $<HTMLButtonElement>('rateDown').disabled=stepRate(speed,-1)===speed
  $<HTMLButtonElement>('rateUp').disabled=stepRate(speed,1)===speed
  $('toggle').classList.toggle('playing',!paused)
  write('backLive',run.official?courtReturnLabel():fitting?'返回整备':openedLast?(run.lineup?'返回观战设置':run.featured?'返回名册':'返回大厅'):state.winner!==null?'返回结算':'返回现场')
  if(replay){
    input('slider').min=''+run.from;input('slider').max=''+(run.frames.length-1)
    input('slider').style.removeProperty('--played')
    write('duration',clock(run.frames.length-1))
  }
}
function nextCam(){
  if(watching()){
    wakeControls()
    displayMenu.close()
    picker.open('cam',{camera,solo:run.free})
    return
  }
  const cycle=blind?[0,3]:[0,3,6]
  camera=cycle[(cycle.indexOf(camera)+1)%cycle.length]
  syncBar()
  if(camera===2||clean)show('notice',false)
  else say('视角 · '+views[camera],920)
}
let lastView=0
function toggleMap(){
  if(!watching()||run.free&&camera!==2)return
  offAir()
  if(camera===2)camera=lastView
  else {lastView=camera;camera=2}
  show('notice',false);syncBar()
}
btn('mapBtn',toggleMap)
btn('escortBtn',()=>{
  controls.resetLook()
  camera=camera===7?0:7
  syncBar()
})
btn('mapRange',()=>{view.wideMap=!view.wideMap;syncBar()})
function switchFocus(){
  if(run.free||!watching())return
  offAir();focus=focus===0?1:0;syncBar()
  if(camera!==2&&!clean)say((focus?'红方':'蓝方')+' · '+names()[focus])
}
function pauseWatch(){
  if(!watching())return
  if(air)changing++
  if(replay&&at>=run.frames.length-1&&paused&&(!air||air.phase.settled)){at=run.from;resetPhase()}
  paused=!paused;sound.mute();syncBar()
}
function take(){
  if(practice15)return
  if(!watching())return
  if(run.official){say('裁判记录只供回看，不能直接接管');return}
  const branch=replay?at:state.tick
  if(run.frames[branch].winner!==null){say('请拖回比赛结束前再接管');return}
  const pilots:Slots=[...run.pilots]
  if(pilots[1-focus]==='user')pilots[1-focus]='hunter'
  pilots[focus]='user'
  start(pilots,run.free,run.seed,branch)
}
function replayOrigin(){
  return {run,camera,lastView,focus,speed,paused,wide:view.wideMap,clean,orbit:observation.pose,
    // Entering the pause menu already released the pointer. Returning
    // from its instant replay should behave like the regular resume button.
    captured:mouse.locked||modal==='paused',cursor:{...dest}}
}
function openReplay(mode:'all'|'recent'|'original'='all'){
  offAir()
  const now=replay?at:state.tick
  const compareAt=mode==='original'&&run.original?run.takenAt:undefined
  if(!replay)beforeReplay=replayOrigin()
  if(mode==='original'&&run.original){
    run=run.original
    view.liveries=run.liveries
    // Keep the pilot's seat across the fork, including the red aircraft.
    if(livePlayer!==null)focus=livePlayer
  }
  if(mode==='all'||!replay){paused=false;speed=1}
  clean=false
  if(mode==='all'&&camera!==2)camera=0
  at=mode==='recent'?Math.max(run.from,now-10*HZ):
    compareAt!==undefined?Math.max(run.from,compareAt-3*HZ):run.from
  clearEnd();replay=true
  sound.mute();release();dialog();show('notice',false)
  buildChapters();syncBar();accumulator=0
}
onClass('replayBtn',()=>openReplay())
btn('original',()=>openReplay('original'))
btn('pauseOriginal',()=>openReplay('original'))
btn('instant',()=>openReplay('recent'))
btn('last',()=>{
  if(!last)return
  run=last;game=openedLast=true;livePlayer=null;state=clone(run.frames[run.frames.length-1]);focus=run.pilots[1]==='user'?1:0
  view.liveries=run.liveries
  parking.suspend();show('play');show('lobby',false);openReplay()
})
function backLive(){
  offAir()
  if(run.official){returnToCourt();return}
  if(fitting){home(true);return}
  if(openedLast){if(run.featured||run.lineup)returnToBay();else home();return}
  if(!beforeReplay)return
  const origin=beforeReplay
  beforeReplay=undefined
  replay=false
  ;({run,camera,lastView,focus,speed,paused,clean}=origin)
  view.liveries=run.liveries
  view.wideMap=origin.wide
  observation.restore(origin.orbit)
  accumulator=0;lastTime=performance.now()
  sound.mute();release();syncBar()
  if(state.winner!==null)finish()
  else if(!watching()){
    if(!connectPad()){
      Object.assign(dest,origin.cursor)
      if(!touch)mouse.enter(origin.captured)
    }
  }
}
btn('backLive',backLive)
btn('focus',switchFocus);btn('toggle',pauseWatch);btn('cam',nextCam);if(!practice15)btn('take',take)
for(const [name,step] of [['rateDown',-1],['rateNormal',0],['rateUp',1]] as const){
  btn(name,()=>{speed=stepRate(speed,step);syncBar()})
}
input('slider').oninput=()=>{resetPhase();at=Number(input('slider').value);paused=true;sound.mute();syncBar()}
const filmWindow=new FilmWindow()
const screenReady=(now:number)=>filmWindow.canPaint(view.renderer.getContext(),view.paintGeneration,now)
function clearEnd(){
  filmWindow.resetClock()
  picker.close()
  ending=undefined;outro=0
  show('finale',false)
  $('play').classList.remove('ending')
}
function canWakeEndAudio(){return !obscured()&&(!ending||!paused||modal==='finish')}
function syncEndMusic(){
  sound.presentEnding(input('audio').checked&&!obscured(),paused,modal,ending)
}
function beginEnd(review=false,stop?:string|null,angle?:string|null){
  filmWindow.resetClock()
  const plan=ending=endingPlan(state,run.from,livePlayer,run.frames)
  outro=0;accumulator=0;paused=review&&plan.timed
  release();show('notice',false);show('windowStart',false)
  const node=$('finale'),scores=$('endScores')
  const wanted=cameras.findIndex(row=>row[0]===angle)
  endCamera=endingChoices(plan.winner!==2,!!plan.route).includes(wanted)?wanted:10
  endLook.reset();write('endCam',views[endCamera]);node.classList.toggle('inspect',endCamera===8)
  node.classList.toggle('byTime',plan.timed)
  node.classList.toggle('resolved',plan.timed)
  node.dataset.side=state.winner===2?'draw':state.winner===0?'blue':'red'
  write('endCaption',plan.timed?'时间到  /  剩余机况':'终场  /  最后一刻')
  $('skipEnd').firstChild!.textContent=review?'返回结算 ':'跳过 '
  $('skipEnd').querySelector('kbd')!.textContent=review?'Esc':'空格'
  $('skipEnd').setAttribute('aria-keyshortcuts',review?'Escape':'Escape Enter Space')
  show('endReview',review&&!plan.timed)
  $('endPhoto').title='拍摄终场画面（'+labels.photo+'）'
  show('endProgress',!review)
  input('endSeek').max=String(Math.round(plan.duration*1000))
  $('endTrack').style.setProperty('--mark',String(plan.pre/plan.duration))
  const stops:Record<string,number>={start:0,approach:Math.max(0,plan.pre-.115),contact:plan.pre,burst:plan.burst+.58,
    wide:(plan.route?.first??plan.wide)*.45,debris:plan.burst+1.43,fall:plan.burst+1.87}
  if(plan.route)stops.ride=plan.route.first+plan.route.travel*.55
  if(Number.isFinite(plan.flare))stops.flare=plan.flare
  if(Number.isFinite(plan.tear))stops.tear=plan.tear+.155
  if(Number.isFinite(plan.hero))stops.hero=plan.hero+.65
  if(review&&!plan.timed&&stop&&Object.hasOwn(stops,stop)){
    outro=Math.min(plan.duration,stops[stop])
    paused=true
  }
  syncEndMusic()
  write('holdEnd',paused?'继续':'暂停')
  write('endTime',arenas[state.p[0].map].name+'  ·  '+clock(state.tick))
  write('endVerdict',plan.verdict);write('endDetail',plan.detail)
  scores.replaceChildren()
  show('endScores',plan.timed)
  if(plan.timed){
    const ns=names()
    for(const id of [0,1] as const){
      const p=state.p[id],column=document.createElement('div')
      column.className=id?'red':'blue'
      const title=document.createElement('span'),life=document.createElement('b')
      title.textContent=(id?'红方':'蓝方')+'  /  '+ns[id]+' · '+fleet[p.jet].name
      life.textContent=p.life+'%'
      column.style.setProperty('--remaining',String(p.life/100))
      column.innerHTML=diagramSvg(p.jet,p)
      column.append(title,life,document.createElement('i'))
      const earlier=run.frames[plan.tick-HZ*30]
      if(earlier&&earlier.tick>=run.from){
        const change=document.createElement('small')
        change.textContent='最后 30 秒　'+earlier.p[id].life+'%  →  '+p.life+'%'
        column.append(change)
      }
      scores.append(column)
    }
  }
  $('play').classList.add('ending')
  $('play').classList.toggle('ui-hidden',clean)
  show('finale')
  lastTime=performance.now();dirty=true
  // Warm both actual output variants during a real lead-in. Direct seeks
  // stay lazy; no preflight on time decisions or collisions.
  if(plan.lead>0&&plan.pre-outro>.22)warmEnd(plan,endCamera)
}
function warmEnd(plan:Ending,angle:number){
  const final=run.frames[plan.tick]
  if(!final||!endPortrait(final,director(plan,plan.pre,angle).film,0,false,false))return
  requestAnimationFrame(()=>setTimeout(()=>{
    if(obscured()||!(ending===plan&&outro<plan.pre-.12||air?.finish===plan&&at<plan.tick))return
    try{view.warmPortrait(input('stable').checked||lowerFlash.matches?undefined:plan)}catch{/* Direct drawing is still possible. */}
  },0))
}
function soundFinish(plan:Ending,before:number,now:number,angle:number,contact=false){
  const crosses=(time:number)=>before<time&&now>=time
  if(plan.route&&crosses(plan.route.release)&&director(plan,now,angle).film.cut==='shoulder')
    sound.finale('departure')
  if(contact||crosses(plan.pre))sound.finalImpact(state)
  const path=plan.paths![plan.subject]
  if(crosses(plan.burst))sound.finale(path.kind,plan.ignition,path.side)
  if(crosses(plan.tear))sound.finale('tear',false,path.side)
  if(crosses(plan.hero)&&director(plan,now,angle).film.cut==='hero')sound.finale('pass')
}
const lowerFlash=matchMedia('(prefers-reduced-motion: reduce)')
lowerFlash.addEventListener('change',()=>{if(ending||air?.finish)dirty=true})
function paintFinish(plan:Ending,outro:number,endCamera:number,actual?:{image:Match,renderTick:number}){
  const shot=endingShot(plan,run.frames,outro)
  // During the replay approach only borrow the framing. Never substitute
  // the terminal sequence's retimed simulation frame for the slider tick.
  if(actual){shot.image=actual.image;shot.renderTick=actual.renderTick}
  const scene=director(plan,outro,endCamera),{film}=scene
  const mode=plan.timed?camera:scene.mode,id=plan.timed?focus:scene.id
  // The recorded impact happens before the post-roll starts. Its light
  // must advance on the existing display clock, also while motion is held.
  const age=outro-plan.pre,auto=endCamera===10
  const portrait=endPortrait(shot.image,film,age,auto,input('stable').checked||lowerFlash.matches)
  const meter=crossExposure(run.frames[plan.tick],film,age,auto)
  view.draw(shot.image,run.frames,id,mode,0,true,mode===8?endLook.pose:[0,0],shot.effect,null,
    false,shot.renderTick,0,false,false,false,mode===1?shot.close:undefined,film,portrait,meter,auto?plan:undefined)
  return {shot,film,mode,id}
}
function drawEnd(plan:Ending){
  const start=performance.now()
  const {shot,film}=paintFinish(plan,outro,endCamera)
  if(bench)stats.textContent='终场 '+fps+' FPS · 主线程 '+(performance.now()-start).toFixed(1)+' ms · '+
    view.renderer.info.render.calls+' 调用 · 3D '+Math.round(view.budget.scale*100)+'% · '+outro.toFixed(2)+' s'
  filmWindow.submitted(performance.now())
  if(!plan.timed){
    const caption='终场  /  '+endingCaption(plan,outro,film.cut)
    if($('endCaption').textContent!==caption)write('endCaption',caption)
    const line=film.cut==='hero'?plan.closing:plan.detail
    if($('endDetail').textContent!==line)write('endDetail',line)
  }
  $('finale').classList.toggle('resolved',shot.reveal)
  $('endProgress').style.transform='scaleX('+Math.min(1,outro/plan.duration)+')'
  if(!$('endReview').hidden){
    // Show time in the recording before the last tick, not the stretched
    // duration of slow motion. Only the aftermath uses presentation time.
    const offset=outro<plan.pre?(shot.renderTick-plan.tick)/HZ:outro-plan.pre
    input('endSeek').value=String(Math.round(outro*1000))
    write('endOffset',endingOffset(offset))
  }
}
btn('skipEnd',()=>{if(ending)finish()})
btn('reviewEnd',()=>{dialog();beginEnd(true)})
function seekEnd(t:number,hold=true){
  if(!ending||$('endReview').hidden)return
  filmWindow.resetClock()
  outro=Math.min(ending.duration,Math.max(0,t))
  paused=hold
  // This branch is reached only by the play/restart controls, never a seek.
  if(!hold&&navigator.userActivation?.isActive&&canWakeEndAudio()&&input('audio').checked&&!sound.ctx)sound.kick(false)
  syncEndMusic()
  lastTime=performance.now();dirty=true
  write('holdEnd',paused?outro===ending.duration?'播放':'继续':'暂停')
}
btn('holdEnd',()=>seekEnd(ending&&outro>=ending.duration?0:outro,!paused))
btn('endContact',()=>{if(ending)seekEnd(ending.pre)})
btn('restartEnd',()=>seekEnd(0,false))
btn('endCam',()=>{
  if(!ending||$('endReview').hidden)return
  seekEnd(outro)
  picker.open('endCam',{camera:endCamera,solo:false,won:ending.winner!==2,flight:!!ending.route})
})
input('endSeek').oninput=()=>{
  const ms=input('endSeek').valueAsNumber
  if(ending)seekEnd(ms===Math.round(ending.pre*1000)?ending.pre:
    ms===Math.round(ending.duration*1000)?ending.duration:ms/1000)
}
function reviewMoment(tick:number,seat?:Slot){
  if(!run.frames[tick]||state.winner===null)return
  openReplay()
  at=tick
  focus=livePlayer??seat??focus
  camera=livePlayer===null?(linkedView('pair',false)??0):0
  paused=false
  lastTime=performance.now()
  accumulator=0;dirty=true
  syncBar()
}
function finish(){
  clearEnd()
  const w=state.winner,ns=names()
  const result=w===2?'平局':w===0?'蓝方获胜':'红方获胜'
  const start=run.takenAt===undefined?undefined:run.frames[run.takenAt]
  write('outcome',start?'接管练习结束':livePlayer===null||w===2?result:w===livePlayer?'胜利':'落败')
  const margin=Math.abs(state.p[0].life-state.p[1].life)
  const gap=state.reason==='时间结束'?'   /   机况相差 '+margin+' 个百分点':''
  const interval=start?result+'   /   驾驶时长 '+practiceDuration(state.tick-start.tick)+'\n':''
  write('summary',interval+arenas[state.p[0].map].name+'   /   '+state.reason+'   /   '+clock(state.tick)+gap)
  const point=livePlayer===null?undefined:practicePoint(run.frames,run.from,livePlayer,run.takenAt)
  const opponent=dareTarget()
  show('finishDare',!!opponent)
  if(opponent)write('finishDare','驾驶我的战机挑战'+crew[opponent].callsign)
  show('backAces',!!run.featured||!!run.lineup)
  write('backAces',bayTitle())
  show('aceResult',!!run.featured)
  if(run.featured){
    const id=run.featured
    const kind=run.scored&&run.takenAt===undefined?
      recordLine(records.score(id))+(records.volatile()?'　仅本页':''):run.takenAt!==undefined||run.pilots.includes('user')?'接管练习 · 不计战绩':'观战 · 不计战绩'
    write('aceResult',(isSkyId(id)?'苍穹杯':isCompetitive(id)?'竞技王牌':united?'飞行员挑战':'王牌挑战')+'　/　'+challengeName(id)+'　·　'+kind)
  }
  show('practice',point!==undefined)
  if(point!==undefined)write('practice','从 '+clock(point)+' 重飞我的战机')
  show('original',!!run.original)
  $('stats').replaceChildren()
  const report=analyseFlight(run.frames,run.takenAt??run.from,livePlayer)
  drawDebrief($('flightStory'),report,reviewMoment)
  for(const i of [0,1] as const){
    const p=state.p[i],div=document.createElement('div')
    div.className='row '+(i?'red':'blue')
    div.innerHTML='<div class="resultModel">'+diagramSvg(p.jet,p)+'</div>'
    const before=start?.p[i]
    const health='机况 '+(before?before.life+'% → ':'')+p.life+'%'
    const attempts=kitCapacity(p)-p.rockets
    const detail=before?'本段变化 '+(p.life-before.life)+' 个百分点':
      gunLine(p)+'　导弹 '+(attempts?p.rocketHits+'/'+attempts:'—')
    const flight=report?.flight[i]
    const speeds=flight?'　均速 '+flight.mean+' · 峰值 '+flight.peak+' km/h':''
    const activity=flight?(flight.returns?'　回场 '+flight.returns+' 次':'')+(flight.changes?'　换组 '+flight.changes+' 次':''):''
    const title=(i?'红 · ':'蓝 · ')+ns[i]+' · '+fleet[p.jet].name
    const config=kitName(originalKit(p))
    const pilot=run.pilots[i]
    for(const txt of [title,config,health+speeds,detail+activity]){
      const span=document.createElement('span');span.textContent=txt;div.append(span)
      if(txt===title&&(pilot==='rookie'||pilot==='hunter'||pilot==='ace')&&!run.crossing){
        const style=document.createElement('small')
        style.textContent=run.drill&&i===1?drillName[run.drill]:run.training&&i===1?trainingLevels[pilot].name:flyingStyles[pilot].name
        style.title=run.drill&&i===1?'固定开局，靶机无武装':run.training&&i===1?trainingLevels[pilot].note:flyingStyles[pilot].notes[p.jet]
        span.append(style)
      }
      if(txt===health+speeds&&flight)span.title='累计爬升 '+flight.climb+' 米'
    }
    $('stats').append(div)
  }
  dialog('finish')
  if(input('audio').checked)sound.click()
}
function switchEquipment(id:'cycleStore'|'swapPod'){
  if(!driving())return
  if(id==='cycleStore'){
    const p=state.p[focus]
    const choice=p.stock?nextType(p.stock,selectedStore??p.queued??p.missile):undefined
    if(!choice||choice===p.missile&&!(p.queued||selectedStore))say(p.rockets?'仅剩一种挂载':'没有可切换的挂载',760)
    else{
      selectedStore=choice;launchTap=false
      say((!e6.isE6(p)&&(p.flight||p.salvo)&&choice!==p.missile?'下一组 · ':'挂载 · ')+missiles[choice].name,860)
    }
  }
  if(id==='swapPod'){
    const p=state.p[focus]
    if(!hasPod(p.pack))say('未安装双岚吊舱',720)
    else{
      selectedPod=!(selectedPod??p.podLinked)
      say(selectedPod?'双岚联动 · 开':p.podBurst?'双岚 · 本轮结束后停火':'双岚联动 · 关',820)
    }
  }
}
function requestFlaps(){
  if(!driving())return
  const a=state.p[focus]
  if(!a.realistic){say('这段旧版飞行不支持襟翼');return}
  flapToggle=!flapToggle
  const on=flapToggle?!a.flaps:a.flaps
  say(!on?'襟翼收回':availableFlap(a)<.005?'襟翼待放 · 减速后展开':'襟翼展开',1150)
}
function requestReload(){
  if(!driving())return
  const a=state.p[focus]
  if(e6.isE6(a)&&a.gun==='laser'){say(united?'星弦 · 无需装填':'星弦无需装填 · 松开散热',800);return}
  if(a.reload)return
  if(a.ammo>=guns[a.gun].clip){say('主武器已满',650);return}
  if(a.burst){say('连发中',500);return}
  refill=true
}
function requestLaunch(){
  if(run.free||watching()||modal||!game||ending||loading)return
  const a=state.p[focus],b=state.p[1-focus]
  const modern=e6.isE6(a)
  const range=modern?e6.rangeStatus:rangeStatus
  if(a.salvo)say('叠羽第二枚即将离架',460)
  else if(!modern&&a.flight)say('当前挂载仍在飞行',520)
  else if(a.rockets===0)say(kitCapacity(a)?'导弹已耗尽':'本局未携带导弹',680)
  else if(!modern&&a.missile==='horizon'&&a.warming)say('长空预热中，可换组',550)
  else if(modern&&a.recycle>0)say('挂架准备中',550)
  else if(!modern&&readyIn(a)>0)say(a.missile==='horizon'?'长空恢复中，可换组':'挂载恢复中',550)
  else if(!inSight(a,b))say('对手不在视野内',720)
  else if(a.lock===(modern?e6.missiles:missiles)[a.missile].lock)launchTap=true
  else if(range(a.missile,relative(a,b).range)<0)say('长空 · 目标过近',720)
  else if(range(a.missile,relative(a,b).range)>0)say('目标过远',720)
  else say('等待金色锁定提示',720)
}
function requestDecoy(){
  if(!driving())return
  const a=state.p[focus]
  if(!a.flares)say('本局诱饵已用尽',740)
  else if(a.flareCD)say('诱饵冷却  '+(a.flareCD/HZ).toFixed(1)+' 秒',580)
  else decoy=true
}
// Target selection is separate from changing stores and looking at a rival.
// In a duel there is no second candidate. Never reset the current lock.
function requestNextTarget(){
  say(state.free?'自由飞行没有目标':'当前只有一个目标',850)
}
function manualInput(now:number):Action|null{
  const self=state.p[focus]
  const active=padMode()
  const controller=active?flightPad.poll(navigator,input('padInvert').checked,deadZone(),now):undefined
  // Polling can see an unplug before the browser sends its disconnect event.
  if(active&&!padMode())return null
  if(active){
    const canLook=flightPad.ready&&!controls.freeLook&&!keyset.has('rear')
    targetHold.held(canLook?flightPad.current:undefined,now)
    if(targetHold.cycleTarget)requestNextTarget()
  }
  // LB+RB levels only while held. Expert control resumes on release so the
  // pilot can recover attitude and keep manoeuvring without re-entering it.
  if(controller?.level&&manual&&!padLevelShown){padLevelShown=true;say(united?'回正中':'回正中 · 松开继续专家操控',900)}
  if(!controller?.level)padLevelShown=false
  if(controller?.cycleStore)switchEquipment('cycleStore')
  if(controller?.swapPod)switchEquipment('swapPod')
  if(controller?.toggleFlaps)requestFlaps()
  if(controller?.reload)requestReload()
  if(controller?.missile)requestLaunch()
  if(controller?.flare)requestDecoy()
  if(liveSky)liveSky.protect=input('lowAssist').checked
  const guide=controls.steer(self,manual,stick,controller)
  const a:Action={...guide,flaps:flapToggle?!self.flaps:self.flaps,fire:shoot||tap||keyset.has('fire')||!!controller?.fire,gunAssist:input('gunAssist').checked,
    missile:launchTap,flare:decoy,reload:refill,zoom:keyset.has('zoom'),lowAssist:input('lowAssist').checked,
    select:selectedStore,pod:selectedPod}
  selectedStore=undefined;selectedPod=undefined
  flapToggle=false
  decoy=refill=tap=launchTap=false
  return a
}
function checkInputs(){
  const block=Math.floor(state.tick/BRAIN)
  if(readyAt===block)return true
  if(calculating)return false
  const pending:Promise<void>[]=[],version=cycle
  for(const i of [0,1] as const){
    if(i===livePlayer||run.free)continue
    if(run.drill&&i===1){actions[i]=drone(run.drill,state.tick);continue}
    const observation=sense(state,i),program=brains[i]
    if(program){
      const context=(run.lineup?.names[i]??label(run.pilots[i]))+' · '+(i?'红方':'蓝方')+' · '+observation.time.toFixed(1)+' 秒'
      pending.push(program.request({view:observation}).then(a=>{if(cycle===version)actions[i]=a})
        .catch(e=>{throw Error(context+' · '+errorDetail(e))}))
    }else{
      const pilot=run.simulate.bot??bot
      actions[i]=run.training&&i===1?trainingPilot(observation,run.pilots[i] as typeof players[number],pilot):pilot(observation,run.pilots[i] as Pilot)
    }
  }
  if(!pending.length){readyAt=block;return true}
  calculating=true
  Promise.all(pending).then(()=>{if(cycle===version){readyAt=block;calculating=false}})
    .catch(e=>{if(cycle===version)fail(e)})
  return false
}
let frames=0,base=0,fps=0
function targetHeld(){
  if(flight131){
    applyTarget(keyboardTarget.poll(performance.now()))
    return driving()&&!state.free&&!controls.freeLook&&!keyset.has('rear')&&
      (pinnedView||targetHold.active)&&inSight(state.p[0],state.p[1])
  }
  if(!driving()||controls.freeLook||keyset.has('rear')){
    pinnedView=false
    targetHold.reset()
    return false
  }
  if(state.free)return false
  if(pinnedView&&!inSight(state.p[0],state.p[1]))pinnedView=false
  return targetHold.active||(input('toggleView').checked?pinnedView:keyset.has('targetView'))
}
function displayFrame(s:Match){
  const fraction=accumulator/STEP,post=!!air&&s.winner!==null
  const rendered=paused||modal||loading||post?s:(replay?replayBetween:interpolate)(run.frames[s.tick-1],s,fraction)
  return {post,rendered,renderTick:rendered===s?s.tick:s.tick-1+fraction}
}
// The broadcast and the shutter must render the same scene, including
// review shots whose clock differs from the official end-of-match tick.
function paintBroadcast(rendered:Match,renderTick:number,studio?:StudioShot){
  if(studio){
    const {tick,shot:cut}=studio,n=Math.ceil(tick)
    const image=replayBetween(run.frames[n-1],run.frames[n],tick-n+1)
    view.broadcastShot=cut
    view.draw(image,run.frames,cut.focus,cut.mode,0,true,[0,0],0,null,false,tick,0,false,false,false)
    return {id:cut.focus}
  }
  if(air?.finish&&air.finish.tick-renderTick<Math.min(air.finish.tail,13)){
    const plan=air.finish,post=rendered.winner!==null
    const when=post?Math.min(plan.duration,plan.pre+air.phase.elapsed):
      Math.max(plan.wide,plan.pre-(plan.tick-renderTick)/(HZ*.4))
    return paintFinish(plan,when,10,post?undefined:{image:rendered,renderTick})
  }
}
function draw(){
  if(ending){drawEnd(ending);return}
  if(air)cutToShot()
  placeBar()
  const s=replay?run.frames[at]:state
  $('play').classList.toggle('closing',!!closingTime(s))
  if(replay){
    if(chapters.length)updateChapter()
    const slider=input('slider')
    if(slider.valueAsNumber!==at||!slider.style.getPropertyValue('--played')){
      slider.value=String(at)
      slider.style.setProperty('--played',100*(at-run.from)/Math.max(1,run.frames.length-1-run.from)+'%')
    }
    if($('elapsed').textContent!==clock(at))write('elapsed',clock(at))
    if(!practice15)($('take') as HTMLButtonElement).disabled=s.winner!==null
  }else if(!practice15)($('take') as HTMLButtonElement).disabled=false
  const orbit=keyset.has('rear')?Math.PI:0
  const startFrame=performance.now()
  const {post,rendered,renderTick}=displayFrame(s)
  const tracking=tour?.route==='tracking'||tour?.route==='bank'||tour?.route==='power'||tour?.route==='ridge'||tour?.route==='handoff'||tour?.route==='clock'||tour?.route==='diagonal'
  const gesture=tour?.route==='ridge'?(s.tick<15*HZ?'快速上下拉':s.tick<16.25*HZ?'向下拉':'鼠标静止'):
    tour?.route==='diagonal'?diagonalCue(s.tick):tour?.route==='clock'?clockCue(s.tick,rendered.p[0].rollVelocity):
    tour?.route==='handoff'?handoffCue(s.tick):tour?.route==='power'?powerCue(s.tick):tracking?trackingCue(s.tick,tour?.route==='bank'):''
  const handling=tracking||tour?.route==='handling'||tour?.route==='flaps'
  const indicators=driving()&&focus===livePlayer?cockpitIndicators(rendered,focus):undefined
  const wasTracking=view.targetView.active
  // Do not flash an AI's internal steering cue on and off in a replay.
  const recordedCursor=run.free||run.pilots[focus]==='user'&&s.tick>=(run.takenAt??0)
  const studio=post?air!.studio():undefined
  if(air){
    const skip=studio?.kind==='review'
    if($('airSkip').hidden===skip)show('airSkip',skip)
  }
  const broadcast=air&&paintBroadcast(rendered,renderTick,studio)
  if(broadcast){
    focus=broadcast.id
    if(studio?.kind==='review'&&!modal&&!paused&&!obscured()&&input('audio').checked){
      sound.step(run.frames[Math.floor(studio.tick)],focus,false,undefined,run.frames)
    }
  }else view.draw(blind?blindView(rendered):rendered,run.frames,focus,camera,orbit,input('stable').checked,gaze(rendered),replay?.53:0,
    driving()?controls.displayCursor(rendered.p[focus]):recordedCursor?undefined:null,
    !paused&&!loading&&!modal&&input('groundMotion').checked,renderTick,reviewBlend(watching(),clean,(renderTick-chaseEntry)/HZ),
    !air&&!clean&&(!watching()||hud.review.guides),targetHeld(),!paused&&!loading&&!modal)
  if(liveSky&&driving()&&liveSky.using(state.p[focus])&&!touch)flightTrace?.frame(state.tick,rendered.p[focus],liveSky,String(camera),view.sky,mouse.locked,Number(input('sens').value))
  if(wasTracking!==view.targetView.active)show('windowStart',windowStart.waiting&&!view.targetView.active)
  hud.eventLabel=run.invited?invitation?.heading:isSkyId(run.featured)?
    '苍穹杯 · '+halfName(skyEntry(run.featured).half)+(replay?' 回放':''):undefined
  hud.gEffects=input('gEffects').checked
  hud.energy=run.simulate===practiceStep
  hud.turnTrace=tour?.trace
  hud.mouseStick=driving()&&manual&&!touch&&!padMode()&&!controls.springStick?controls.direct:undefined
  hud.pendingTurn=driving()&&controls.aimingAfterKeys
  if(air&&!clean){
    const rate=autoPace()?air.edit.beats[at]:speed
    const line=air.render(rendered,view,focus,view.broadcastShot!,renderTick,rate,autoPace(),announcer.captions,studio)
    const onTime=line?.topic==='终场'?air.phase.elapsed-air.resultsAt()<.55:!!line&&renderTick-line.tick<HZ*.5*rate
    if(!modal)announcer.speak(line,onTime,!paused&&!loading&&!air.phase.transition&&speed===1&&(!post||!!line))
  }
  hud.draw(rendered,view,focus,camera,names(),watching(),replay,clean||!!air,run.frames,input('fps').checked?fps:0,touch&&!watching(),controlLabel(),showCue(),tracking||input('flightPath').checked,
    handling,gesture,indicators,padMode(),tour?.comparison?.[s.tick])
  if(touchPad&&driving())touchPad.sync()
  if(bench)stats.textContent='绘制 '+fps+' FPS · 屏幕回调 '+refreshRate+' Hz · 主线程 '+(performance.now()-startFrame).toFixed(1)+' ms · '+view.renderer.info.render.calls+' 调用 · '+view.renderer.info.render.triangles+' 面 · 3D '+Math.round(view.budget.scale*100)+'% · 游戏 '+(s.tick/HZ).toFixed(2)+' s · 空场 '+idleRate+' FPS'
  if(!post&&!modal&&!paused&&!obscured()&&input('audio').checked){
    // Contact, smoke and sound all wait for the same completed replay frame.
    const audible=replay&&renderTick<s.tick?run.frames[s.tick-1]??s:s
    sound.step(audible,focus,camera===6&&!orbit,indicators,run.frames)
  }
}
const bench=!blind&&location.search.includes('bench=1')
const fixedResolution=bench&&new URLSearchParams(location.search).get('fixed')==='1'
const stats=document.createElement('output')
let idleStart=0,idleFrames=0,idleRate=0,refreshRate=0,refreshStart=0,refreshCount=0
if(bench){
  stats.style.cssText='color:#fff;background:#031427ce;position:fixed;left:10px;bottom:3px;font:14px monospace;pointer-events:none;z-index:11'
  document.body.append(stats)
}
// The simulation uses wall time in fixed increments. Painting follows display
// callbacks normally. A visible tab with starved callbacks uses a timed update.
let lastPaint=0,lastRefresh=0
const menuPad=new MenuPad()
let padScreen=''
const clearPadFocus=()=>document.body.classList.remove('padFocus')
window.addEventListener('pointerdown',clearPadFocus,true)
window.addEventListener('keydown',e=>{if(e.isTrusted)clearPadFocus()},true)
function pollMenu(now:number){
  const pad=standardPad(navigator,flightPad.index)
  const screen=!pad||loading||document.hidden||!document.hasFocus()?'':prep.envelope.active?'envelope':modal||
    (!game?(currentBay()||($('prep').hidden?'lobby':'prep')):picker.active?'reviewMenu':displayMenu.active?'layerMenu':
      ending?'finale':watching()?'bar':'flight')
  const key=menuPad.poll(pad,screen,now)
  if(!screen){
    if(padScreen)clearPadFocus()
  }else if(key||screen!==padScreen&&document.body.classList.contains('padFocus')){
    document.body.classList.add('padFocus')
    if(screen==='bar')wakeControls()
    if(screen==='envelope')prep.envelope.pad(key)
    else navigate(screen,key)
  }
  padScreen=screen
}
function loop(){
  requestAnimationFrame(loop)
  if(landscape.blocked)return
  const task=missions()
  if(task?.active){task.render?.(performance.now());return}
  const now=performance.now()
  lastRefresh=now;refreshCount++
  if(now-refreshStart>950){
    refreshRate=Math.round(1000*refreshCount/(now-refreshStart))
    refreshStart=now;refreshCount=0
  }
  pollMenu(now)
  advance(now,true)
}
function advance(time:number,paint:boolean){
  const dt=clamp((time-lastTime)/1000,0,.75)
  lastTime=time
  if(!game||loading||modal){
    // A resize clears both drawing buffers. Paint the held frame once, without
    // stepping the simulation, consuming input or keeping the GPU active.
    if(game&&!loading&&modal&&modal!=='error'&&dirty&&paint&&!document.hidden){
      if(ending&&!screenReady(time))return
      dirty=false
      try{draw();lastPaint=time}catch(e){fail(e)}
    }
    if(bench && !loading){
      if(!idleStart)idleStart=time
      idleFrames++
      if(time-idleStart>=750){
        idleRate=Math.round(1000*idleFrames/(time-idleStart))
        stats.textContent='未渲染场景 · '+idleRate+' FPS'
        idleStart=time;idleFrames=0
      }
    }
    return
  }
  if(document.hidden)return
  try{
    controls.center(dt,manual)
    for(const look of reviewAngles)if(look.step(dt))dirty=true
    if(ending){
      if(!paint||time-lastPaint<3)return
      const before=outro
      if(!paused){
        const elapsed=filmWindow.advance(view.renderer.getContext(),view.paintGeneration,time,dt,!!$('endReview').hidden)
        if(elapsed===undefined)return
        outro=advanceEnding(ending,outro,elapsed)
      }
      if(outro>=ending.duration&&!paused){
        if($('endReview').hidden){finish();return}
        seekEnd(ending.duration)
      }
      if(!ending.timed&&input('audio').checked&&!paused)soundFinish(ending,before,outro,endCamera)
    }else if(air&&at===run.frames.length-1){
      if(!paused)rollCredits(dt)
    }else if(air&&!paused){
      const pos=at+accumulator/STEP
      const next=autoPace()?playThrough(air.edit,pos,dt):Math.min(run.frames.length-1,pos+dt*speed*HZ)
      at=Math.floor(next);accumulator=(next-at)*STEP
      if(at===run.frames.length-1){
        air.phase.include=autoPace()&&!!air.edit.insert&&!clean
        accumulator=0;dirty=true
        sound.endScene(input('audio').checked&&!document.hidden,true)
      }
    }else if(!paused){
      accumulator=Math.min(3,accumulator+dt*speed)
      while(accumulator>=STEP){
        if(replay){
          at=Math.min(at+1,run.frames.length-1)
          if(at>=run.frames.length-1){paused=true;sound.mute();syncBar();accumulator=0;break}
        }else{
          if(!checkInputs())break
          if(livePlayer!==null){
            const inputFrame=manualInput(time)
            if(!inputFrame){pausePilot();return}
            actions[livePlayer]=inputFrame
          }
          run.simulate(state,actions)
          if(run.free&&state.p[focus].respawned){
            const before=run.frames[state.tick-1].p[focus]
            dest.rebase(before,state.p[focus],innerWidth,innerHeight,camera,input('stable').checked)
            say('触地  ·  已重新升空',1800)
          }
          run.frames.push(clone(state))
          if(run.free&&state.tick>HZ*180)delete run.frames[run.from++]
          if(state.winner!==null){
            records.award(run,state.winner)
            beginEnd();break
          }
        }
        accumulator-=STEP
      }
    }
    if(paint&&time-lastPaint>=3&&(!paused||dirty)){
      // Admission also applies to a seek or the first picture of a newly
      // finished match. Leave dirty set until a drawing can actually begin.
      if(ending&&!screenReady(time))return
      frames++
      if(time-base>650){
        const elapsed=time-base
        fps=Math.round(frames*1000/elapsed);frames=0;base=time
        if(elapsed<1050&&!paused&&!fixedResolution&&input('adaptive').checked&&view.budget.observe(fps))view.rescale()
      }
      draw();lastPaint=time;dirty=false
    }
  }catch(e){fail(e)}
}
const canvas=$<HTMLCanvasElement>('hud')
const windowStart=new WindowStart()
const mouse=new FlightMouse(canvas,updateMouse,pausePilot,()=>labels.lock,()=>input('rawMouse').checked)
mouse.motion.orbit=!!liveSky
function controlLabel(){
  if(watching())return ''
  if(state.p[focus].returnTurn||state.p[focus].returnDive)return '自动回场'
  if(view.targetView.active){
    const held=(['pull','dive','bankLeft','bankRight','yawLeft','yawRight'] as const).filter(k=>keyset.has(k))
    return '目标视角'+(held.length?' · '+held.map(k=>labels[k]).join('+'):'')
  }
  if(controls.override(manual))return controls.aimingAfterKeys?'松键转向白圈':controls.looking(manual)?'键盘接管 · 环视':'键盘接管'
  if(controls.freeLook)return '自由视角'
  if(padMode()){
    if(!flightPad.ready)return '请松开手柄按键并回中'
    return manual?'手柄 · 专家滚转':'手柄 · 辅助转向'
  }
  if(touch&&manual)return '触控专家'
  return ''
}
function pausePilot(){
  if(loading&&mouse.state!=='off'){suspendOnStart=true;return}
  if(driving())dialog('paused')
}
function pilotHint(){
  if(padMode())return padLaunchHint
  if(prefersPad())return '未检测到手柄，暂用键鼠  ·  连接后暂停再继续'
  if(mouse.state==='unsupported')return '当前浏览器仅支持窗口内操控'
  if(mouse.state==='failed')return '窗口内可操控  ·  按 '+labels.lock+' 尝试锁定鼠标'
  return '按 '+labels.lock+' 或点右上角锁定鼠标  ·  Esc 暂停'
}
function updateMouse(status:LockState){
  const visible=status!=='off'&&!clean
  show('lockMouse',visible)
  const button=$<HTMLButtonElement>('lockMouse')
  const locked=status==='locked'
  if(locked||!visible)windowStart.accept()
  else if(status==='ready'||status==='unsupported')windowStart.reset()
  const windowed=status==='failed'||status==='unsupported'
  show('windowStart',windowStart.waiting&&!view?.targetView.active)
  canvas.classList.toggle('unlocked',status!=='off'&&!locked)
  button.disabled=locked||status==='pending'||status==='unsupported'
  button.dataset.state=status
  const text=locked?'鼠标已锁定':status==='pending'?'锁定鼠标中':status==='unsupported'?'窗口内操控':'锁定鼠标'
  write('lockText',text)
  button.title=locked?'鼠标已锁定，按 Esc 释放并暂停':status==='unsupported'?'请在独立浏览器窗口中打开':
    mouse.hint||'锁定鼠标 ('+labels.lock+')'
  if(locked&&driving())show('notice',false)
  if(windowed&&driving()&&!windowStart.waiting)say(pilotHint(),5200)
}
btn('lockMouse',()=>{if(driving())mouse.request()})
canvas.onwheel=e=>{
  if(game&&!modal&&!loading&&watching()&&camera===8){
    e.preventDefault()
    observation.zoom(wheelPixels(e))
    return
  }
  if(game&&!modal&&!loading&&watching()&&camera===2&&e.deltaY){
    e.preventDefault()
    view.wideMap=e.deltaY>0;syncBar();return
  }
  if(modal||!game||loading||watching()||ending)return
  e.preventDefault()
  if(!e.deltaY)return
  const id=bindingFor(bindings,e.deltaY<0?'WheelUp':'WheelDown',false)
  if(id==='powerUp'||id==='powerDown')controls.wheel(id==='powerUp'?-1:1)
}
function pickPilot(e:MouseEvent){
  if(!game||loading||modal||ending||clean||!watching()||run.free||camera!==2||!view.map)return null
  return pickOverhead(view.map,e.clientX,e.clientY)
}
function wheelPixels(e:WheelEvent){return e.deltaY*(e.deltaMode===1?22:e.deltaMode===2?innerHeight:1)}
function dragView(surface:HTMLElement,getLook:()=>ReviewLook|undefined){
  let active:ReviewLook|undefined
  let tap:{id:number,x:number,y:number}|undefined
  surface.onpointerdown=e=>{
    if(!game||modal||loading||e.button!==0||active||(e.target as Element).closest('button,input,#endReview'))return
    if(clean&&(watching()||ending)&&e.isPrimary)tap={id:e.pointerId,x:e.clientX,y:e.clientY}
    const look=getLook()
    if(!look?.start(e.pointerId,e.clientX,e.clientY))return
    active=look
    surface.setPointerCapture(e.pointerId)
    surface.style.cursor='grabbing'
    e.preventDefault()
  }
  surface.onpointermove=e=>{
    if(tap?.id===e.pointerId&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>=4)tap=undefined
    if(surface===canvas&&mouse.locked&&driving())mouse.motion.collect(e)
    if(active?.move(e.pointerId,e.clientX,e.clientY,innerHeight))dirty=true
  }
  const end=(e:PointerEvent)=>{
    const restore=clean&&tap?.id===e.pointerId&&e.type==='pointerup'&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<4
    if(tap?.id===e.pointerId)tap=undefined
    active?.end(e.pointerId,restore||e.type!=='pointerup')
    if(!active?.dragging){
      active=undefined
      if(surface.style.cursor==='grabbing')surface.style.cursor=''
    }
    if(restore)toggleInterface()
  }
  surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=end
}
dragView(canvas,()=>ending||!watching()?undefined:camera===8?observation:camera===6?reviewLook:undefined)
dragView($('finale'),()=>ending&&endCamera===8?endLook:undefined)
$('finale').onwheel=e=>{
  if(!ending||endCamera!==8)return
  e.preventDefault();endLook.zoom(wheelPixels(e))
}
canvas.onmousemove=e=>{
  if(game&&watching()&&camera===2){
    canvas.style.cursor=pickPilot(e)===null?'':'pointer'
    return
  }
  if(modal||!game||loading||watching()||ending)return
  if(touch||padMode()&&!controls.looking(manual))return
  const locked=mouse.locked
  if(locked!==(mouse.state==='locked'))return
  const {dx,dy}=locked||liveSky&&e.isTrusted?mouse.motion.read(e):{dx:e.movementX,dy:e.movementY}
  if(!dx&&!dy){
    // A filtered report has zero effective motion but is still crucial
    // evidence in a local white-ring trace.
    if((e.movementX||e.movementY)&&liveSky?.using(state.p[focus]))flightTrace?.input(e,0,0)
    return
  }
  // Do not store a second free-look drag behind a held target camera.
  if(view.targetView.active&&controls.override(manual)&&!controls.freeLook)return
  if(!locked&&windowStart.waiting){
    const steer=windowStart.steer(e.clientX,e.clientY,dx,dy,innerWidth,innerHeight)
    show('windowStart',windowStart.waiting&&!view?.targetView.active)
    if(!steer)return
  }
  const a=state.p[focus]
  const bank=pointerBank(a,camera,input('stable').checked)
  const free=locked||manual||controls.freeLook||controls.override(manual)
  const stretch=!free&&liveSky?.using(a)
  const travel=stretch?windowAxis(e.clientX,dx,innerWidth,innerHeight):
    free||Math.abs(Math.sin(bank))>.12?dx:windowSweep(e.clientX,dx,innerWidth,innerHeight)
  const vertical=stretch?windowAxis(e.clientY,dy,innerHeight,innerHeight):dy
  if(liveSky?.using(a))flightTrace?.input(e,travel,vertical)
  controls.pointer(a,travel,vertical,innerHeight,Number(input('sens').value),bank,manual,camera===0,innerWidth,camera===6&&!input('stable').checked)
}
function releaseKey(code:string,cancel=false){
  if(flight131&&pressed.get(code)==='targetView'){
    if(cancel)keyboardTarget.reset()
    else applyTarget(keyboardTarget.up(code,performance.now()))
  }
  const command=pressed.get(code)
  if(!command)return
  const looking=controls.looking(manual)
  pressed.delete(code)
  if(!Array.from(pressed.values()).includes(command))keyset.delete(command)
  if(looking!==controls.looking(manual))mouse.motion.reset()
  if(command==='rear')dirty=true
}
function press(code:string,id:Binding){
  if(blind&&(id==='photo'||id==='recent'||id==='cockpit'))return
  if(pressed.has(code))return
  pressed.set(code,id)
  const looking=controls.looking(manual)
  controls.down(id,manual)
  if(looking!==controls.looking(manual))mouse.motion.reset()
  if(id==='rear')dirty=true
  if(id==='targetView'&&driving()&&!state.free){
    if(flight131)keyboardTarget.down(code,bindings.targetView,performance.now())
    else if(input('toggleView').checked)pinnedView=!pinnedView
  }
  if(id==='pause'){dialog('paused');return}
  if(id==='photo'){photo();return}
  if(id==='recent'){openReplay('recent');return}
  if(id==='map'){toggleMap();return}
  if(id==='cockpit'){
    camera=camera===6?0:6;controls.resetLook()
    syncBar();say('视角 · '+views[camera],920);return
  }
  if(id==='camera'||id==='watchCamera'){controls.resetLook();nextCam()}
  if(watching()){
    if(id==='focus')switchFocus()
    if(id==='play')pauseWatch()
    if(!practice15&&id==='take')take()
    if(replay&&(id==='back'||id==='next')){
      resetPhase();at=clamp(at+(id==='next'?1:-1),run.from,run.frames.length-1);paused=true;sound.mute();syncBar()
    }
    return
  }
  if(id==='flaps')requestFlaps()
  if(id==='expert'){
    manual=!manual;controls.resetAim()
    const tip=padMode()?'LB+RB 回正':!touch&&!controls.springStick?labels.centerAim+' 回中  ·  '+labels.level+' 改平':labels.level+' 回正'
    say(manual?'专家操控  ·  '+tip:padMode()?'手柄 · 辅助转向':'鼠标指向')
  }
  if(id==='level'){manual=false;controls.resetAim()}
  if(id==='lock'&&!padMode())mouse.request()
  if(id==='fire')tap=true
  if(id==='flare')requestDecoy()
  if(id==='reload')requestReload()
  if(id==='cycleStore'||id==='swapPod')switchEquipment(id)
  if(id==='missile')requestLaunch()
}
canvas.onpointerleave=()=>{
  if(!mouse.locked)for(const code of pressed.keys())if(code.startsWith('Mouse'))releaseKey(code,true)
}
// mousedown handles a second button while the first is held, e.g. zoom + fire.
canvas.onmousedown=e=>{
  if(e.button===0){
    const chosen=pickPilot(e)
    if(chosen!==null&&chosen!==focus)switchFocus()
  }
  if(!driving()||touch)return
  e.preventDefault()
  if(e.button===0&&windowStart.activate(mouse)){
    show('windowStart',false)
    if(!mouse.locked)say('窗口操控',1250)
    return
  }
  const code='Mouse'+e.button,id=bindingFor(bindings,code,false)
  if(id)press(code,id)
}
canvas.onauxclick=e=>e.preventDefault()
window.addEventListener('mouseup',e=>releaseKey('Mouse'+e.button))
$('play').oncontextmenu=e=>e.preventDefault()
window.addEventListener('keyup',e=>releaseKey(e.code))
window.addEventListener('keydown',e=>{
  if(missions()?.active||united&&presets?.fileBox.open)return
  if(loading||landscape.blocked)return
  if(prep.envelope.active)return
  if(!game&&!modal&&library.key(e))return
  if(displayMenu.key(e))return
  if(!modal&&!game&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&parking.controls.key(e.code,e.repeat)){
    e.preventDefault();return
  }
  if(!modal&&!game&&(sky?.key(e)||bay.key(e)))return
  if(!modal&&!game&&prep.key(e)){if(united)e.stopImmediatePropagation();return}
  const c=e.code
  if(picker.active){
    if(bindingFor(bindings,c,true)==='watchCamera'){e.preventDefault();picker.close(true);return}
    if(picker.key(e)){e.preventDefault();return}
  }
  if(modal){
    if(modal==='finish'&&!e.metaKey&&!e.altKey&&bindingFor(bindings,c,watching())==='audio'){
      e.preventDefault()
      if(!e.repeat)toggleAudio()
      return
    }
    if(modal==='maps'&&maps.key(e))return
    if(modal==='paused'&&pauseArrow(e))return
    if((modal==='match'||modal==='cup'&&!(e.target instanceof HTMLSelectElement))&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&
        (c==='ArrowLeft'||c==='ArrowRight'||c==='ArrowUp'||c==='ArrowDown')){
      e.preventDefault();navigate(modal,c);return
    }
    if(modal==='difficulty'&&!e.altKey&&!e.metaKey&&!e.ctrlKey){
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(c)){
        e.preventDefault()
        const next=c==='ArrowRight'||c==='ArrowDown'
        const active=document.activeElement?.id
        const right=['duelMap','duelPlayer','duelRival']
        const choice=right.indexOf(active??'')
        if(c==='ArrowRight'||c==='ArrowLeft'){
          if(c==='ArrowRight')$(right[choice+1]??'launchDuel').focus()
          else $(right[choice-1]??players[level]).focus()
          return
        }
        if(choice>=0){
          $(choice===0?(next?'duelPlayer':'launchDuel'):next?'launchDuel':'duelMap').focus()
          return
        }
        const index=active==='acesBtn'?players.length:level
        const cursor=(index+(next?1:-1)+players.length+1)%(players.length+1)
        if(cursor===players.length)$('acesBtn').focus({preventScroll:true})
        else chooseDifficulty(cursor)
        return
      }
    }
    if(modal==='bindings'&&keyPanel.key(e)){e.preventDefault();return}
    if(c==='Escape'&&!e.repeat){
      if(missionSettings)e.stopImmediatePropagation()
      closeDialog()
    }else if(modal==='paused'&&!e.repeat){
      const id=bindingFor(bindings,c,watching())
      if(id==='recent'){e.preventDefault();openReplay('recent')}
    }
    return
  }
  if(e.metaKey||e.altKey)return
  const id=bindingFor(bindings,c,game&&watching())
  if(game&&id==='hide'){
    e.preventDefault()
    if(!e.repeat)toggleInterface()
    return
  }
  if(id==='full'||id==='audio'){
    e.preventDefault()
    if(!e.repeat){if(id==='full')fullscreen();else toggleAudio()}
    return
  }
  if(ending){
    if(!$('endReview').hidden){
      if(id==='photo'&&!e.ctrlKey){e.preventDefault();if(!e.repeat)photo();return}
      if(bindingFor(bindings,c,true)==='watchCamera'){e.preventDefault();if(!e.repeat)$('endCam').click();return}
      if(c==='Enter'&&(e.target as Element)?.closest('#endReview button,#skipEnd'))return
      if(c==='Space'){e.preventDefault();if(!e.repeat)$('holdEnd').click();return}
    }
    if(c==='Space'||c==='Escape'||c==='Enter'){e.preventDefault();if(!e.repeat)finish()}
    return
  }
  if(!game){
    if(e.ctrlKey||currentBay())return
    if(c==='ArrowUp'||c==='ArrowDown'){
      e.preventDefault()
      const next=(modes.indexOf(chosen)+(c==='ArrowDown'?1:-1)+modes.length)%modes.length
      modes[next].focus({preventScroll:true})
    }else if((c==='Enter'||c==='NumpadEnter')&&
        (document.activeElement===document.body||modes.some(mode=>mode===document.activeElement))){
      e.preventDefault()
      if(!e.repeat)chosen.click()
    }
    return
  }
  if(c==='Escape'){
    e.preventDefault()
    if(!e.repeat)dialog('paused')
    return
  }
  if(id||['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(c))e.preventDefault()
  if(id&&!e.repeat)press(c,id)
})
window.addEventListener('blur',()=>{
  if(driving()||loading&&mouse.state!=='off')pausePilot()
  else release()
})
// Windowed fallback: protect the aircraft if the pointer reaches the browser UI.
// Crossing the pause / lock buttons within the document must never pause play.
document.addEventListener('mouseleave',e=>{
  if(!touch&&!padMode()&&!mouse.locked&&!e.relatedTarget&&mouse.state!=='pending'&&driving())pausePilot()
})
// Navigating between hangar panels must leave the playing stream intact.
function syncLobbyMusic(){
  library.lobby(!missionSettings&&!missions()?.active&&!game&&!loading&&modal!=='error'&&!obscured())
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)announcer.stop()
  announcer.refresh()
  filmWindow.resetClock()

  if(!game)syncLobbyMusic()
  if(document.hidden&&(modal==='settings'||modal==='sortieMusic'))sound.stopPreview()
  if(ending||modal==='finish'){
    syncEndMusic()
    lastTime=performance.now()
  }else if(document.hidden&&game&&!modal&&!loading&&!landscape.blocked)dialog('paused')
})
requestAnimationFrame(loop)
setInterval(()=>{
  if(!game||loading||modal||obscured())return
  const now=performance.now()
  if(now-lastRefresh>48)advance(now,now-lastPaint>=15)
},1000/60)
// Don't open a shared flight behind the turn prompt. Returning from portrait
// after launch preserves the current match, menus, replay position and speed.
let waitingForLandscape=landscape.blocked
const lockButton=$<HTMLButtonElement>('landscapeLock')
lockButton.hidden=!landscape.canLock
lockButton.onclick=async()=>{
  lockButton.disabled=true
  const locked=await landscape.request()
  lockButton.disabled=false
  if(!locked){
    lockButton.hidden=true
    write('landscapeTip','浏览器无法锁定横屏。请关闭竖屏锁定，开启自动旋转，再将手机横过来。')
    if(landscape.blocked)$('landscapeGate').focus()
  }
}
if(landscape.canLock)window.addEventListener('click',e=>{
  if(e.isTrusted&&e.target instanceof Element&&e.target.closest('.launchList button,#confirmMenu,#last,#play,#launchDuel,#watchStart,#aceLaunch,#skyLaunch,#acesBtn,#resume'))landscape.enter()
},true)
function orientScreen(blocked:boolean){
  $('arenaSurface').inert=blocked
  $('landscapeGate').classList.toggle('active',blocked)
  show('landscapeGate',blocked)
  lastTime=lastRefresh=refreshStart=base=performance.now()
  frames=refreshCount=0
  filmWindow.resetClock()
  if(blocked){
    if(missions()?.active)missions()?.suspend?.()
    announcer.stop()
    sound.stopPreview()
    if(loading&&!blind)suspendOnStart=true
    if(driving()&&!blind)dialog('paused')
    else{
      release()
      if(game)sound.endScene(false)
    }
    if(!game){parking.suspend();syncLobbyMusic()}
    ;(lockButton.hidden?$('landscapeGate'):lockButton).focus({preventScroll:true})
    return
  }
  if(!game&&!loading&&!missions()?.active){parking.resume();syncLobbyMusic()}
  if(ending||modal==='finish')syncEndMusic()
  else if(air&&at===run.frames.length-1)sound.endScene(input('audio').checked&&!obscured()&&!paused&&!modal,true)
  if(waitingForLandscape){
    waitingForLandscape=false
    openInitialScreen()
  }
}
landscape.watch(orientScreen,resize)
if(landscape.blocked)orientScreen(true)
else{
  show('landscapeGate',false)
  openInitialScreen()
}
function openInitialScreen(){
  const sharedTour=arenaIds.find(map=>map===link.get('tour'))
  if(sharedTour)link.set('map',sharedTour)
  if(blind){
    show('lobby',false)
    hud.blind=true
    const launch=(jet=drawJet(),direct=false)=>start(['user','rookie'],true,1237,undefined,undefined,direct?new URLSearchParams():undefined,
      configure({map:'coast',physics:'realistic',blue:{jet}}))
    blindPanel(read,save,()=>{
      dialog('blindResult')
      return state.p[0].jet
    },energyRevision)
    btn('blindNext',()=>launch())
    btn('blindRetry',()=>launch(state.p[0].jet))
    onClass('blindExit',home)
    void launch(drawJet(),true)
  }else if(sharedTour||['duel','ruling','cast'].includes(link.get('watch')??'')||['free','duel'].includes(link.get('fly')??'')){
    // A shared replay opens silently. Start audio only on a guest's own input.
    const unlock=(event:Event)=>{
      if(!event.isTrusted||!input('audio').checked||!canWakeEndAudio())return
      window.removeEventListener('pointerdown',unlock)
      window.removeEventListener('keydown',unlock)
      window.removeEventListener('click',unlock)
      if(!sound.ctx)sound.kick()
    }
    window.addEventListener('pointerdown',unlock)
    window.addEventListener('keydown',unlock)
    // A resume button updates playback in its click handler. Defer unlocking
    // a held film until that click has actually left the paused state.
    window.addEventListener('click',unlock)
    if(link.get('watch')==='cast'){
      write('loadingName',arenas.city.name+'表演赛 · 准备转播');show('loading')
      const exhibitionId=link.get('pilot')==='voyager'?'voyager':'harbour'
      void championship.example(exhibitionId).then(({record,reel})=>playOfficial(record,link,reel)).catch(e=>fail(e))
    }else if(link.get('watch')==='ruling')dialog('referee',link)
    else if(link.get('watch')==='duel'){
      const opening=duelOpening(link)
      void start(visitingAce??[...opening.pilots],false,opening.seed,undefined,undefined,link)
    }
    else if(sharedTour)void start(['user','rookie'],true,92,undefined,flightRoute(link.get('route')),link)
    else if(link.get('fly')==='duel'&&parseDrill(link.get('drill'))){
      const drill=parseDrill(link.get('drill'))
      const config=matchSetup(link)
      config.physics='realistic';config.map='coast'
      config.red={jet:'falcon',gun:'classic',pack:'--------',missile:'standard'}
      void start(['user','rookie'],false,92,undefined,undefined,link,config,{drill})
    }
    else if(link.get('fly')==='duel'){
      const {seed,opponent}=playerOpening(link)
      pick(players.indexOf(opponent))
      void start(['user',opponent],false,seed,undefined,undefined,link)
    }
    else {
      const testPoint=linkedTestPoint(link)
      void start(['user',players[level]],true,testPoint?92:1237,undefined,undefined,link,undefined,{testPoint})
    }
  }else if(['jets','chart','arms','paint'].includes(link.get('hangar')??''))openPrep('fleetBtn','blue',link)
  else if(link.get('hangar')==='maps')openMaps('mapSelectBtn',link)
  else if(link.get('hangar')==='aces'){
    highlightMode($<HTMLButtonElement>('duelBtn'))
    bay.open(link.get('pilot')??undefined)
  }
  else if(link.get('hangar')==='sky'&&sky){
    highlightMode($<HTMLButtonElement>('skyCupBtn'))
    const id=link.get('pilot')
    sky.open(isSkyId(id)?id:undefined)
  }
  else if(link.get('hangar')==='difficulty')$('duelBtn').click()
  else if(link.get('hangar')==='cup')dialog('cup')
  else if(link.get('hangar')==='match')$('watchBtn').click()
  else if(link.get('hangar')==='referee'){watchRoom.setMode(true);dialog('match')}
  else if(link.get('settings')==='control'){settingPage('control');dialog('settings')}
  else if(link.get('settings')==='keys')editKeys()
  else if(link.get('settings')==='voice'){settingPage('audio');dialog('settings')}
  else if(link.get('settings')==='music')library.expand()
}

// Only a local automated browser can read these flight measurements.
// No method here can advance the simulation or write to it.
if(liveSky&&navigator.webdriver&&link.has('test')){
  Object.assign(window,{classicFlightTest:()=>{
    const a=game&&state?.p[focus]
    return {game,modal,camera,locked:mouse.locked,stamp:state?.tick,active:liveSky.active,
      enabled:liveSky.enabled,assist:liveSky.protect,raw:input('rawMouse').checked,sens:+input('sens').value,
      yaw:liveSky.yaw,pitch:liveSky.pitch,mark:view?.sky,
      plane:a&&{jet:a.jet,map:a.map,pack:a.pack,gun:a.gun,y:a.y,vy:a.vy,yaw:a.yaw,pitch:a.pitch,
        bank:a.bank,speed:a.speed,assist:a.lowAssist,orbit:liveSky.using(a)}}
  }})
}

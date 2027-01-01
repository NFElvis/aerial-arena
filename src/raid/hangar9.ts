import {Parking} from '../parking.ts'
import {preparation} from '../preparation.ts'
import {aircraftStudio} from '../hangar.ts'
import {practiceStep} from '../e8/session.ts'
import {selection} from '../localPaint.ts'
import {paintName,playerPaint} from '../paint.ts'
import {packed,parsePack} from '../payload.ts'
import {kitName,configure,type Kit} from '../catalog.ts'
import {jetName} from '../fleet.ts'

declare const RAID_HANGAR:string,RAID_HANGAR_CSS:string
type Saved={kit:Kit,paint?:number,name:string}
export type Launch={
  red?:boolean,
  seat:number,name:string,kit:Kit,paint:boolean,extras:Saved[],
  presets:Array<Saved|undefined>,store:(slot:number,kit:Kit,paint:number)=>boolean,commit:(kit:Kit)=>void
}
import {united} from '../missionHost.ts'
const scope=(seat:number)=>united&&seat===1?playerPaint('blue'):'raid.seat.'+seat
const el=<T extends HTMLElement=HTMLElement>(name:string)=>document.getElementById(name) as T
const dialog=(name:string)=>el<HTMLDialogElement>(name)
const button=(name:string)=>el<HTMLButtonElement>(name)
export const raidPaint=(seat:number,kit:Kit)=>selection(scope(seat),kit.jet)
export const importedPaint=(side:'blue'|'red',kit:Kit)=>selection(playerPaint(side),kit.jet)
const summary=(k:Kit)=>jetName(k.jet)+' · '+kitName(k)

// Keep the pressure of a second WebGL scene off the live simulation. The
// original hangar and model studio are instantiated on demand and suspended
// on return. No controls or mission state are shared with the parked jet.
export function createBay(notice:(text:string)=>void){
  // The shared detailed hangar owns #prep. The raid roster keeps #raidPrep throughout.
  const style=document.createElement('style')
  style.textContent=RAID_HANGAR_CSS
  document.head.append(style)
  document.body.insertAdjacentHTML('beforeend',RAID_HANGAR)
  const lobby=el('lobby'),base=el('base')
  lobby.hidden=true
  const scene=new Parking(el<HTMLCanvasElement>('parkedJet'))
  scene.suspend()
  const studio=aircraftStudio(practiceStep)
  const detail=dialog('raidStudio')
  detail.querySelector<HTMLButtonElement>('.done')!.onclick=()=>detail.close()
  detail.onclose=()=>studio.stop()
  let current:Launch
  const prep=preparation(scene,{
    firstCup:()=>false,owner:()=>scope(current.seat),
    labels:()=>({cycleStore:'Tab',swapPod:'4'}),
    ephemeral:()=>notice('此浏览器未允许保存。涂装仅本次打开有效。'),
    read:()=>current?{blue:current.kit,red:current.kit,map:'coast'}:configure(),
    finish:(_,kit)=>{
      scene.suspend();lobby.hidden=true
      base.inert=false
      if(kit)current.commit(kit)
      const trigger=base.querySelectorAll<HTMLButtonElement>(current.paint?'.paint-open':'.arm-open:not(.paint-open)')[current.seat-1]
      trigger?.focus({preventScroll:true})
    },
    inspect:(kit,paint)=>{detail.showModal();studio.open(kit,paint)},
    cancelExport:studio.cancelExport,
    // Free flight, the isolated firing range and comparison missions belong
    // to the regular application. Keep their launch buttons out of this view.
    fly:()=>{},target:()=>{},energy:()=>{}
  })
  const {fileBox}=mountSchemes(prep,()=>current)
  button('tour').onclick=()=>scene.controls.tour()
  button('homeCamera').onclick=()=>scene.reset()
  return {
    get active(){return !lobby.hidden},
    open(request:Launch){
      current=request
      lobby.hidden=false;base.inert=true
      scene.resume()
      prep.open('blue',true,request.paint?new URLSearchParams('hangar=paint'):undefined)
      el('prepHeading').textContent=request.name+'整备'
      el('copyKit').hidden=true
      button(request.paint?'choosePaint':'chooseJet').focus({preventScroll:true})
    },
    key(e:KeyboardEvent){
      if(fileBox.open||detail.open||prep.envelope.active)return
      if(scene.controls.key(e.code,e.repeat)){e.preventDefault();return}
      prep.key(e)
    }
  }
}

export function mountSchemes(prep:ReturnType<typeof preparation>,get:()=>Launch){
  const fileBox=document.createElement('dialog')
  fileBox.id='raidFiles'
  fileBox.setAttribute('aria-labelledby','filesTitle')
  fileBox.innerHTML=`<h2 id="filesTitle">配装方案</h2>
    <label for="armFile">个人方案与机队配置</label>
    <div class="fileLine"><select id="armFile"></select><button id="armRead">读取</button><button id="armStore">存入</button></div>
    <label for="armCode">挂载码 · 仅替换八格挂载</label>
    <div class="fileLine"><input id="armCode" autocomplete="off" autocapitalize="characters" spellcheck="false"><button id="armImport">套用</button></div>
    <p id="armStatus" role="status"></p><button id="filesDone">返回整备</button>`
  document.body.append(fileBox)
  const openFiles=document.createElement('button')
  openFiles.id='raidRead';openFiles.textContent='配装方案'
  openFiles.setAttribute('aria-haspopup','dialog')
  el('inspectModel').after(openFiles)
  const file=el<HTMLSelectElement>('armFile'),code=el<HTMLInputElement>('armCode')
  const status=(s:string)=>el('armStatus').textContent=s
  const choice=()=>file.selectedIndex<3?get().presets[file.selectedIndex]:get().extras[file.selectedIndex-3]
  function memory(slot:number){
    file.replaceChildren()
    for(let i=0;i<3;i++){
      const value=get().presets[i]
      file.add(new Option('个人 '+(i+1)+' · '+(value?summary(value.kit):'未保存')))
    }
    for(const {name,kit} of get().extras)file.add(new Option(name+' · '+summary(kit)))
    file.selectedIndex=slot
    button('armRead').disabled=!choice()
    button('armStore').disabled=slot>=3
    button('armStore').textContent=slot<3&&choice()?'覆盖':'存入'
    const saved=choice()
    status(saved?summary(saved.kit)+' · '+paintName(saved.paint??0):'存入当前整备草稿，其他机位也能读取。')
  }
  openFiles.onclick=()=>{
    code.value=prep.current().kit.pack!
    memory(0)
    fileBox.showModal()
  }
  file.onchange=()=>memory(file.selectedIndex)
  code.onfocus=()=>code.select()
  button('filesDone').onclick=()=>fileBox.close()
  button('armRead').onclick=()=>{
    const selected=choice()
    if(!selected)return
    prep.apply(selected.kit,selected.paint)
    fileBox.close()
  }
  function applyCode(){
    const pack=parsePack(code.value.trim())
    if(!pack){status('挂载码无效，请检查八格额度、双格占位和组数上限。');code.select();return false}
    const {kit}=prep.current()
    if(pack!==kit.pack)prep.apply(packed(kit,pack))
    return true
  }
  button('armImport').onclick=()=>{if(applyCode())fileBox.close()}
  code.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();button('armImport').click()}}
  button('armStore').onclick=()=>{
    const slot=file.selectedIndex
    if(slot<0||slot>=3||!applyCode())return
    const {kit,paint}=prep.current()
    const saved=get().store(slot,kit,paint)
    get().presets[slot]={kit,paint,name:'个人 '+(slot+1)}
    memory(slot)
    status(saved?'已存入个人 '+(slot+1)+'，可供其他机位读取。':'此方案仅本次打开有效。')
  }
  return {openFiles,fileBox}
}

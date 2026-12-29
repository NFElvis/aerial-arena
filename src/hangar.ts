import {jetIds,jetName,type Airframe} from './fleet.ts'
import {lineup} from './lineup.ts'
import {Showroom,motions,type Motion} from './showroom.ts'
import {guns,type Kit} from './catalog.ts'
import {guns as liveGuns} from './e6/weapons.ts'
import {primaryIds} from './payload.ts'
import type {FlightStep} from './flightStep.ts'

const node=(id:string)=>document.getElementById(id)!
const button=(id:string)=>node(id) as HTMLButtonElement
const pressed=(el:HTMLElement,value:boolean)=>el.setAttribute('aria-pressed',String(value))

// Optional photography and surface animation. This viewer can never edit
// a mission or change the comparison baseline in the live hangar.
export function aircraftStudio(simulate?:FlightStep){
  let studio:Showroom|undefined
  const preview=node('gunPreview') as HTMLSelectElement,weapon=button('poseGun')
  const trial=button('trialBurst'),door=button('portDoor')
  function openDoor(on:boolean){
    studio?.setDoor(on);pressed(door,on);door.textContent=on?'关炮门':'开炮门'
  }
  door.onclick=()=>openDoor(door.getAttribute('aria-pressed')!=='true')
  trial.onclick=()=>{openDoor(false);studio?.trial(simulate)}
  for(const gun of primaryIds){
    const tag=(simulate?.revision==='E8'||simulate?.revision==='E7'||simulate?.revision==='E6'?liveGuns:guns)[gun].tag
    preview.add(new Option('预览 · '+guns[gun].name+' · '+tag,gun))
  }
  preview.onchange=()=>studio?.previewGun(primaryIds[preview.selectedIndex])
  function viewer(){
    return studio??=new Showroom(node('modelViewer') as HTMLCanvasElement,()=>{},on=>{
      preview.hidden=trial.hidden=door.hidden=!on
      openDoor(false)
      pressed(weapon,on)
    },running=>{door.disabled=running;trial.textContent=running?'停止试射':'慢放试射'})
  }
  button('poseDetail').onclick=()=>studio?.pose('detail')
  button('poseBelly').onclick=()=>studio?.pose('belly')
  const moveKind=node('moveKind') as HTMLSelectElement
  const moveReadout=node('moveReadout'),hold=button('holdMotion'),demo=button('poseControls')
  let holding=false
  function motion(on:boolean,mode:Motion='auto',paused=false){
    moveKind.hidden=!on;moveKind.value=mode;holding=paused
    moveReadout.hidden=hold.hidden=!on||mode!=='auto'
    hold.textContent=paused?'继续':'暂停'
    pressed(demo,on)
    studio?.motionPreview(on?mode:'neutral',moveReadout,paused)
  }
  weapon.onclick=()=>{
    motion(false)
    studio?.pose('weapon')
    studio?.previewGun(primaryIds[preview.selectedIndex])
  }
  demo.onclick=()=>{
    const start=!!moveKind.hidden
    if(start)studio?.pose('controls')
    motion(start)
  }
  moveKind.onchange=()=>motion(true,moveKind.value as Motion)
  hold.onclick=()=>motion(true,'auto',!holding)
  button('saveModel').onclick=()=>studio?.photograph()
  button('poseHome').onclick=()=>{motion(false);studio?.pose('reset')}
  button('poseTop').onclick=()=>studio?.pose('top')
  button('poseRear').onclick=()=>studio?.pose('rear')
  function open(kit:Kit,red:boolean|number,link?:URLSearchParams){
    node('modelName').textContent=jetName(kit.jet)
    preview.value=primaryIds.find(g=>g===kit.gun)??'classic'
    try{
      viewer().show(kit,red)
      motion(false)
      studio!.pose('reset')
      const pose=link?.get('pose')
      if(pose==='weapon'){weapon.click();if(link?.get('door')==='open')door.click()}
      if(pose==='detail'||pose==='belly'||pose==='rear'||pose==='top')studio!.pose(pose)
      if(pose==='controls'){
        studio!.pose('controls')
        motion(true,motions.find(p=>p===link?.get('motion'))??'auto')
      }
    }catch{
      node('modelViewer').hidden=true
      node('orbitHelp').textContent='当前浏览器无法显示 3D 特写'
      for(const control of node('planeLab').querySelectorAll('button,select'))control.setAttribute('disabled','')
    }
  }
  // Building the printable version is opt-in. Browsing normal comparisons
  // never spins up a second renderer or rasterises five more aircraft.
  const save=button('saveChart')
  // A closed comparison sheet can resume the unfinished poster.
  // Release these canvases once the exported poster owns their pixels.
  const partial=new Map<Airframe,HTMLCanvasElement>()
  let revision=0
  function cancelExport(){
    revision++
    save.disabled=false
    save.textContent='保存对比图'
  }
  save.onclick=async()=>{
    const current=++revision
    save.disabled=true
    const poster=document.createElement('canvas')
    const progress=()=>{save.textContent='准备机型 '+partial.size+' / '+jetIds.length}
    progress()
    for(const id of jetIds){
      if(partial.has(id))continue
      await new Promise<void>(done=>requestAnimationFrame(()=>done()))
      if(current!==revision)return
      try{partial.set(id,viewer().portrait(id));progress()}catch{partial.clear();break}
    }
    save.textContent='正在生成图片'
    lineup(poster,id=>partial.get(id))
    partial.clear()
    poster.toBlob(blob=>{
      if(current!==revision)return
      cancelExport()
      if(!blob){save.textContent='生成失败，请重试';return}
      const link=document.createElement('a')
      link.download='苍穹竞技场-五机对比.jpg'
      link.href=URL.createObjectURL(blob)
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    },'image/jpeg',.95)
  }
  return {open,stop:()=>studio?.stop(),cancelExport}
}

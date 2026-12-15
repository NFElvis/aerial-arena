import {fleet,jetIds,jetName,type Airframe} from './fleet.ts'
import {iconPaths} from './planform.ts'
import {lineup} from './lineup.ts'
import {Showroom,motions,type Motion} from './showroom.ts'
import {readout,ratingLimits} from './ratings.ts'
import {capacity,arenas,arenaIds,guns,gunIds,missiles,missileIds,kitName,configure,fromLink,type Setup,type Arena} from './catalog.ts'

declare const CARD_PHOTOS:Partial<Record<Arena,string>>
const node=(id:string)=>document.getElementById(id)!
const button=(id:string)=>node(id) as HTMLButtonElement
const pick=<T>(values:T[])=>values[Math.floor(Math.random()*values.length)]
const seconds=(frames:number)=>(frames/60).toFixed(2).replace(/0$/,'')+' 秒'
const keys=['blue','red'] as const
const color=(n:number)=>'#'+n.toString(16).padStart(6,'0')
const pressed=(el:HTMLElement,value:boolean)=>el.setAttribute('aria-pressed',String(value))

// Keep edits local until the player confirms. Back and Escape leave the
// active selection intact, and replaying a previous match cannot overwrite it.
export function hangar(saved:string,save:(config:Setup)=>void,preview:(config:Setup,trial:boolean)=>void){
  let active=configure()
  const realistic=true
  try{active=configure(JSON.parse(saved))}catch{ /* use the starter equipment */ }
  let draft=configure(active),side:typeof keys[number]='blue'
  let jets=false,studio:Showroom|undefined,unavailable=false
  const mirror=node('mirrorKit') as HTMLInputElement
  function summary(){
    const map=arenas[active.map].name
    node('hangarMap').textContent=map
    node('activeKit').textContent=kitName(active.blue)
    node('fleetPick').textContent=jetName(active.blue.jet)
    node('kitMatchName').textContent=map+'　/　'+fleet[active.blue.jet].name+' vs '+fleet[active.red.jet].name
    node('kitMatchName').title='蓝方 '+jetName(active.blue.jet)+' '+kitName(active.blue)+'　红方 '+jetName(active.red.jet)+' '+kitName(active.red)
  }
  const cards=new Map<string,HTMLButtonElement>()
  function card(id:string,to:string,title:string,text:string,onClick:()=>void){
    const el=document.createElement('button')
    el.type='button';el.setAttribute('aria-label',title)
    el.innerHTML=text
    el.onclick=()=>{onClick();paint()}
    cards.set(id,el);node(to).append(el)
    return el
  }
  arenaIds.forEach((id,i)=>{
    const m=arenas[id]
    const el=card(id,'mapChoices',m.name,
      '<span>0'+(i+1)+'</span><b>'+m.name+'</b><small>'+m.tag+'</small>',()=>draft.map=id)
    el.dataset.region=id
    const photo=CARD_PHOTOS[id]
    if(photo)el.style.backgroundImage='linear-gradient(180deg,#03142428 20%,#04142628 40%,#031122ef 100%),url("'+photo+'")'
  })
  for(const id of gunIds){
    const g=guns[id]
    const el=card(id,'gunChoices',g.name+' · '+g.tag,
      '<b>'+g.name+'</b><small>'+g.tag+'</small><span>伤害 '+(id==='pod'?'2×2':id==='heavy'?'4 / 8':g.damage)+'　弹量 '+g.clip+'</span>',
      ()=>draft[side].gun=id)
    el.style.setProperty('--accent',color(g.tint));el.title=g.note
  }
  for(const id of missileIds){
    const m=missiles[id]
    const el=card(id,'missileChoices',m.name+' · '+m.tag,
      '<b>'+m.name+'</b><small>'+m.tag+'</small><span></span>',
      ()=>draft[side].missile=id)
    el.style.setProperty('--accent',color(m.tint));el.title=m.note
  }
  const silhouette=(id:Airframe)=>{
    const paths=iconPaths(id)
    return '<svg viewBox="-11 -13 22 23" aria-hidden="true">'+[paths.wing,paths.fin,paths.body].map(d=>'<path d="'+d+'"/>').join('')+'</svg>'
  }
  for(const id of jetIds){
    const spec=fleet[id]
    const el=card(id,'jetChoices',jetName(id),
      silhouette(id)+'<div><small>'+spec.code+'</small><b>'+spec.name+'</b><span>'+spec.role+'</span></div>',
      ()=>draft[side].jet=id)
    el.style.setProperty('--accent',spec.color)
  }
  const other=()=>side==='blue'?'red':'blue'
  function paintModel(){
    const kit=draft[side],id=kit.jet,spec=fleet[id]
    node('planeLab').style.setProperty('--accent',spec.color)
    node('jetTitle').textContent=spec.name
    node('jetRole').textContent=spec.role
    node('jetDesign').textContent=spec.code+'　/　'+spec.design
    node('jetNote').textContent=spec.note
    node('albumId').textContent='0'+(jetIds.indexOf(id)+1)+'  /  0'+jetIds.length
    node('matchJet').textContent=side==='blue'?'同步到红方':'同步到蓝方'
    const maxima=ratingLimits(realistic)
    node('jetTest').textContent='初始挂载，666 km/h 平飞测量'
    node('jetStats').innerHTML=readout(id,realistic).map((info,i)=>
      '<div><span>'+info.label+'</span><i><em style="width:'+info.value/maxima[i]*100+'%"></em></i><b>'+info.value+' <small>'+info.unit+'</small></b></div>').join('')
    if(!unavailable){
      try{
        studio??=new Showroom(node('modelViewer') as HTMLCanvasElement,()=>{
          // A first visit via the equipment tab can load the environment
          // after the comparison. Refresh its lighting without changing tabs.
          posterReady=false
          partial.clear()
          if(node('allJets').offsetWidth)paintChart()
        })
        studio.show(kit,side==='red')
      }catch{
        unavailable=true
        node('modelViewer').hidden=true
        node('planeFallback').hidden=false
        node('orbitHelp').textContent='当前浏览器无法显示 3D 模型'
        node('poseControls').parentElement!.hidden=true
        for(const id of ['poseDetail','poseBelly','poseTop','poseRear','poseHome'])button(id).disabled=true
      }
    }
    if(unavailable)node('planeFallback').innerHTML=silhouette(id)
  }
  function paint(){
    if(mirror.checked)Object.assign(draft[other()],{gun:draft[side].gun,missile:draft[side].missile})
    const kit=draft[side],g=guns[kit.gun],m=missiles[kit.missile]
    for(const [id,el] of cards)pressed(el,id===draft.map||id===kit.jet||id===kit.gun||id===kit.missile)
    pressed(button('armBlue'),side==='blue')
    pressed(button('armRed'),side==='red')
    for(const id of missileIds){
      const spec=missiles[id],amount=capacity(kit.gun)/spec.cost
      const damage=spec.cost===2?spec.damage/2+'×2':id==='nova'?'26 / 44':spec.damage
      cards.get(id)!.querySelector('span')!.textContent='伤害 '+damage+'　'+amount+(spec.cost>1?' 组':' 枚')
    }
    node('mapNote').textContent=arenas[draft.map].note
    node('gunNote').textContent=g.note+'　/　装填 '+seconds(g.reload)
    node('missileNote').textContent=m.note+(kit.missile==='horizon'?'':'　'+m.range/1000+' 公里')+'　/　锁定 '+seconds(m.lock)+'　冷却 '+seconds(m.cycle)
    if(jets){
      paintModel()
      node('kitSummary').textContent=arenas[draft.map].name+'　/　蓝 '+fleet[draft.blue.jet].name+'　红 '+fleet[draft.red.jet].name
    }else node('kitSummary').textContent=mirror.checked?'双方　'+kitName(kit):'蓝　'+kitName(draft.blue)+'　 / 　红　'+kitName(draft.red)
  }
  const poster=node('fleetPoster') as HTMLCanvasElement
  const saveChart=node('saveChart') as HTMLAnchorElement
  let posterReady=false,revision=0,download=''
  // Keep unfinished portraits across a quick tab switch. The complete
  // poster owns the pixels after the last tile, so free the extra canvases.
  const partial=new Map<Airframe,HTMLCanvasElement>()
  async function paintChart(){
    const current=++revision
    if(download){URL.revokeObjectURL(download);download=''}
    saveChart.removeAttribute('href')
    const progress=()=>{saveChart.textContent='准备机型 '+partial.size+' / '+jetIds.length}
    progress()
    lineup(poster,key=>partial.get(key),realistic)
    // Paint the controls and silhouettes first. Never block navigation on
    // the other four models or encode a partial picture for download.
    for(const id of jetIds){
      if(partial.has(id))continue
      await new Promise<void>(done=>requestAnimationFrame(()=>done()))
      if(current!==revision||!node('allJets').offsetWidth)return
      if(!studio&&!unavailable)paintModel()
      if(!studio||unavailable)break
      try{
        partial.set(id,studio.portrait(id))
        lineup(poster,key=>partial.get(key),realistic)
        progress()
      }catch{lineup(poster,undefined,realistic);break}
    }
    if(current!==revision)return
    partial.clear()
    saveChart.textContent='正在生成图片'
    posterReady=true
    poster.toBlob(blob=>{
      if(current!==revision)return
      if(!blob){saveChart.textContent='图片生成失败';posterReady=false;return}
      download=URL.createObjectURL(blob)
      saveChart.href=download
      saveChart.textContent='保存对比图'
    },'image/jpeg',.95)
  }
  function chart(active:boolean){
    node('hangar').classList.toggle('showChart',active)
    node('allJets').hidden=!active
    pressed(button('chartPage'),active)
    if(!active){if(!posterReady)revision++;return}
    pressed(button('jetsPage'),false);pressed(button('armsPage'),false)
    node('panel').scrollTop=0
    node('chartHelp').textContent='选择机型，带回'+(side==='blue'?'蓝方':'红方')+'机库'
    studio?.stop()
    if(!posterReady)paintChart()
  }
  for(const id of jetIds){
    const el=document.createElement('button')
    el.type='button';el.setAttribute('aria-label','选用'+fleet[id].name)
    el.title=jetName(id)+' · '+fleet[id].role
    el.onclick=()=>{draft[side].jet=id;page(true)}
    node('posterPicks').append(el)
  }
  function page(showJets:boolean){
    chart(false)
    jets=showJets
    if(!jets)studio?.stop()
    node('hangar').classList.toggle('showJets',jets)
    pressed(button('jetsPage'),jets);pressed(button('armsPage'),!jets)
    node('defaultKit').textContent=jets?'恢复初始机型':'恢复初始配置'
    node('panel').scrollTop=0
    paint()
  }
  button('chartPage').onclick=()=>chart(true)
  button('returnJets').onclick=()=>page(true)
  button('jetsPage').onclick=()=>page(true)
  button('armsPage').onclick=()=>page(false)
  button('matchJet').onclick=()=>{draft[other()].jet=draft[side].jet;paint()}
  button('randomJet').onclick=()=>{draft[side].jet=pick(jetIds.filter(id=>id!==draft[side].jet));paint()}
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
  button('manualJet').onclick=()=>{
    const trial=configure(draft)
    if(side==='red')trial.blue={...draft.red}
    preview(trial,false)
  }
  button('armBlue').onclick=()=>{side='blue';paint()}
  button('armRed').onclick=()=>{side='red';if(!jets)mirror.checked=false;paint()}
  mirror.onchange=()=>{
    if(mirror.checked)Object.assign(draft.blue,{gun:draft[side].gun,missile:draft[side].missile})
    side='blue';paint()
  }
  button('defaultKit').onclick=()=>{
    if(jets)draft.blue.jet=draft.red.jet='falcon'
    else{
      const base=configure()
      base.blue.jet=draft.blue.jet;base.red.jet=draft.red.jet
      draft=base;mirror.checked=true
    }
    side='blue';paint()
  }
  button('randomKit').onclick=()=>{
    draft.map=pick(arenaIds.filter(m=>m!==draft.map))
    draft[side]={jet:draft[side].jet,gun:pick(gunIds),missile:pick(missileIds)}
    paint()
  }
  button('confirmKit').onclick=()=>{
    active=configure(draft);summary();save(configure(active))
  }
  button('previewKit').onclick=()=>preview(configure(draft),true)
  summary()
  return {
    resume(){if(jets)paintModel()},
    comparing:()=>!node('allJets').hidden,
    backToJets:()=>page(true),
    open(watch:boolean,showJets:boolean,link?:URLSearchParams){
      side='blue';draft=configure(active)
      if(link){
        const kit=fromLink(link)
        if(link.get('map')===kit.map)draft.map=kit.map
        for(const key of ['jet','gun','missile'] as const)if(link.has(key))Object.assign(draft.blue,{[key]:kit.blue[key]})
      }
      mirror.checked=draft.blue.gun===draft.red.gun&&draft.blue.missile===draft.red.missile
      button('armBlue').textContent=watch?'蓝方 · 01':'蓝方 · 玩家'
      button('armRed').textContent=watch?'红方 · 02':'红方 · 对手'
      page(showJets)
      const pose=link?.get('pose')
      if(showJets&&(pose==='detail'||pose==='belly'||pose==='rear'||pose==='top'))studio?.pose(pose)
      if(showJets&&pose==='controls'){
        const motionId=link?.get('motion')
        studio?.pose('controls')
        motion(true,motions.find(p=>p===motionId)??'auto')
      }
      if(link?.get('hangar')==='chart')chart(true)
    },
    active:()=>configure(active)
  }
}

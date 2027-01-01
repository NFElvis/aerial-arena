import {formats,isLocal,limits,MusicLibrary,type LocalSong} from './localMusic.ts'
import type {Sound} from './sound.ts'
import {builtins,collection,collectionNames,loadFeatured,playlist,songMeta,type Song} from './featuredMusic.ts'
import {hangarMusic} from './hangarMusic.ts'
import {battleList13} from './battleList13.ts'

declare const R131_EDITION:boolean

export function resumeChoice(id:string,loop:boolean,available:boolean,hasDefault:boolean){
  // Never turn a missing private selection into an autoplay request.
  return loop&&(available||(!id||id.startsWith('archive:'))&&hasDefault)
}

export function librarySettings(sound:Sound,read:(key:string,fallback:string)=>string,save:(key:string,v:string)=>boolean){
  const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const input=(id:string)=>get<HTMLInputElement>(id)
  const button=(id:string)=>get<HTMLButtonElement>(id)
  const home=get<HTMLSelectElement>('lobbySong'),battle=get<HTMLSelectElement>('battleSong')
  const volume=input('battleLevel'),sequence=input('battleQueue'),preview=button('musicPreview')
  const files=input('musicFiles'),add=button('addMusic'),reset=button('deckReset')
  const imports=get<HTMLDetailsElement>('localTracks'),confirm=get('confirmMusic')
  const library=new MusicLibrary(),player=sound.library
  const deck=hangarMusic(sound,read,save,close)
  const battleDefault=builtins.find(p=>p.group==='battle')!
  const remembered=read('localTrack','')
  const initial=Number(read('localVolume','32'))
  volume.value=String(Number.isFinite(initial)?Math.max(0,Math.min(100,initial)):32)
  sequence.checked=read('musicSequence','1')==='1'
  files.accept=formats
  let picks=[...builtins],songs:Song[]=picks
  let selected:Song|undefined,enabled=false
  let pending:LocalSong|undefined,removeButton:HTMLButtonElement|undefined
  let notice='',busy=false,loaded=false,available=true
  const custom=typeof R131_EDITION!=='undefined'&&R131_EDITION?
    battleList13(get('battleDeck'),read('battleList13',''),()=>{
      if(player.previewing)sound.stopPreview()
      notice='';available=true
      battleOptions()
      configure(true)
    }):undefined
  const queue=()=>custom?.queue??playlist(songs,selected)
  function refresh(){
    const master=input('audio'),list=queue()
    battle.disabled=reset.disabled=busy||!selected
    battle.value=enabled&&selected?selected.id:''
    battle.title=enabled&&selected?selected.name:'关闭战斗音乐'
    get('pauseSong').textContent=!selected?'读取中…':enabled?selected.name:'已关闭'
    get('pauseMusic').title=battle.title
    get('battleControls').hidden=!enabled
    get('battleOrder').hidden=get('battleSteps').hidden=list.length<2
    const meta=get('battleMeta')
    meta.textContent=meta.title=selected?songMeta(selected):''
    get('pickPosition').textContent=selected?(list.indexOf(selected)+1)+' / '+list.length:''
    for(const key of ['prevPick','nextPick'])button(key).disabled=busy||list.length<2
    sequence.disabled=volume.disabled=busy
    get('battlePercent').textContent=volume.value+'%'
    preview.disabled=busy||!selected||!enabled||!master.checked||!Number(volume.value)||!!pending
    preview.textContent=player.previewing?'停止试听':'试听 16 秒'
    preview.setAttribute('aria-pressed',String(player.previewing))
    add.disabled=busy||!loaded||library.songs.size>=limits.count||!!pending
    confirm.hidden=!pending
    button('removeCopy').disabled=button('cancelMusic').disabled=busy
    get('songCount').textContent='已导入 '+library.songs.size+' / '+limits.count+' 首'
    get('songSize').textContent=(library.used/1048576).toFixed(1)+' / '+limits.total/1048576+' MB'
    get('musicStorage').textContent=!loaded?'正在读取曲库…':!library.persistent?'浏览器存储不可用，导入仅本页有效。':
      '仅保存在当前浏览器，不上传。'
    const note=get('deckNote')
    note.textContent=notice||(!master.checked?(master.disabled?'静音试玩，仅可选曲。':'声音已关闭，可在设置中开启。'):
      !available?'无法播放所选战斗音乐，请换一首。':enabled&&!Number(volume.value)?'战斗音乐音量为零。':'')
    note.hidden=!note.textContent
    get('sortieNote').textContent=note.textContent||'选择自动保存，不影响大厅音乐。'
    deck.refresh()
  }
  // Build the two real selectors from the same catalog once per change.
  // No second preferences page or hidden controls to synchronize.
  function options(){
    songs=[...picks,...library.songs.values()]
    const labels={...collectionNames,imported:'手动导入'}
    home.replaceChildren()
    for(const [key,label] of Object.entries(labels)){
      const list=songs.filter(song=>collection(song)===key)
      if(!list.length)continue
      const group=document.createElement('optgroup')
      group.label=label+' · '+list.length+' 首'
      for(const song of list){
        const source='group' in song&&song.group==='personal'?' · '+song.album:''
        group.append(new Option(song.name+source,song.id))
      }
      home.append(group)
    }
    custom?.options(songs)
    battleOptions()
    deck.options(songs)
    renderImports()
  }
  function battleOptions(){
    battle.replaceChildren(new Option('关闭战斗音乐',''))
    const list=custom?.queue
    if(list){
      const group=document.createElement('optgroup')
      group.label='自选歌单 · '+list.length+' 首'
      for(const song of list)group.append(new Option(song.name,song.id))
      battle.append(group)
      if(!selected||!list.includes(selected))selected=list[0]
    }else for(const group of home.children)battle.append(group.cloneNode(true))
  }
  function skip(offset:number){
    const list=queue()
    if(!selected||list.length<2||!enabled)return
    selected=list[(list.indexOf(selected)+offset+list.length)%list.length]
    notice='';available=true
    configure(true)
  }
  const next=()=>skip(1)
  function configure(persist:boolean){
    player.configure(selected,enabled,Number(volume.value),sequence.checked&&queue().length>1?next:undefined)
    if(persist){
      const saved=save('localTrack',selected?.saved?selected.id:'')
      const loop=save('localLoop',selected?.saved&&enabled?'1':'0')
      const level=save('localVolume',volume.value)
      const listSaved=!custom||save('battleList13',custom.serialize())
      if(!save('musicSequence',sequence.checked?'1':'0')||!level||!saved||!loop||!listSaved)notice='设置仅本页生效。'
    }
    refresh()
  }
  function restore(){
    const previous=picks.find(p=>p.id===remembered)??(isLocal(remembered)?library.songs.get(remembered):undefined)
    selected=previous??battleDefault
    enabled=resumeChoice(remembered,read('localLoop','1')==='1',!!previous,true)
    if(!previous&&(isLocal(remembered)||remembered.startsWith('pick:')))
      notice='上次选择的战斗曲目已不可用，已暂停播放。'
    options();configure(remembered.startsWith('archive:'))
  }
  // A fresh game needn't wait for IndexedDB or the optional private catalog.
  if(!custom?.needsCatalog&&[remembered,read('lobbyTrack','')].every(id=>!isLocal(id)&&!id.startsWith('pick:')))
    queueMicrotask(restore)
  const ready=Promise.all([library.open(),loadFeatured()]).then(([,collection])=>{
    loaded=true;picks=[...builtins,...collection]
    if(!selected)restore()
    else{options();refresh()}
  })
  function close(){
    pending=undefined
    if(player.previewing)sound.stopPreview()
    if(!busy)notice=''
    refresh()
  }
  player.changed=state=>{available=state!=='error';deck.preview(state==='preview');refresh()}
  battle.onchange=()=>{
    // Stopping a preview can cause a repaint. Capture the new value first.
    const song=songs.find(s=>s.id===battle.value)
    if(player.previewing)sound.stopPreview()
    enabled=!!song
    if(song)selected=song
    notice='';available=true
    configure(true)
  }
  button('prevPick').onclick=()=>skip(-1)
  button('nextPick').onclick=next
  reset.onclick=()=>{
    close();available=true
    selected=battleDefault
    sequence.checked=enabled=true
    if(custom){custom.reset();battleOptions()}
    configure(true);deck.reset()
  }
  volume.oninput=sequence.onchange=()=>{notice='';configure(true)}
  preview.onclick=()=>{
    if(player.previewing)sound.stopPreview()
    else if(!preview.disabled){notice='';sound.previewLocal()}
  }

  function renderImports(){
    const list=get('importedSongs')
    list.replaceChildren()
    for(const song of library.songs.values()){
      const row=document.createElement('div'),name=document.createElement('span'),remove=document.createElement('button')
      name.textContent=song.name+(song.saved?'':'（仅本页）')
      name.title=song.name
      remove.textContent='移除'
      remove.setAttribute('aria-label','移除 '+song.name)
      remove.onclick=()=>{
        if(busy)return
        pending=song;removeButton=remove;notice=''
        get('removePrompt').textContent='移除《'+song.name+'》的浏览器副本？电脑上的原文件会保留。'
        refresh();button('cancelMusic').focus()
      }
      row.append(name,remove)
      list.append(row)
    }
  }
  add.onclick=()=>{
    if(player.previewing)sound.stopPreview()
    files.click()
  }
  files.onchange=()=>{
    const list=Array.from(files.files??[])
    files.value=''
    return importSongs(list)
  }
  async function importSongs(list:File[]){
    if(!list.length||busy)return
    busy=true
    const added:LocalSong[]=[],errors=new Map<string,number>()
    for(const [i,file] of list.entries()){
      notice='正在导入 '+(i+1)+' / '+list.length+'…';refresh()
      try{added.push(await library.add(file))}
      catch(error){
        const why=error instanceof Error&&!(error instanceof DOMException)?error.message:'读取失败'
        errors.set(why,(errors.get(why)??0)+1)
      }
    }
    const details=added.length?['已加入 '+added.length+' 首']:[]
    const temporary=added.filter(x=>!x.saved).length
    if(temporary)details.push(temporary+' 首仅本次有效')
    for(const [reason,n] of errors)details.push(reason+' × '+n)
    if(added.length)details.push('大厅和战斗均可选用')
    notice=details.join('，')+'。'
    busy=false
    // An import may finish mid-flight. Never change either selection.
    if(added.length){options();configure(false)}
    else refresh()
  }
  button('cancelMusic').onclick=()=>{
    pending=undefined;refresh();removeButton?.focus()
  }
  imports.ontoggle=()=>{
    if(!imports.open&&pending){pending=undefined;refresh()}
  }
  button('removeCopy').onclick=async()=>{
    if(busy||!pending)return
    const song=pending
    busy=true;notice='正在移除…';refresh()
    try{
      await library.remove(song)
      const removed=song===selected
      if(removed){enabled=false;selected=battleDefault;available=true}
      pending=undefined;busy=false;notice='已移除浏览器中的副本。'
      options();configure(removed||!!custom)
      if(!get('deckSettings').hidden)add.focus({preventScroll:true})
    }catch{
      pending=undefined;busy=false;notice='未能移除，请稍后重试。';refresh()
    }
  }
  refresh()
  // Lend the real controls to the pause menu. Late catalog loads and
  // imported tracks keep working without a second player or preference.
  function inFlight(open:boolean){
    const controls=get('battleDeck')
    if(open)get('sortieSlot').append(controls)
    else{
      close()
      get('musicImports').before(controls)
    }
  }
  return {ready,expand:deck.expand,collapse:deck.collapse,refresh,lobby:deck.lobby,key:deck.key,inFlight}
}

import {formats,isLocal,limits,MusicLibrary,type LocalSong} from './localMusic.ts'
import type {Sound} from './sound.ts'
import {archive} from './archiveMusic.ts'
import {loadFeatured,type Featured} from './featuredMusic.ts'
import {hangarMusic} from './hangarMusic.ts'

export function librarySettings(sound:Sound,read:(key:string,fallback:string)=>string,save:(key:string,v:string)=>boolean){
  const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const input=(id:string)=>get<HTMLInputElement>(id)
  const button=(id:string)=>get<HTMLButtonElement>(id)
  const choice=get<HTMLSelectElement>('musicChoice'),files=input('musicFiles')
  const enabled=input('flightMusic'),volume=input('musicVolume'),preview=button('musicPreview')
  const remove=button('musicRemove'),confirm=get('confirmMusic'),add=button('addMusic')
  const library=new MusicLibrary(),player=sound.library
  const sequence=input('musicSequence')
  const deck=hangarMusic(sound,read,save,{choice,enabled,volume,sequence})
  sequence.checked=read('musicSequence','1')==='1'
  let picks:Featured[]=[]
  const remembered=read('localTrack','')
  const initial=Number(read('localVolume','32'))
  volume.value=String(Number.isFinite(initial)?Math.max(0,Math.min(100,initial)):32)
  enabled.checked=read('localLoop','0')==='1'&&(isLocal(remembered)||remembered===archive.id)
  files.accept=formats
  let selected:LocalSong|typeof archive|Featured=archive,pending:LocalSong|undefined
  function removable(){return 'added' in selected?selected:undefined}
  function featured(){return 'key' in selected?selected:undefined}
  let notice='',busy=false,loaded=false,available=true
  function refresh(){
    const on=input('audio').checked
    add.disabled=busy||!loaded||library.songs.size>=limits.count
    choice.disabled=busy||!loaded
    remove.hidden=!removable()
    remove.disabled=busy||!!pending
    get('archiveNote').hidden=selected!==archive
    const pick=featured()
    get('pickInfo').hidden=!pick
    get('pickMode').hidden=!pick||picks.length<2
    sequence.disabled=busy
    if(pick){
      get('pickSource').textContent=pick.album+' · '+pick.scene
      get('pickTitle').textContent=pick.title
      get('pickPosition').textContent=(picks.indexOf(pick)+1)+' / '+picks.length
    }
    for(const key of ['prevPick','nextPick'])button(key).disabled=busy||picks.length<2
    enabled.disabled=busy||!loaded
    deck.refresh()
    preview.disabled=busy||!loaded||!on||!Number(volume.value)||!!pending
    preview.textContent=player.previewing?'停止试听':'试听 16 秒'
    confirm.hidden=!pending
    button('removeCopy').disabled=button('cancelMusic').disabled=busy
    get('songCount').textContent='手动导入 '+library.songs.size+' / '+limits.count+' 首'
    get('songSize').textContent=(library.used/1048576).toFixed(1)+' / 128 MB'
    get('musicStorage').textContent=!loaded?'正在读取曲库…':!library.persistent?'存储不可用，手动导入的曲目仅本页有效。':
      !selected.saved?'所选曲目未能保存，仅本页有效。':'手动导入的副本仅保存在当前浏览器，不上传。'
    const duration=Math.max(1,Math.round(selected.duration))
    get('musicDuration').textContent=duration?Math.floor(duration/60)+':'+String(duration%60).padStart(2,'0'):''
    get('musicPercent').textContent=volume.value+'%'
    get('musicSummary').textContent=enabled.checked?selected.name:picks.length?'精选 '+picks.length+' 首 · 未启用':
      library.songs.size?library.songs.size+' 首 · 未启用':'未启用'
    get('musicStatus').textContent=busy?notice:!on?(notice||'当前已静音。'):
      player.previewing?'正在试听，再点一次停止。':!available?'无法播放该曲目，请确认本机文件仍可用。':
      !Number(volume.value)?'曲目音量为零。':notice||(
        enabled.checked?'飞行和回放时按设定音量播放。':'开启飞行音乐后，进入飞行或回放时生效。')
  }
  function options(){
    choice.replaceChildren()
    if(picks.length){
      const group=document.createElement('optgroup')
      group.label='本机精选 · '+picks.length+' 首'
      for(const pick of picks)group.append(new Option(pick.name+' · '+pick.album,pick.id))
      choice.append(group)
    }
    choice.add(new Option('内置 · '+archive.name,archive.id))
    for(const song of library.songs.values())choice.add(new Option(song.name,song.id))
    choice.value=selected.id
    deck.options([...picks,archive,...library.songs.values()])
  }
  function skip(offset:number){
    const current=featured()
    if(!current||picks.length<2)return
    selected=picks[(picks.indexOf(current)+offset+picks.length)%picks.length]
    choice.value=selected.id
    notice='';available=true
    configure(true)
  }
  const next=()=>skip(1)
  function configure(persist:boolean){
    player.configure(selected,enabled.checked,Number(volume.value),featured()&&sequence.checked&&picks.length>1?next:undefined)
    if(persist){
      const saved=save('localTrack',selected?.saved?selected.id:'')
      const loop=save('localLoop',selected?.saved&&enabled.checked?'1':'0')
      if(!save('localVolume',volume.value)||!save('musicSequence',sequence.checked?'1':'0')||!saved||!loop)notice='设置仅本页生效。'
    }
    refresh()
  }
  const selection=loadFeatured()
  async function open(){
    const [,collection]=await Promise.all([library.open(),selection])
    if(loaded){refresh();return}
    loaded=true;picks=collection
    if(isLocal(remembered)){
      selected=library.songs.get(remembered)??archive
      if(selected===archive){enabled.checked=false;notice='上次选择的曲目已不可用，已暂停循环。'}
    }else if(remembered.startsWith('pick:')){
      selected=picks.find(p=>p.id===remembered)??archive
      enabled.checked=selected!==archive&&read('localLoop','0')==='1'
      if(selected===archive)notice='上次的精选曲目不可用，已暂停播放。'
    }else if(!remembered&&picks.length)selected=picks[0]
    options();configure(false)
  }
  function close(){
    pending=undefined
    sound.stopPreview()
    if(!busy)notice=''
    refresh()
  }
  player.changed=state=>{available=state!=='error';refresh()}
  add.onclick=()=>{close();files.click()}
  files.onchange=async()=>{
    const list=Array.from(files.files??[])
    files.value=''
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
    notice=details.join('，')+'。'
    busy=false;available=true
    // Finishing an import after the pilot has left the dialog must not
    // switch the active file, or start a new one in the middle of a match.
    if(added.length&&!get('musicLibrary').hidden){
      selected=added[0];enabled.checked=false
    }
    options();configure(added.length>0)
  }
  choice.onchange=()=>{
    close();available=true
    selected=isLocal(choice.value)?library.songs.get(choice.value)??archive:picks.find(p=>p.id===choice.value)??archive
    configure(true)
  }
  button('prevPick').onclick=()=>skip(-1)
  button('nextPick').onclick=next
  volume.oninput=enabled.onchange=sequence.onchange=()=>{notice='';configure(true)}
  preview.onclick=()=>{
    if(player.previewing)close()
    else if(!preview.disabled){notice='';sound.previewLocal()}
  }
  remove.onclick=()=>{close();pending=removable();refresh()}
  button('cancelMusic').onclick=()=>{pending=undefined;refresh();remove.focus()}
  button('removeCopy').onclick=async()=>{
    if(busy||!pending||pending!==selected)return
    busy=true;notice='正在移除…';refresh()
    try{
      await library.remove(pending)
      enabled.checked=false;selected=library.songs.values().next().value??archive
      notice='已移除曲库副本。';available=true
    }catch{notice='未能移除，请稍后重试。'}
    pending=undefined;busy=false
    options();configure(true)
  }
  refresh()
  void open()
  return {open,close,refresh,lobby:deck.lobby,key:deck.key}
}

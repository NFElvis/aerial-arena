import type {Sound} from './sound.ts'
import {playlist,songMeta,type Song} from './featuredMusic.ts'

// The header always controls the lobby. The battle preview temporarily
// borrows the output without taking ownership of the lobby cursor.
export function hangarMusic(sound:Sound,read:(key:string,fallback:string)=>string,
  save:(key:string,v:string)=>boolean,onClose:()=>void){
  const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const input=(id:string)=>get<HTMLInputElement>(id)
  const button=(id:string)=>get<HTMLButtonElement>(id)
  const root=get('hangarMusic'),drawer=get('deckSettings'),toggle=button('openDeck')
  const home=get<HTMLSelectElement>('lobbySong'),sequence=input('lobbyQueue')
  const level=input('lobbyLevel'),play=button('deckPlay'),master=input('audio')
  const player=sound.hangar
  const remembered=read('lobbyTrack','')
  level.value=read('lobbyVolume','38')
  sequence.checked=read('lobbySequence','1')==='1'
  let songs:Song[]=[],selected:Song|undefined,loaded=false
  let visible=!document.hidden,wanted=false,failed=false,previewing=false
  const queue=()=>playlist(songs,selected)
  // Site autoplay policy can suspend Web Audio or reject the media
  // request. Resume only a pending player on real interaction. The play
  // button handles its own click, so unlocking can't also toggle it off.
  function unlock(e:Event){
    if(!master.checked||document.hidden||play.contains(e.target as Node))return
    if(!player.waiting&&!sound.library.waiting)return
    sound.kick(false)
    player.retry()
    sound.library.retry()
  }
  for(const name of ['pointerdown','keydown','click'])document.addEventListener(name,unlock,true)
  function expand(){
    drawer.hidden=false
    toggle.setAttribute('aria-expanded','true')
  }
  function collapse(){
    if(drawer.hidden)return
    drawer.hidden=true
    toggle.setAttribute('aria-expanded','false')
    onClose()
  }
  toggle.onclick=()=>drawer.hidden?expand():collapse()
  function outside(e:Event){
    if(!drawer.hidden&&!root.contains(e.target as Node))collapse()
  }
  document.addEventListener('pointerdown',outside,true)
  document.addEventListener('focusin',outside,true)
  function key(e:KeyboardEvent){
    if(e.code==='Escape'&&!drawer.hidden){
      e.preventDefault();collapse();toggle.focus();return true
    }
    return root.contains(e.target as Node)&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&
      (e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||
        e.code==='Space'||e.code==='Enter'||e.code==='NumpadEnter'||e.code.startsWith('Arrow'))
  }
  function refresh(){
    const muted=!master.checked,playing=player.playing
    home.disabled=!selected
    button('deckBack').disabled=button('deckNext').disabled=songs.length<2
    play.disabled=!selected||muted||!level.valueAsNumber
    const label=playing?'暂停大厅音乐':'播放大厅音乐'
    play.setAttribute('aria-label',label)
    play.title=muted?'当前已静音':!level.valueAsNumber?'大厅音乐音量为零':label
    play.querySelector('path')!.setAttribute('d',playing?'M7 5v14h3V5zM14 5v14h3V5z':'M7 4v16l13-8z')
    const state=muted?'静音':failed?'无法播放':previewing?'已暂停':player.waiting?'点击页面播放':
      playing?'播放中':!level.valueAsNumber?'音量为零':'已暂停'
    get('deckState').textContent='大厅音乐 · '+state
    get('deckTitle').title=home.title=selected?.name??''
    get('deckTitle').textContent=selected?.name??(loaded?'暂无曲目':'读取曲库…')
    const meta=get('lobbyMeta')
    meta.textContent=meta.title=selected?songMeta(selected):''
    get('lobbyPercent').textContent=level.value+'%'
    get('lobbyOrder').hidden=queue().length<2
  }
  player.changed=status=>{
    failed=status==='error'
    if(failed)wanted=false
    refresh()
  }
  function advance(){
    const list=queue()
    if(selected&&list.length>1&&wanted&&visible)select(list[(list.indexOf(selected)+1)%list.length])
  }
  function apply(){
    const run=!!selected&&visible&&wanted&&!previewing&&master.checked&&!!level.valueAsNumber
    player.configure(selected,run,level.valueAsNumber,sequence.checked&&queue().length>1?advance:undefined)
    if(run&&!player.playing&&!player.waiting){sound.kick(false);player.flight()}
    refresh()
  }
  function select(song:Song){
    selected=song;failed=false;home.value=song.id
    save('lobbyTrack',song.saved?song.id:'')
    apply()
    if(previewing)sound.stopPreview()
  }
  function options(list:Song[]){
    songs=list
    const prior=selected?.id??remembered
    const removed=!!selected&&!songs.some(s=>s.id===prior)
    selected=songs.find(s=>s.id===prior)
    if(!selected){
      wanted=false
      selected=songs.find(s=>'group' in s&&s.group==='lobby')??songs[0]
    }
    if(removed){
      save('lobbyTrack',selected?.saved?selected.id:'')
      save('lobbyPlay','0')
    }
    if(!loaded&&selected&&(!prior||prior===selected.id||prior.startsWith('archive:'))){
      const isDefault='group' in selected&&selected.group==='lobby'
      wanted=read('lobbyPlay',isDefault?'1':'0')==='1'
    }
    loaded=true
    home.value=selected?.id??''
    apply()
  }
  function skip(dir:number){
    if(selected&&songs.length>1)select(songs[(songs.indexOf(selected)+dir+songs.length)%songs.length])
  }
  button('deckBack').onclick=()=>skip(-1)
  button('deckNext').onclick=()=>skip(1)
  play.onclick=()=>{
    if(play.disabled)return
    wanted=!player.playing
    save('lobbyPlay',wanted?'1':'0')
    if(previewing)sound.stopPreview()
    if(player.waiting){sound.kick(false);player.retry();return}
    if(failed)player.stop()
    apply()
  }
  home.onchange=()=>{const song=songs.find(s=>s.id===home.value);if(song)select(song)}
  level.oninput=()=>{save('lobbyVolume',level.value);apply()}
  sequence.onchange=()=>{save('lobbySequence',sequence.checked?'1':'0');apply()}
  function lobby(on:boolean){
    visible=on
    if(!on)collapse()
    apply()
  }
  function preview(on:boolean){
    if(on===previewing)return
    previewing=on;apply()
  }
  function reset(){
    const song=songs.find(s=>'group' in s&&s.group==='lobby')
    if(!song)return
    sequence.checked=wanted=true
    save('lobbyPlay','1');save('lobbySequence','1')
    select(song)
  }
  return {lobby,options,refresh,key,preview,reset,expand,collapse}
}

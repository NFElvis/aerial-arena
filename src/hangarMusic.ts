import type {Sound} from './sound.ts'
import type {LocalSong} from './localMusic.ts'
import type {Featured} from './featuredMusic.ts'
import type {archive} from './archiveMusic.ts'

type Song=LocalSong|Featured|typeof archive
type Battle={choice:HTMLSelectElement,enabled:HTMLInputElement,volume:HTMLInputElement,sequence:HTMLInputElement}

// The two selectors share the list, never a stream, cursor or autoplay flag.
export function hangarMusic(sound:Sound,read:(key:string,fallback:string)=>string,
  save:(key:string,v:string)=>boolean,battle:Battle){
  const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const input=(id:string)=>get<HTMLInputElement>(id)
  const button=(id:string)=>get<HTMLButtonElement>(id)
  const root=get('hangarMusic'),drawer=get('deckSettings'),toggle=button('openDeck')
  const home=get<HTMLSelectElement>('lobbySong'),flight=get<HTMLSelectElement>('battleSong')
  const level=input('lobbyLevel'),play=button('deckPlay'),master=input('audio')
  const player=sound.hangar
  const remembered=read('lobbyTrack','')
  level.value=read('lobbyVolume','25')
  let songs:Song[]=[],selected:Song|undefined
  let visible=!document.hidden,wanted=false,failed=false
  function expand(on:boolean){
    drawer.hidden=!on
    toggle.setAttribute('aria-expanded',String(on))
  }
  toggle.onclick=()=>expand(!!drawer.hidden)
  document.addEventListener('pointerdown',e=>{
    if(!drawer.hidden&&!root.contains(e.target as Node))expand(false)
  },true)
  function key(e:KeyboardEvent){
    if(e.code==='Escape'&&!drawer.hidden){
      e.preventDefault();expand(false);toggle.focus();return true
    }
    return root.contains(e.target as Node)&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&
      (e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||
        e.code==='Space'||e.code==='Enter'||e.code==='NumpadEnter')
  }
  function refresh(){
    const muted=!master.checked
    if(muted)wanted=false
    const busy=battle.choice.disabled||!selected
    home.disabled=flight.disabled=busy
    button('deckBack').disabled=button('deckNext').disabled=busy||songs.length<2
    play.disabled=busy||muted||!level.valueAsNumber
    const playing=player.playing
    const label=playing?'暂停主界面音乐':'播放主界面音乐'
    play.setAttribute('aria-label',label)
    play.title=muted?'当前已静音':!level.valueAsNumber?'主界面音乐音量为零':label
    play.querySelector('path')!.setAttribute('d',playing?'M7 5v14h3V5zM14 5v14h3V5z':'M7 4v16l13-8z')
    get('deckState').textContent='主界面音乐'+(muted?' · 静音':failed?' · 无法播放':playing?' · 播放中':'')
    get('deckTitle').textContent=selected?.name??'读取曲库…'
    get('lobbyPercent').textContent=level.value+'%'
    flight.value=battle.enabled.checked?battle.choice.value:''
    input('battleLevel').value=battle.volume.value
    get('battlePercent').textContent=battle.volume.value+'%'
    get('battleOrder').hidden=!flight.value.startsWith('pick:')||songs.filter(s=>'key' in s).length<2
    input('battleQueue').checked=battle.sequence.checked
    get('deckNote').textContent=muted?master.disabled?'静音试玩，仅可选曲。':'声音已关闭，可在设置中开启。':
      failed?'这首歌暂时无法播放，请重试或换一首。':'点击播放开始听歌，离开主界面自动暂停。'
  }
  player.changed=status=>{
    failed=status==='error'
    if(failed)wanted=false
    refresh()
  }
  function apply(){
    const run=visible&&wanted&&master.checked&&!!level.valueAsNumber
    player.configure(selected,run,level.valueAsNumber)
    if(run&&!player.playing){sound.kick(false);player.flight()}
    refresh()
  }
  function select(song:Song){
    selected=song;failed=false;home.value=song.id
    save('lobbyTrack',song.saved?song.id:'')
    apply()
  }
  function options(list:Song[]){
    songs=list
    const prior=selected?.id??remembered
    selected=songs.find(song=>song.id===prior)
    if(!selected){wanted=false;selected=list[0]}
    const copy=()=>Array.from(battle.choice.children,el=>el.cloneNode(true))
    home.replaceChildren(...copy())
    flight.replaceChildren(new Option('关闭战斗音乐',''),...copy())
    home.value=selected.id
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
    // Clear a failed stream only on an explicit retry.
    if(failed)player.stop()
    apply()
  }
  home.onchange=()=>{const song=songs.find(s=>s.id===home.value);if(song)select(song)}
  level.oninput=()=>{save('lobbyVolume',level.value);apply()}
  // Forward edits through the existing settings handlers. This keeps the
  // playlist order, volume, preferences and in-flight settings in sync.
  flight.onchange=()=>{
    battle.enabled.checked=!!flight.value
    if(flight.value){
      battle.choice.value=flight.value
      battle.choice.dispatchEvent(new Event('change'))
    }else battle.enabled.dispatchEvent(new Event('change'))
  }
  input('battleLevel').oninput=()=>{
    battle.volume.value=input('battleLevel').value
    battle.volume.dispatchEvent(new Event('input'))
  }
  input('battleQueue').onchange=()=>{
    battle.sequence.checked=input('battleQueue').checked
    battle.sequence.dispatchEvent(new Event('change'))
  }
  function lobby(on:boolean){
    visible=on
    if(!on)expand(false)
    apply()
  }
  return {lobby,options,refresh,key}
}

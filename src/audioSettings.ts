import {isLocal,tracks,parseMix,type LocalId,type Selection,type Track} from './score.ts'
import {MusicLibrary,formats,limits,type LocalSong} from './localMusic.ts'
import type {MusicStatus} from './music.ts'
import type {AlertStatus} from './cockpitAudio.ts'
import type {AlertCue,VoiceLanguage} from './cockpitAlerts.ts'
import type {Sound} from './sound.ts'

const samples:Record<AlertCue,string>={'pull-up':'拉起','over-g':'过载',locked:'被锁定',incoming:'导弹来袭'}

export function mountAudioSettings(sound:Sound){
  const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const powerSwitch=byId<HTMLInputElement>('audio')
  let raw=null
  try{raw=localStorage.getItem('aa1.mix')}catch{}
  const mix=parseMix(raw),library=new MusicLibrary()
  const controls=document.createElement('div')
  controls.id='mixControls'
  controls.innerHTML=`
    <button type="button" id="soundOptions" class="wide" aria-expanded="false" aria-controls="mixPanel">
      <svg aria-hidden="true"><use href="#sound"/></svg>声音与配乐
      <span id="mixSummary"></span><svg aria-hidden="true"><use href="#arrow"/></svg>
    </button>
    <section id="mixPanel" hidden aria-label="声音与配乐">
      <p class="row"><span>音效音量 <output id="sfxValue" for="sfxVolume"></output></span>
        <input id="sfxVolume" type="range" aria-label="音效音量" min="0" max="100" step="1"></p>
      <div class="row" id="cockpitOptions">
        <span>告警语音</span>
        <select id="alertLanguage" aria-label="告警语音" aria-describedby="alertHint">
          <option value="zh">中文</option><option value="en">English</option><option value="off">关闭</option>
        </select>
        <div id="alertSamples" role="group" aria-label="试听座舱告警"></div>
        <p id="alertHint" role="status"></p>
      </div>
      <p class="row chooseMusic"><span>飞行配乐</span>
        <select id="music" aria-label="飞行配乐" aria-describedby="scoreHint"><option value="off">关闭</option>
          <optgroup id="originalSongs" label="原创配乐"></optgroup><optgroup id="mySongs" label="我的曲库" hidden></optgroup></select>
        <button id="musicPreview" type="button" aria-pressed="false" aria-describedby="scoreHint"><svg aria-hidden="true"><use href="#go"/></svg><span>试听</span></button></p>
      <p class="row"><span>配乐音量 <output id="musicValue" for="musicVolume"></output></span>
        <input id="musicVolume" type="range" aria-label="配乐音量" min="0" max="100" step="1"></p>
      <p id="scoreHint" role="status"></p>
      <div id="songTools">
        <input type="file" id="musicFiles" accept="${formats}" multiple hidden aria-label="选择本地音频文件">
        <button type="button" id="addMusic" aria-describedby="libraryInfo">＋ 导入本地音乐</button>
        <button type="button" id="removeMusic" hidden>移除曲目</button>
        <button type="button" id="cancelRemove" hidden>取消</button>
        <span id="songCount"></span>
      </div>
      <p id="libraryInfo">请导入有权使用的音乐，不上传。支持 MP3、WAV、M4A、OGG 等。单曲限 32&nbsp;MiB、20&nbsp;分钟，合计 128&nbsp;MiB。</p>
      <p id="libraryStatus" role="status"></p>
      <div id="scoreGuide"></div>
    </section>`
  byId('keySettings').after(controls)
  const button=byId<HTMLButtonElement>('soundOptions'),panel=byId('mixPanel')
  const master=powerSwitch.closest('p')!
  master.firstChild!.textContent='声音总开关'
  powerSwitch.setAttribute('aria-label','声音总开关')
  panel.prepend(master)
  const preview=byId<HTMLButtonElement>('musicPreview'),hint=byId('scoreHint')
  const language=byId<HTMLSelectElement>('alertLanguage'),alertHint=byId('alertHint')
  const sampleButtons=(Object.keys(samples) as AlertCue[]).map(cue=>{
    const key=document.createElement('button')
    key.type='button';key.dataset.alert=cue
    key.setAttribute('aria-label','试听'+samples[cue])
    key.innerHTML='<svg aria-hidden="true"><use href="#go"/></svg>'+samples[cue]
    key.onclick=()=>{if(alertState===cue)stopPreview();else sound.previewAlert(cue)}
    byId('alertSamples').append(key)
    return {cue,key}
  })
  const select=byId<HTMLSelectElement>('music'),sfx=byId<HTMLInputElement>('sfxVolume')
  const bgm=byId<HTMLInputElement>('musicVolume'),files=byId<HTMLInputElement>('musicFiles')
  const add=byId<HTMLButtonElement>('addMusic'),remove=byId<HTMLButtonElement>('removeMusic')
  const cancel=byId<HTMLButtonElement>('cancelRemove'),mine=byId('mySongs'),status=byId('libraryStatus')
  for(const key of Object.keys(tracks) as Track[])byId('originalSongs').append(new Option(tracks[key].name,key))
  sfx.value=String(mix.sfx);bgm.value=String(mix.music);language.value=mix.voice
  let on=powerSwitch.checked,persisted=true,loaded=false,busy=false,notice=''
  let state:MusicStatus='idle',pending:LocalId|undefined
  let alertState:AlertStatus='idle'
  const playing=()=>state==='loading'||state==='preview'
  const current=()=>isLocal(mix.track)?library.songs.get(mix.track):undefined
  function refresh(){
    const song=current(),score=mix.track==='off'||isLocal(mix.track)?null:tracks[mix.track]
    const name=score?.name??song?.name
    const style=score?.style??(song?'本地 · '+song.name:'')
    byId('mixSummary').textContent=!on?'已静音':name||'配乐关闭'
    byId('sfxValue').textContent=mix.sfx+'%'
    byId('musicValue').textContent=mix.music+'%'
    sfx.setAttribute('aria-valuetext',mix.sfx+'%');bgm.setAttribute('aria-valuetext',mix.music+'%')
    for(const {cue,key} of sampleButtons){
      const active=alertState===cue
      key.disabled=!on||!mix.sfx||busy
      key.setAttribute('aria-pressed',String(active))
      key.querySelector('use')!.setAttribute('href',active?'#pause':'#go')
    }
    const instruction=!on?'打开声音总开关后可试听。':!mix.sfx?'调高音效音量后可试听。':
      alertState==='unavailable'?'声音不可用，请检查浏览器的声音权限。':
      alertState==='fallback'?'语音暂不可用，已保留电子提示音。':
      alertState!=='idle'?'正在试听：'+samples[alertState]+(mix.voice==='off'?'（仅提示音）':''):
      mix.voice==='off'?'语音已关闭，仍保留电子提示音。':'点按试听。仅驾驶时播报，音量跟随音效。'
    if(alertHint.textContent!==instruction)alertHint.textContent=instruction
    preview.disabled=!on||!name||!mix.music||busy
    preview.title=playing()?'停止试听':'试听 16 秒'
    preview.setAttribute('aria-pressed',String(playing()))
    preview.querySelector('use')!.setAttribute('href',playing()?'#pause':'#go')
    preview.querySelector('span')!.textContent=playing()?'停止':'试听'
    const text=(!on?'声音已关闭，仍可调整偏好。':!name?'选择曲目后，在飞行、观战和回放时播放。':
      !mix.music?'调高配乐音量即可试听。':state==='loading'?(song?'正在读取音频…':'正在合成配乐…'):
      state==='unavailable'?'当前无法播放，请检查浏览器的声音权限或换一首重试。':
      state==='preview'?style+' · 正在试听 16 秒片段':style+' · 告警和受损时配乐自动减弱。')+
      (persisted?'':' 设置仅本次有效。')
    if(hint.textContent!==text)hint.textContent=text
    select.disabled=busy;add.disabled=busy;remove.disabled=busy
    remove.hidden=!song;cancel.hidden=!pending
    remove.textContent=pending?'确认移除':'移除曲目'
    byId('songCount').textContent=library.songs.size+' / '+limits.count+' 首'
    const where=!loaded?'正在读取本地曲库…':!library.persistent?'浏览器未开放存储，曲目仅本次有效。':
      song&&!song.saved?'此曲未能保存，刷新后需重新导入。':'曲库仅保存在当前浏览器。'
    const msg=pending?'只移除曲库副本，原文件不受影响。':notice+where
    if(status.textContent!==msg)status.textContent=msg
  }
  function options(){
    mine.replaceChildren()
    for(const song of library.songs.values()){
      const label=song.name+(song.saved?'':'（临时）')
      mine.append(new Option(label,song.id))
    }
    if(!loaded&&isLocal(mix.track))mine.append(new Option('正在读取曲库…',mix.track))
    mine.hidden=!mine.childElementCount
    select.value=mix.track
  }
  function save(){
    const song=current()
    // Never leave a reference to an in-memory-only song in saved settings.
    const saved=song&&!song.saved?{...mix,track:'off'}:mix
    try{localStorage.setItem('aa1.mix',JSON.stringify(saved));persisted=true}catch{persisted=false}
    sound.configure(mix,song);refresh()
  }
  async function load(){
    await library.open()
    if(loaded)return
    loaded=true
    if(isLocal(mix.track)&&!current()){
      mix.track='off';notice='上次选择的曲目不可用，请重新导入。'
    }
    options();sound.configure(mix,current());refresh()
  }
  sound.musicStatus=status=>{state=status;refresh()}
  sound.alertStatus=status=>{alertState=status;refresh()}
  function stopPreview(){
    if(playing()||Object.hasOwn(samples,alertState))sound.stopPreview()
    if(pending){pending=undefined;refresh()}
  }
  function power(enabled:boolean){
    on=enabled
    sound.power(on)
    document.querySelectorAll('button.sound').forEach(b=>b.setAttribute('aria-pressed',String(on)))
    refresh()
  }
  select.onchange=()=>{
    const resume=playing()
    stopPreview();state='idle';notice='';mix.track=select.value as Selection
    save()
    if(resume&&!preview.disabled)sound.preview()
  }
  language.onchange=()=>{
    alertState='idle'
    mix.voice=language.value as VoiceLanguage
    save()
  }
  sfx.oninput=bgm.oninput=()=>{mix.sfx=Number(sfx.value);mix.music=Number(bgm.value);save()}
  preview.onclick=()=>{if(playing())stopPreview();else sound.preview()}
  button.onclick=()=>{
    panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden))
    if(panel.hidden)stopPreview()
    else if(!loaded)void load()
  }
  add.onclick=()=>{stopPreview();files.click()}
  files.onchange=async()=>{
    const list=Array.from(files.files??[])
    files.value=''
    if(!list.length||busy)return
    busy=true;notice='正在准备音频…';refresh()
    await load()
    const added:LocalSong[]=[],errors=new Map<string,number>()
    for(const [i,file] of list.entries()){
      if(library.songs.size>=limits.count){errors.set('曲库已满',list.length-i);break}
      notice='正在导入 '+(i+1)+' / '+list.length+'…';refresh()
      try{added.push(await library.add(file))}
      catch(e){
        const reason=e instanceof Error&&!(e instanceof DOMException)?e.message:'读取失败'
        errors.set(reason,(errors.get(reason)??0)+1)
      }
    }
    busy=false
    const result=added.length?['已加入 '+added.length+' 首']:[]
    const temporary=added.filter(song=>!song.saved).length
    if(temporary&&temporary<added.length)result.push('其中 '+temporary+' 首为临时曲目')
    if(errors.size)result.push(...Array.from(errors,([message,n])=>message+' × '+n))
    notice=result.join('；')+'。'
    if(added.length&&!panel.closest('[hidden]')){
      mix.track=added[0].id;state='idle'
      options();save()
    }else{options();refresh()}
  }
  remove.onclick=async()=>{
    const song=current()
    if(!song||busy)return
    if(pending!==song.id){pending=song.id;refresh();return}
    stopPreview();busy=true;refresh()
    try{
      await library.remove(song)
      state='idle';mix.track='off';notice='已移除曲库副本。'
      options();save()
    }catch{notice='暂时无法移除，请重试。'}
    busy=false;refresh()
    if(!panel.closest('[hidden]'))select.focus()
  }
  cancel.onclick=()=>{pending=undefined;refresh();remove.focus()}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.mute()})
  window.addEventListener('pagehide',()=>sound.mute())
  options();sound.configure(mix);refresh()
  if(isLocal(mix.track))void load()
  return {power,stopPreview}
}

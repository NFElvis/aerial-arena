import {arenas} from './venues.ts'
import type {Line} from './commentary.ts'

// SpeechSynthesis bypasses the game's mixer. Never enqueue without an
// explicit opt-in, and never fall back to a network or default voice.
export function localVoices(voices:SpeechSynthesisVoice[]){
  return voices.filter(v=>v.localService&&/^zh[-_](CN|Hans|SG|TW|Hant)(?:[-_]|$)/i.test(v.lang))
}
export class Announcer{
  private last?:Line
  private active?:SpeechSynthesisUtterance
  private synth?:SpeechSynthesis
  private fail:()=>void
  constructor(synth:SpeechSynthesis|undefined,fail:()=>void){
    this.synth=synth;this.fail=fail
  }
  stop(reset=false){
    if(reset)this.last=undefined
    if(!this.active)return
    this.active=undefined
    this.synth?.cancel()
  }
  play(line:Line|undefined,voice:SpeechSynthesisVoice|undefined,level:number,onTime:boolean){
    if(!voice||!voice.localService||!this.synth||!(level>0)){this.stop();return}
    if(!line||line===this.last)return
    // Seeking into the middle of a sentence leaves it as a subtitle.
    this.last=line
    if(!onTime)return
    this.stop()
    try{
      const phrase=this.active=new SpeechSynthesisUtterance(line.text.replace(/(\d+)%/g,'百分之$1'))
      phrase.lang=voice.lang;phrase.voice=voice
      phrase.volume=Math.min(1,level/100)
      phrase.rate=1.12
      phrase.onend=()=>{if(this.active===phrase)this.active=undefined}
      phrase.onerror=()=>{
        if(this.active!==phrase)return
        this.active=undefined;this.fail()
      }
      this.synth.speak(phrase)
    }catch{this.active=undefined;this.fail()}
  }
}

export function booth(read:(key:string,fallback:string)=>string,save:(key:string,value:string)=>boolean,
  audio:HTMLInputElement,silent:boolean,notify:(message:string)=>void){
  const get=(id:string)=>document.getElementById(id)!
  const pick=get('talkVoice') as HTMLSelectElement
  const volume=get('talkVolume') as HTMLInputElement
  const voiceButton=get('talkOn') as HTMLButtonElement
  const preview=get('talkTest') as HTMLButtonElement
  const modes=['talkOff','talkText','talkOn']
  const synth=!silent&&'speechSynthesis' in window&&'SpeechSynthesisUtterance' in window?window.speechSynthesis:undefined
  const mic=new Announcer(synth,()=>{
    mode=1;failed=true;refresh()
    if(get('booth').hidden)notify('本机语音不可用，已切换为字幕')
  })
  let mode=read('commentary','1')==='0'?0:1
  let voices:SpeechSynthesisVoice[]=[],voice:SpeechSynthesisVoice|undefined,failed=false
  volume.value=read('commentaryLevel','48')
  const audible=()=>!silent&&audio.checked&&!document.hidden
  function refresh(){
    const reason=silent?'静音试玩仅提供字幕。':!audio.checked?'游戏声音已关闭，开启后可用语音。':
      !synth?'当前浏览器不支持本机语音。':!voice?'暂未找到本机中文语音，可继续使用字幕。':
      failed?'语音播放失败，请换个音色重试。':'语音只在本页启用。手动变速时仅显示字幕。'
    get('talkNote').textContent=reason
    voiceButton.disabled=preview.disabled=pick.disabled=volume.disabled=!voice||!audible()
    preview.disabled||=!volume.valueAsNumber
    for(const [i,id] of modes.entries())get(id).setAttribute('aria-pressed',String(i===mode))
    get('talkPercent').textContent=volume.value+'%'
    get('airTalk').textContent='解说 · '+['关','字幕',voice&&audio.checked&&volume.valueAsNumber?'语音':'字幕'][mode]
  }
  function load(){
    const remembered=voice?.voiceURI??read('commentaryVoice','')
    try{voices=localVoices(synth?.getVoices()??[])}catch{voices=[]}
    voice=voices.find(v=>v.voiceURI===remembered)??voices.find(v=>v.default)??voices[0]
    if(!voices.length&&mode===2){mic.stop();mode=1}
    const aliases:Record<string,string>={Kangkang:'康康',Huihui:'慧慧',Yaoyao:'瑶瑶'}
    pick.replaceChildren(...voices.map((v,i)=>{
      const name=v.name.replace(/^Microsoft /,'').split(' - ')[0]
      return new Option(aliases[name]??name,String(i))
    }))
    if(!voice)pick.append(new Option('暂无本机中文音色',''))
    else pick.value=String(voices.indexOf(voice))
    refresh()
  }
  modes.forEach((id,i)=>get(id).onclick=()=>{
    mic.stop();mode=i;failed=false
    save('commentary',mode?'1':'0')
    refresh()
  })
  pick.onchange=()=>{
    mic.stop();voice=voices[pick.selectedIndex];failed=false
    if(voice)save('commentaryVoice',voice.voiceURI)
    refresh()
  }
  volume.oninput=()=>{
    mic.stop();save('commentaryLevel',volume.value);refresh()
  }
  preview.onclick=()=>{
    if(!audible()||preview.disabled)return
    failed=false;refresh()
    mic.play({tick:0,stop:1,topic:'开场',text:arenas.city.name+'上空，双方迎头接近。'},voice,volume.valueAsNumber,true)
  }
  function open(){
    load()
    synth?.addEventListener('voiceschanged',load)
    get(modes[mode]).focus({preventScroll:true})
  }
  function close(){
    synth?.removeEventListener('voiceschanged',load)
    mic.stop()
  }
  function speak(line:Line|undefined,onTime:boolean,playing:boolean){
    if(mode!==2||!playing||!audible()){mic.stop();return}
    mic.play(line,voice,volume.valueAsNumber,onTime)
  }
  refresh()
  return {open,close,refresh,speak,get captions(){return mode!==0},stop:(reset=false)=>mic.stop(reset)}
}

import {fleet} from '../fleet.ts'
import type {Raid,RaidCamera,RaidEvent} from './types.ts'
import {Commentary13,Voice13,type Talk13} from './show13Call.ts'
import {
  Director13,angles13,alive13,available13,clipLens13,clipSpeed13,ending13,map13,
  nextLens13,picks13,playlist13,rowOrder13,sameLens13,seat13,aircraft13,pilot13,stamp13,verdict13,
  type Angle13,type Beat13,type Lens13
} from './show13Plan.ts'
import type {Story141} from './story141.ts'
import {Director15,guide15,highlightEnd15,openClip15,type Guide15,type Hits15} from './director15.ts'
declare const R15_EDITION:boolean
const edited=typeof R15_EDITION!=='undefined'&&R15_EDITION
import {show13Styles} from './show13Styles.ts'
export {hasEnding} from './show13Plan.ts'

export type Show13Host={
  host:HTMLElement
  silent:boolean
  seek:(tick:number,cam:Lens13,rate:number,play:boolean)=>void
  select:(cam?:Lens13)=>void
  speed:(rate:number)=>void
  pause:()=>void
  prepareEnd?:()=>number|undefined
  clearEnd?:()=>void
  endInfo?:()=>{caption:string,detail:string,progress:number,verdict:boolean}|undefined
}
export type Show13Flags={
  watch:boolean
  film:boolean
  auto:boolean
  paused:boolean
  speed:number
  audio:boolean
  clean:boolean
}
type Segment={
  list:Beat13[],index:number,angle:Angle13,rate:number,until:number,
  done?:(()=>void),completed:boolean,classic?:boolean,single?:boolean,manualRate?:number
}
const setText=(e:Element,value:string)=>{if(e.textContent!==value)e.textContent=value}
const option=(label:string,value:string)=>new Option(label,value)
const sceneName=(e:Beat13)=>e.terminal?'终局回放':'精彩时刻'
const moment=(beat:Beat13,tick:number)=>{
  const gap=(beat.tick-tick)/60
  return gap>0?('−'+gap.toFixed(1)+' s'):gap===0?'当前事件':'+'+(-gap).toFixed(1)+' s'
}

// No simulation access beyond the state and event stream. The host retains
// authority over playback, manual controls, archive validation and scoring.
export class Show13{
  private port:Show13Host
  private deck:HTMLElement
  private toolbar:HTMLElement
  private caption:HTMLElement
  private end:HTMLElement
  private lineup:HTMLElement
  private intro:'ready'|'playing'|'closed'='closed'
  private button:HTMLButtonElement
  private seat:HTMLSelectElement
  private lens:HTMLSelectElement
  private picks:HTMLSelectElement
  private final:HTMLButtonElement
  private talk:HTMLSelectElement
  private activeAngle:HTMLSelectElement
  private autoAngle:HTMLSelectElement
  private release:HTMLButtonElement
  private brand:HTMLElement
  private map:HTMLElement
  private voices:Voice13
  private script=new Commentary13()
  private director=new Director13()
  private broadcast=edited?new Director15():undefined
  private guide?:Guide15
  private clip?:Segment
  private story?:Story141
  private prior:HTMLButtonElement
  private next:HTMLButtonElement
  private queueTimer?:ReturnType<typeof setTimeout>
  private state?:Raid
  private camera?:Lens13
  private flags?:Show13Flags
  private finalBeat?:Beat13
  private beats:Beat13[]=[]
  private seenMask=''
  private visible=false
  private recording=false
  private fullTime=0
  private canTalk=false
  constructor(port:Show13Host){
    this.port=port
    const host=port.host,doc=host.ownerDocument
    const style=doc.createElement('style')
    style.textContent=show13Styles
    host.append(style)
    this.deck=host.querySelector<HTMLElement>('#deck')??host
    const toolbar=this.toolbar=doc.createElement('div')
    toolbar.className='show13';toolbar.id='show13Desk';toolbar.hidden=true
    toolbar.setAttribute('role','group')
    toolbar.setAttribute('aria-label','观战导播台')
    this.deck.prepend(toolbar)
    this.lineup=doc.createElement('section')
    this.lineup.id='show13Lineup'
    this.lineup.setAttribute('aria-label','出场阵容')
    this.lineup.hidden=true
    host.append(this.lineup)
    const control=<K extends 'select'|'button'>(kind:K,id:string,title:string,group:HTMLElement=toolbar)=>{
      const el=doc.createElement(kind)
      el.id='show13'+id;el.title=title;el.setAttribute('aria-label',title)
      if(kind==='button'){el.setAttribute('type','button');el.textContent=title}
      // Game key bindings must not also trigger on native menu activation.
      el.addEventListener('keydown',e=>{
        if(e instanceof KeyboardEvent&&['Space','Enter','Tab','Escape'].includes(e.code))e.stopPropagation()
      })
      group.append(el)
      return el
    }
    const meta=doc.createElement('div')
    meta.className='show13meta'
    this.brand=doc.createElement('b')
    this.map=doc.createElement('i')
    meta.append(this.brand,this.map)
    toolbar.append(meta)
    this.button=control('button','Auto','自动导播')
    this.button.onclick=()=>{
      this.stop()
      if(this.flags?.auto&&this.camera)this.port.select({...this.camera,cut:true})
      else this.port.select()
      this.button.blur()
    }
    this.seat=control('select','Seat','观察机位')
    this.seat.onchange=()=>{
      this.selectSeat(Number(this.seat.value),'track')
      this.seat.blur()
    }
    this.lens=control('select','Lens','镜头')
    for(const [key,name] of [['track','交锋'],['chase','追尾'],['cockpit','座舱'],['portrait','特写'],['wide','全景'],['missile','导弹']]){
      this.lens.add(option(name,key))
    }
    this.lens.onchange=()=>{
      this.selectSeat(this.camera?.focus??1,this.lens.value as RaidCamera['mode']|'cockpit')
      this.lens.blur()
    }
    this.prior=control('button','Prior','上一段')
    this.prior.onclick=()=>this.changeBeat(-1)
    this.next=control('button','Next','下一段')
    this.next.onclick=()=>this.changeBeat(1)
    this.picks=control('select','Picks','精彩时刻')
    this.picks.onchange=()=>{
      const choice=this.picks.value
      this.picks.selectedIndex=0;this.picks.blur()
      if(choice==='strategy')this.strategy()
      else if(choice.startsWith('beat-'))this.strategy(Number(choice.slice(5)))
      else if(choice==='all')this.playlist()
      else if(choice)this.highlight(Number(choice))
    }
    this.final=control('button','Ending','终局回放')
    this.final.onclick=()=>{this.final.blur();this.ending()}
    this.activeAngle=control('select','Angle','重看角度')
    this.activeAngle.onchange=()=>this.recut(this.activeAngle)
    this.release=control('button','Release','退出片段')
    this.release.onclick=()=>{this.release.blur();this.stop();this.port.select()}
    this.talk=control('select','Talk','赛况解说')
    this.talk.add(option('解说关','off'));this.talk.add(option('解说字幕','text'))
    this.talk.add(option('中文语音','voice'))
    this.voices=new Voice13(port.silent,()=>this.syncTalk())
    this.talk.onchange=()=>{
      const entry=this.talk.value
      if(entry.startsWith('voice'))this.voices.set('voice',Number(entry.slice(5))||0)
      else this.voices.set(entry as Talk13)
      this.talk.blur()
      if(this.flags&&this.state&&this.camera)this.frame(this.state,this.camera,this.flags)
    }
    const cap=this.caption=doc.createElement('div')
    cap.id='show13Caption';cap.className='show13line';cap.hidden=true
    cap.append(doc.createElement('b'),doc.createElement('span'))
    const track=this.deck.querySelector('#trackLabel')
    if(track)track.after(cap)
    else toolbar.after(cap)
    const end=this.end=doc.createElement('section')
    end.className='show13final';end.id='show13Replay';end.hidden=true
    const copy=doc.createElement('div')
    copy.className='show13copy'
    copy.append(doc.createElement('b'),doc.createElement('span'))
    end.append(copy)
    this.autoAngle=control('select','EndView','终局机位',end)
    this.autoAngle.onchange=()=>this.recut(this.autoAngle)
    const skip=control('button','Skip','跳过',end)
    skip.onclick=()=>this.skip()
    end.append(doc.createElement('i'));host.append(end)
    this.syncTalk()
  }
  get automatic(){return !!this.clip?.done}
  get tactics(){return !!this.story&&this.clip?.list===this.story.beats}
  get finishedStory(){return !!(this.tactics&&this.clip?.completed&&!this.advancing)}
  get inClip(){return !!this.clip}
  finishClassic(){
    const c=this.clip
    if(!c?.classic||c.completed)return
    c.completed=true
    if(c.index+1<c.list.length)this.begin(c.list,c.index+1,'director',c.done)
    else if(c.done)this.skip()
    else this.port.pause()
  }
  get moments(){return this.beats as readonly Beat13[]}
  private syncTalk(){
    const audio=!!this.flags?.audio&&this.voices.ready
    const voiceId=(i:number)=>i>0?'voice'+i:'voice'
    while(this.talk.options.length>2)this.talk.remove(2)
    if(audio){
      for(const [i,label] of this.voices.labels.entries())
        this.talk.add(option('语音 · '+label,voiceId(i)))
    }else{
      const note=!this.flags?.audio?'声音已关闭':this.voices.muted?'解说音量为零':'本机语音不可用'
      const unavailable=option(note,'voice')
      unavailable.disabled=true;this.talk.add(unavailable)
    }
    this.talk.value=this.voices.mode!=='voice'?this.voices.mode:audio?voiceId(this.voices.selected):'text'
    this.talk.title='赛况解说 · '+this.talk.selectedOptions[0].text
  }
  private selectSeat(i:number,mode:RaidCamera['mode']|'cockpit'){
    const s=this.state
    if(!s||!alive13(s,i))return
    this.stop()
    const view:Lens13=mode==='cockpit'?{mode:'chase',focus:i,cockpitView:'cockpit',cut:true}:
      mode==='track'?{mode,focus:i,cut:true}:nextLens13(s,i,mode)
    this.port.select(view)
  }
  private seats(s:Raid){
    const mask=s.p.map(p=>p.life>0?'1':'0').join('')
    if(mask===this.seenMask)return
    this.seenMask=mask
    this.seat.replaceChildren()
    for(const i of rowOrder13(s)){
      const seat=seat13(s,i),name=aircraft13(s,i),pilot=pilot13(s,i)
      const label=[seat,name,pilot&&pilot!==name?pilot:''].filter(Boolean).join(' · ')
      const opt=option(label+(alive13(s,i)?'':' · 出局'),String(i))
      opt.disabled=!alive13(s,i)
      this.seat.add(opt)
    }
    this.seat.disabled=!mask.includes('1')
    this.lens.disabled=this.seat.disabled
  }
  private buildLineup(s:Raid){
    const doc=this.lineup.ownerDocument
    this.lineup.replaceChildren()
    if(!s.network)return
    for(const side of [1,0]){
      const team=doc.createElement('div')
      team.dataset.side=side?'blue':'red'
      const title=doc.createElement('b')
      title.textContent=side?'蓝队出场':'红队出场'
      team.append(title)
      for(const i of rowOrder13(s)){
        if(s.sides?.[i]!==side)continue
        const row=doc.createElement('div')
        const number=doc.createElement('i'),pilot=doc.createElement('span'),machine=doc.createElement('small')
        number.textContent=seat13(s,i)
        const jet=aircraft13(s,i),name=pilot13(s,i)
        pilot.textContent=name&&name!==jet?name:jet
        machine.textContent=name&&name!==jet?jet:fleet[s.p[i].jet].code
        row.append(number,pilot,machine);team.append(row)
      }
      this.lineup.append(team)
    }
  }
  private opening(s:Raid,flags:Show13Flags){
    if(this.intro==='closed')return
    if(this.intro==='ready'){
      if(!flags.watch)return
      this.intro=s.tick<18&&flags.auto&&!flags.clean&&!this.clip?'playing':'closed'
    }
    if(s.tick>=180||!flags.auto||flags.clean||!flags.watch||this.clip||s.winner)this.intro='closed'
    this.lineup.hidden=this.intro!=='playing'
    if(!this.lineup.hidden)this.lineup.style.opacity=String(Math.min(1,(s.tick+4)/12,(180-s.tick)/25))
  }
  reset(s:Raid,events?:readonly RaidEvent[],story?:Story141,hits?:Hits15){
    this.guide=edited&&s.network&&events?guide15(events,hits):undefined
    this.story=story
    this.stop()
    this.state=s;this.flags=this.camera=undefined
    this.recording=events!==undefined
    this.finalBeat=events?ending13(s,events):undefined
    this.fullTime=events?s.tick:0
    this.beats=events?picks13(s,events):[]
    this.seenMask=''
    this.seats(s)
    this.picks.replaceChildren(option('精选 · '+this.beats.length+' 段',''))
    if(story){
      this.picks.options[0].textContent='回放选段'
      const group=this.picks.ownerDocument.createElement('optgroup')
      group.label='战术复盘'
      group.append(option('战术连播 · '+story.beats.length+' 段','strategy'))
      for(const [i,b] of story.beats.entries())group.append(option(stamp13(b.tick)+'　'+(b.terminal?'终场':b.name),'beat-'+i))
      this.picks.append(group)
    }
    if(this.beats.length>1)this.picks.add(option('精选连播','all'))
    for(const [i,b] of this.beats.entries())this.picks.add(option(stamp13(b.tick)+'　'+b.name,String(i)))
    this.canTalk=!!s.network
    this.intro=s.network?'ready':'closed'
    this.buildLineup(s)
    this.voices.load()
    this.syncTalk()
    this.map.textContent=map13(s)
  }
  private display(on:boolean){
    const auto=this.automatic&&on,desk=on&&!auto
    if(this.visible===on&&this.toolbar.hidden===!desk&&this.end.hidden===!auto)return
    this.visible=on
    this.end.hidden=!auto
    this.toolbar.hidden=!desk
    this.deck.classList.toggle('r13Desk',desk)
    this.port.host.classList.toggle('r13Watching',desk)
    if(!desk)this.line()
  }
  private line(topic='',message='',clip=false){
    this.caption.hidden=!message
    this.deck.classList.toggle('r13Line',!!message)
    if(!message)return
    const kind=clip?'moment':'call'
    if(this.caption.dataset.scene!==kind)this.caption.dataset.scene=kind
    setText(this.caption.firstElementChild!,topic)
    setText(this.caption.lastElementChild!,message)
  }
  stop(){
    clearTimeout(this.queueTimer);this.queueTimer=undefined
    const old=this.clip
    this.port.clearEnd?.()
    if(this.intro==='playing')this.intro='closed'
    this.lineup.hidden=true
    this.clip=undefined
    this.director.reset();this.broadcast?.reset();this.script.reset();this.voices.stop()
    this.display(false)
    if(old&&old.rate!==1)this.port.speed(1)
  }
  skip(){
    const done=this.clip?.done
    this.stop()
    done?.()
  }
  private recut(select:HTMLSelectElement){
    const c=this.clip
    if(c)this.begin(c.list,c.index,select.value as Angle13,c.done,c.single,c.manualRate)
    select.blur()
  }
  private begin(list:Beat13[],index:number,angle:Angle13,done?:()=>void,single=false,manualRate?:number){
    const b=list[index]
    if(!this.recording||!b||b.last<=0)return false
    this.stop()
    let lead=b.terminal&&angle==='director'?this.port.prepareEnd?.():undefined
    if(lead!==undefined&&list===this.story?.beats){
      // Never cut away the start of a merged engagement or rewind into a
      // previous segment in order to force a two-aircraft finale.
      const previous=list[index-1]
      if(previous&&lead<=previous.last||this.story.moments.some(m=>m.tick>=b.first&&m.tick<lead!)){
        this.port.clearEnd?.()
        lead=undefined
      }
    }
    const rate=manualRate??(lead===undefined?clipSpeed13(b,b.first):1)
    const until=this.guide&&angle==='director'&&list!==this.story?.beats?highlightEnd15(b,this.guide):b.last
    this.clip={list,index,angle,done,rate,until,completed:false,classic:lead!==undefined,single,manualRate}
    for(const menu of [this.activeAngle,this.autoAngle]){
      menu.replaceChildren(...angles13(b).map(([value,name])=>option(name,value)))
      menu.value=angle
      if(lead!==undefined)menu.options[0].textContent='经典运镜'
    }
    const lens:Lens13={focus:angle==='victim'||b.orphan?b.target:b.actor,
      mode:angle==='wide'||b.kind==='decision'&&angle==='director'?'wide':
        angle==='victim'||b.kind==='crash'||b.kind==='maneuver'?'portrait':angle==='pilot'?'chase':'track',cut:true}
    if(lens.mode==='track'&&b.actor!==b.target&&!b.orphan)lens.partner=b.target
    const preset=this.guide&&angle==='director'&&lead===undefined?openClip15(b,this.guide):lens
    this.port.seek(lead??b.first,preset,rate,true)
    return true
  }
  ending(done?:()=>void){return this.finalBeat?this.begin([this.finalBeat],0,'director',done):false}
  highlight(index:number){
    const beat=this.beats[index]
    return beat?this.begin([beat],0,'director'):false
  }
  playlist(){return this.begin(playlist13(this.beats,this.finalBeat),0,'director')}
  strategy(index?:number){
    return !!this.story&&this.begin(this.story.beats,index??0,'director',undefined,index!==undefined)
  }
  private changeBeat(delta:number){
    const c=this.clip
    if(c&&this.tactics)this.begin(c.list,c.index+delta,'director',undefined,c.single,c.manualRate)
    this.prior.blur();this.next.blur()
  }
  retime(rate:number){
    if(!this.tactics||!this.clip)return false
    this.clip.manualRate=this.clip.rate=rate
    return true
  }
  replayStory(){
    const c=this.clip
    if(!this.tactics||!c?.completed)return false
    return this.begin(c.list,c.single?c.index:0,c.single?c.angle:'director',undefined,c.single,c.manualRate)
  }
  get advancing(){
    const c=this.clip
    return !!(this.tactics&&c?.completed&&!c.single&&c.index+1<c.list.length)
  }
  advance(){if(this.advancing)this.changeBeat(1)}
  private complete(c:Segment,s:Raid){
    if(c.completed)return
    c.completed=true
    if(this.tactics){
      if(!this.advancing&&!s.winner)this.port.pause()
      return
    }
    if(!s.winner)this.port.pause()
    const next=c.index+1
    if(next<c.list.length||c.done){
      this.queueTimer=setTimeout(()=>{
        if(this.clip!==c)return
        if(next<c.list.length)this.begin(c.list,next,'director',c.done)
        else this.skip()
      },c.done?1350:450)
    }
  }
  step(s:Raid,cam:Lens13,autoView:boolean):Lens13|undefined{
    this.state=s
    const c=this.clip
    if(c?.classic)return
    if(c){
      const b=c.list[c.index]
      if(s.tick<b.first||s.tick>c.until){this.stop();return}
      const rate=c.manualRate??clipSpeed13(b,s.tick)
      if(rate!==c.rate){c.rate=rate;this.port.speed(rate)}
      if(s.tick>=c.until)this.complete(c,s)
      if(this.broadcast&&this.guide&&c.angle==='director'&&s.network)
        return this.broadcast.cut(s,cam,rate,this.guide,b)
      const shot=clipLens13(s,b,c.angle)
      // Preserve the last contact camera through the very first impact
      // frame. RaidView keeps a freshly lost aircraft for the breakup.
      if(b.terminal&&s.winner&&cam.focus===b.target&&b.kind!=='decision'&&cam.mode!=='missile')return
      return sameLens13(cam,shot)?undefined:shot
    }
    if(s.network&&this.flags?.watch)this.script.observe(s)
    if(autoView&&s.network){
      if(this.broadcast)return this.broadcast.cut(s,cam,this.flags?.speed,this.guide)
      return this.director.cut(s,cam)
    }
    this.director.reset();this.broadcast?.reset()
  }
  frame(s:Raid,cam:Lens13,flags:Show13Flags){
    const changed=this.flags?.audio!==flags.audio
    this.state=s;this.camera=cam;this.flags=flags
    if(changed)this.syncTalk()
    this.opening(s,flags)
    this.display(flags.watch&&!flags.clean)
    if(!this.visible){this.voices.stop();return}
    const c=this.clip,b=c?.list[c.index]
    const info=c?.classic?this.port.endInfo?.():undefined
    if(c&&b&&this.automatic){
      this.voices.stop()
      const result=s.tick===b.last&&(!info||info.verdict)?verdict13(s):''
      if(this.end.classList.contains('classic141')!==!!info)this.end.classList.toggle('classic141',!!info)
      if(info){
        if(!this.end.querySelector('strong')){
          const time=this.end.ownerDocument.createElement('time')
          const verdict=this.end.ownerDocument.createElement('strong')
          this.end.querySelector('.show13copy')!.append(time,verdict)
        }
        setText(this.end.querySelector('time')!,map13(s)+'　·　'+stamp13(this.fullTime))
        setText(this.end.querySelector('strong')!,result)
      }
      const title=result||sceneName(b)
      const name=angles13(b).find(x=>x[0]===c.angle)?.[1]
      const detail=result?(b.kind==='decision'?s.reason.split(' · ')[0]||b.name:b.name):
        b.kind==='decision'?map13(s)+'　·　'+stamp13(s.tick):'距终场 '+(Math.max(0,b.tick-s.tick)/60).toFixed(1)+' s'
      setText(this.end.querySelector('b')!,info?'终场　/　'+info.caption:title+'　/　'+name+(result?'':'　'+c.rate+'×'))
      setText(this.end.querySelector('span')!,info?info.detail:detail)
      const side=!result?'play':s.winner==='draw'?'draw':s.winner==='team'?'blue':'red'
      if(this.end.dataset.side!==side)this.end.dataset.side=side
      this.end.querySelector('i')!.style.transform='scaleX('+(info?.progress??Math.min(1,Math.max(0,(s.tick-b.first)/Math.max(1,b.last-b.first))))+')'
      return
    }
    this.seats(s)
    this.seat.value=String(this.guide&&flags.auto?cam.focus:available13(s,cam.focus))
    this.lens.value=cam.mode==='chase'&&cam.cockpitView==='cockpit'?'cockpit':cam.mode
    if(this.button.getAttribute('aria-pressed')!==String(flags.auto))this.button.setAttribute('aria-pressed',String(flags.auto))
    this.toolbar.classList.toggle('r13Clip',!!c)
    this.prior.hidden=this.next.hidden=!this.tactics||!c||c.list.length===1
    if(!this.prior.hidden&&c){
      this.prior.disabled=c.index===0;this.next.disabled=c.index===c.list.length-1
    }
    this.picks.hidden=!flags.film||!this.beats.length&&!this.story
    this.final.hidden=!flags.film||!this.finalBeat||!!b?.terminal
    this.activeAngle.hidden=!c
    this.release.hidden=!c
    this.lens.hidden=this.seat.hidden=this.button.hidden=!!c
    this.talk.hidden=!this.canTalk||!!c
    setText(this.brand,c&&this.tactics?'战术复盘　'+(c.index+1)+' / '+c.list.length:c&&b?sceneName(b):s.config.rivals?s.config.team.length+' 对 '+s.config.rivals.length:'王牌战')
    if(c&&b){
      this.voices.stop()
      if(info){this.line(info.caption,info.detail,true);return}
      if(this.guide){
        const pending=s.tick<b.tick||this.tactics&&this.story?.moments.some(m=>
          m.tick>=b.first&&m.tick<=b.last&&m.tick>s.tick)
        if(pending){
          this.line(stamp13(s.tick),b.terminal?'终局回放':'交锋回放',true)
          return
        }
      }
      if(this.tactics&&this.story){
        const shot=this.story.beats[c.index]
        this.line(stamp13(b.tick)+'　'+(b.terminal?'终场':b.name),shot.fact,true)
        return
      }
      const end=s.tick===this.fullTime?verdict13(s):''
      const label=end||((c.list.length>1?(c.index+1)+' / '+c.list.length+'　':'')+
        (s.tick>=b.tick?b.name:b.terminal?'终局回放':b.kind==='kill'||b.kind==='crash'?'交锋回放':b.name))
      this.line(b.kind==='decision'?stamp13(s.tick):moment(b,s.tick),label,true)
      return
    }
    if(!this.canTalk||this.voices.mode==='off'){this.line();this.voices.stop();return}
    this.script.observe(s)
    const line=this.script.line(s.tick)
    if(line)this.line(line.topic,line.text)
    else this.line()
    this.voices.play(line,s.tick,flags.audio&&!flags.paused&&flags.speed===1)
  }
}

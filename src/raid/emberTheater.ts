import {conciseHud} from '../hudCanvas.ts'
import {since} from './rules.ts'
import {clamp,position,relative} from '../core.ts'
import {tag} from './formation.ts'
import {formatRadioLine} from './coop.ts'
import type {RadioIntent,Raid,RaidPlane} from './types.ts'

export type TheaterMode='radio'|'full'|'compact'
export type PatternStatus='idle'|'locked'|'broken'
export type TheaterCueId=keyof typeof SYS_LINES|keyof typeof EMBER_LINES
export type TheaterSpeaker='sys'|'ember'
export interface TheaterLineSpec{
  readonly id:string
  readonly speaker:TheaterSpeaker
  readonly text:string
  readonly priority:0|1|2|3
  readonly durationTicks:number
  readonly compact:boolean
}
export interface ActiveTheaterLine{
  id:TheaterCueId
  speaker:TheaterSpeaker
  text:string
  since:number
  until:number
  priority:0|1|2|3
}
export interface VitalTelemetry{
  active:boolean
  limiterOff:boolean
  superG:boolean
  gLoad:number
  bpm:number
  vitalWarn:0|1|2|3
  flatline:boolean
  pattern:PatternStatus
  patternAge:number
}
export type TheaterSound={mode:TheaterMode,cue?:TheaterAudioCue,bpm:number}
export interface TheaterAudioCue{
  id:TheaterCueId
  speaker:TheaterSpeaker
  limiter?:boolean
  beatdrop?:boolean
}
export interface EmberTheaterSnapshot{
  active:boolean
  mode:TheaterMode
  line:ActiveTheaterLine|null
  vitals:VitalTelemetry
  phasePulse:number
  phaseIndex:number
  reachedStage3:boolean
}

export const SYS_LINES={
  sys_radar:{id:'sys_radar',speaker:'sys',text:'测距雷达离线。',priority:1,durationTicks:84,compact:true},
  sys_vector:{id:'sys_vector',speaker:'sys',text:'矢量喷口失效。',priority:1,durationTicks:84,compact:true},
  sys_control:{id:'sys_control',speaker:'sys',text:'尾舵液压失压。',priority:1,durationTicks:84,compact:true},
  sys_limiter:{id:'sys_limiter',speaker:'sys',text:'过载限制已解除。',priority:0,durationTicks:120,compact:true},
  sys_overg:{id:'sys_overg',speaker:'sys',text:'瞬时过载超限。',priority:1,durationTicks:120,compact:true},
  sys_bp:{id:'sys_bp',speaker:'sys',text:'机况恶化，建议脱离。',priority:1,durationTicks:168,compact:false},
  sys_crit:{id:'sys_crit',speaker:'sys',text:'机体严重受损，建议弹射。',priority:0,durationTicks:198,compact:true}
} as const satisfies Record<string,TheaterLineSpec>

export const EMBER_LINES={
  open_squad:{id:'open_squad',speaker:'ember',text:'拿我的数据训出来的程序？来，让我看看你们算得快，还是我的手快。',priority:2,durationTicks:186,compact:false},
  open_solo:{id:'open_solo',speaker:'ember',text:'单机敢闯王牌空域？行，省得我分心。',priority:2,durationTicks:126,compact:false},
  read_turn:{id:'read_turn',speaker:'ember',text:'又是同一套规避动作——这套飞法是我当年留的，太好猜了。',priority:2,durationTicks:156,compact:true},
  read_flare:{id:'read_flare',speaker:'ember',text:'提前甩诱饵？节拍慢了半拍。',priority:3,durationTicks:108,compact:false},
  punish_stack:{id:'punish_stack',speaker:'ember',text:'两架排成一串追尾？送双杀呢！',priority:1,durationTicks:114,compact:true},
  punish_overshoot:{id:'punish_overshoot',speaker:'ember',text:'追过头了！看看现在谁在谁后面。',priority:2,durationTicks:120,compact:true},
  punish_ff:{id:'punish_ff',speaker:'ember',text:'哈哈哈！连自己队友都打？就凭这，也想接管天空？',priority:1,durationTicks:168,compact:true},
  phase2_enter:{id:'phase2_enter',speaker:'ember',text:'热身结束。别光按公式飞了——接招吧！',priority:1,durationTicks:126,compact:false},
  read_broken:{id:'read_broken',speaker:'ember',text:'……这一下不在标准模型里。你们居然真改了飞法？',priority:1,durationTicks:162,compact:true},
  praise_cross:{id:'praise_cross',speaker:'ember',text:'一左一右锁死我的退路……呵，总算像支编队了。',priority:2,durationTicks:156,compact:true},
  praise_interrupt:{id:'praise_interrupt',speaker:'ember',text:'为了救队友硬冲进火线打断我？这可不是冷冰冰的算法能算出来的！',priority:1,durationTicks:192,compact:true},
  mod_radar:{id:'mod_radar',speaker:'ember',text:'打瞎雷达了？无所谓，我靠眼睛照样咬死你们！',priority:1,durationTicks:144,compact:true},
  mod_vector:{id:'mod_vector',speaker:'ember',text:'好狠的准头，连喷口都拆了……那就拼硬狗斗！',priority:1,durationTicks:150,compact:true},
  mod_control:{id:'mod_control',speaker:'ember',text:'舵面卡滞？还没到能让我松杆的程度！',priority:2,durationTicks:126,compact:false},
  kill_one:{id:'kill_one',speaker:'ember',text:'少了一个帮手。现在只剩你——还敢不敢继续飞？',priority:1,durationTicks:156,compact:true},
  phase3_enter:{id:'phase3_enter',speaker:'ember',text:'不错，你们配得上我关掉限制器。来吧——拿这副肉身，跟你们拼到最后！',priority:0,durationTicks:198,compact:true},
  p3_super_g:{id:'p3_super_g',speaker:'ember',text:'算得出这一拐吗？！跟紧了！',priority:1,durationTicks:108,compact:true},
  p3_lance:{id:'p3_lance',speaker:'ember',text:'别躲！正面接我这一炮！',priority:2,durationTicks:96,compact:false},
  p3_dodge:{id:'p3_dodge',speaker:'ember',text:'漂亮！这一躲，连我也没料到！',priority:2,durationTicks:120,compact:true},
  p3_bp_low:{id:'p3_bp_low',speaker:'ember',text:'闭嘴……还没到掉下去的时候。',priority:1,durationTicks:120,compact:false},
  p3_final_burn:{id:'p3_final_burn',speaker:'ember',text:'仪表断了，手也在抖……但听见这心跳了吗？这是代码永远算不出的东西——来，最后一回合！',priority:0,durationTicks:252,compact:true},
  end_win_full:{id:'end_win_full',speaker:'ember',text:'……哈。终于飞出了我算不出的航线。这片天空，以后归你们了。',priority:0,durationTicks:204,compact:true},
  end_win_loss:{id:'end_win_loss',speaker:'ember',text:'拖着残缺的编队也要冲过来……看来，你们早就不是冰冷的代码了。',priority:0,durationTicks:198,compact:true},
  end_lose_early:{id:'end_lose_early',speaker:'ember',text:'连我的安全限制都逼不出来？回去重写代码吧！',priority:0,durationTicks:144,compact:true},
  end_lose_p3:{id:'end_lose_p3',speaker:'ember',text:'差一点……就差一点点。修好程序再来，我在这等你们。',priority:0,durationTicks:186,compact:true},
  end_timeout:{id:'end_timeout',speaker:'ember',text:'时间到了。连我都留不住，你们还不够格！',priority:0,durationTicks:132,compact:true},
  end_draw:{id:'end_draw',speaker:'ember',text:'哈……拉着我一起坠毁？真是一群疯子！',priority:0,durationTicks:132,compact:true}
} as const satisfies Record<string,TheaterLineSpec>

export const ALL_THEATER_LINES={...SYS_LINES,...EMBER_LINES} as const

const font='"Microsoft YaHei UI",system-ui,sans-serif'

export function isEmberTheaterActive(s:Raid):boolean{
  return since(s.config.rules,12)&&!s.network&&!!s.p[0]?.relic
}

function bossMaxHp(s:Raid):number{
  const team=s.config.team.length
  if(team===3)return s.config.boss==='elite'?288:252
  return (s.config.boss==='elite'?[172,238,264]:[154,209,222])[clamp(team-1,0,2)]
}

export function computeVitals(
  s:Raid,
  outroSec=0,
  pattern:PatternStatus='idle',
  patternAge=999
):VitalTelemetry{
  if(!isEmberTheaterActive(s)){
    return {active:false,limiterOff:false,superG:false,gLoad:0,bpm:0,vitalWarn:0,flatline:false,pattern:'idle',patternAge:999}
  }
  const boss=s.p[0]
  const stageIdx=s.phase?.index??((boss.stage??1)-1)
  const limiterOff=stageIdx>=2||(boss.stage??1)>=3
  // The pulse is a dramatic effect. G comes directly from flight.
  const gLoad=Math.abs(boss.normalG)
  const superG=limiterOff&&boss.life>0&&gLoad>=12
  const hpRatio=clamp(boss.life/Math.max(1,bossMaxHp(s)),0,1)
  const dead=boss.life<=0||s.winner==='team'||s.winner==='draw'
  const flatline=dead&&outroSec>=.8
  let bpm=0
  if(limiterOff){
    if(flatline)bpm=0
    else{
      const base=148+(1-hpRatio)*38+(superG?18:0)+clamp((gLoad-7)*2.1,0,14)
      bpm=Math.round(clamp(dead?base*Math.max(0,1-outroSec/.8):base,0,208))
    }
  }
  const vitalWarn:0|1|2|3=!limiterOff?0:hpRatio<.18?3:hpRatio<.40?2:1
  return {active:true,limiterOff,superG,gLoad,bpm,vitalWarn,flatline,pattern,patternAge}
}

export class EmberTheater{
  mode:TheaterMode='radio'
  private spoken=new Set<TheaterCueId>()
  private activeLine:ActiveTheaterLine|null=null
  private pendingPair:{id:TheaterCueId,text?:string,atTick:number}|null=null
  private lastCommonTick=-600
  private lastTick=-1
  private seenPhase=-1
  private reachedStage3=false
  private pattern:PatternStatus='idle'
  private patternTick=-999
  private prevCrossTicks=0
  private lastReadDir=0
  private lastCrossHitTick=-999
  private crossHits=0
  private lowBpDone=false
  private critDone=false
  private superGDone=false
  private lanceWarned=false
  private missCheck=new Map<number,{minDist:number,target:number}>()
  private pendingAudio:TheaterAudioCue[]=[]

  reset(){
    this.spoken.clear()
    this.activeLine=null
    this.pendingPair=null
    this.lastCommonTick=-600
    this.lastTick=-1
    this.seenPhase=-1
    this.reachedStage3=false
    this.pattern='idle'
    this.patternTick=-999
    this.prevCrossTicks=0
    this.lastReadDir=0
    this.lastCrossHitTick=-999
    this.crossHits=0
    this.lowBpDone=false
    this.critDone=false
    this.superGDone=false
    this.lanceWarned=false
    this.missCheck.clear()
    this.pendingAudio.length=0
  }

  private queueAudio(cue:TheaterAudioCue){
    this.pendingAudio.push(cue)
    if(this.pendingAudio.length>8)this.pendingAudio.shift()
  }

  consumeCue():TheaterAudioCue|undefined{
    return this.pendingAudio.shift()
  }

  private showLine(id:TheaterCueId,tick:number,overrideText?:string):boolean{
    if(this.spoken.has(id))return false
    const spec=ALL_THEATER_LINES[id]
    if(this.mode==='compact'&&!spec.compact)return false
    const cur=this.activeLine
    if(cur&&tick<cur.until){
      if(spec.priority>cur.priority)return false
      if(spec.priority===cur.priority&&spec.priority>=2)return false
    }
    if(spec.priority>=2&&tick-this.lastCommonTick<270)return false
    this.spoken.add(id)
    this.activeLine={
      id,
      speaker:spec.speaker,
      text:overrideText??spec.text,
      since:tick,
      until:tick+spec.durationTicks,
      priority:spec.priority
    }
    if(spec.priority>=2)this.lastCommonTick=tick
    this.queueAudio({
      id,
      speaker:spec.speaker,
      ...(id==='sys_limiter'?{limiter:true,beatdrop:true}:{}),
      ...(id==='phase2_enter'?{beatdrop:true}:{})
    })
    return true
  }

  private triggerPair(sysId:keyof typeof SYS_LINES,emberId:keyof typeof EMBER_LINES,tick:number){
    if(this.spoken.has(sysId)&&this.spoken.has(emberId))return false
    const sysSpec=SYS_LINES[sysId]
    const emberSpec=EMBER_LINES[emberId]
    if(this.mode==='compact'&&!sysSpec.compact&&!emberSpec.compact)return false
    if(this.mode==='compact'&&!sysSpec.compact){
      return this.showLine(emberId,tick)
    }
    const ok=this.showLine(sysId,tick)
    if(ok&&(!this.mode||this.mode==='full'||emberSpec.compact)){
      this.pendingPair={id:emberId,atTick:tick+sysSpec.durationTicks+21}
    }
    return ok
  }

  step(s:Raid){
    if(!isEmberTheaterActive(s))return
    const t=s.tick
    if(t<this.lastTick)this.reset()
    const firstStep=this.lastTick<0
    this.lastTick=t
    const stageIdx=s.phase?.index??0
    if(stageIdx>=2)this.reachedStage3=true

    // Jump/seek mid-match sync: skip opening chatter cleanly if entering late
    if(firstStep&&t>90){
      this.seenPhase=stageIdx
      if(stageIdx>=1)this.spoken.add('phase2_enter')
      if(stageIdx>=2){this.spoken.add('sys_limiter');this.spoken.add('phase3_enter')}
      this.spoken.add('open_squad');this.spoken.add('open_solo')
    }

    if(this.activeLine&&t>=this.activeLine.until)this.activeLine=null

    if(this.pendingPair&&t>=this.pendingPair.atTick&&!s.winner){
      const next=this.pendingPair
      this.pendingPair=null
      this.showLine(next.id,t,next.text)
    }

    if(this.pattern==='broken'&&t-this.patternTick>=180){
      this.pattern='idle'
    }

    // Winner outcomes (P0 immediate override)
    if(s.winner){
      this.pendingPair=null
      const alliesAlive=s.p.slice(1).filter(p=>p.life>0).length
      const teamTotal=s.config.team.length
      if(s.winner==='team'){
        this.showLine(alliesAlive>=teamTotal?'end_win_full':'end_win_loss',t)
      }else if(s.winner==='draw'){
        this.showLine('end_draw',t)
      }else if(t>=s.config.limit){
        this.showLine('end_timeout',t)
      }else{
        this.showLine(this.reachedStage3?'end_lose_p3':'end_lose_early',t)
      }
      return
    }

    // Track stage transitions
    if(this.seenPhase<0)this.seenPhase=stageIdx
    else if(stageIdx>this.seenPhase){
      this.seenPhase=stageIdx
      if(stageIdx===1){
        this.showLine('phase2_enter',t)
      }else if(stageIdx===2){
        this.reachedStage3=true
        this.triggerPair('sys_limiter','phase3_enter',t)
        return
      }
    }

    // Opening 0.5s
    if(t>=30&&t<=60&&!this.spoken.has('open_squad')&&!this.spoken.has('open_solo')){
      this.showLine(s.config.team.length>=2?'open_squad':'open_solo',t)
    }

    const boss=s.p[0]
    const hpRatio=boss.life/Math.max(1,bossMaxHp(s))
    const vitals=computeVitals(s,0,this.pattern,t-this.patternTick)

    // Stage 3 vital warnings (P0 / P1)
    if(vitals.limiterOff){
      if(!this.critDone&&hpRatio<.18){
        this.critDone=true
        this.lowBpDone=true
        this.triggerPair('sys_crit','p3_final_burn',t)
        return
      }
      if(!this.lowBpDone&&hpRatio<.40){
        this.lowBpDone=true
        this.triggerPair('sys_bp','p3_bp_low',t)
        return
      }
      if(!this.superGDone&&vitals.superG&&vitals.gLoad>=12){
        this.superGDone=true
        this.triggerPair('sys_overg','p3_super_g',t)
        return
      }
    }

    // Module destruction dual-lines
    for(const e of s.events){
      if(e.type==='module'&&e.target===0){
        if(e.weapon==='radar'){this.triggerPair('sys_radar','mod_radar',t);return}
        if(e.weapon==='vector'){this.triggerPair('sys_vector','mod_vector',t);return}
        if(e.weapon==='control'){this.triggerPair('sys_control','mod_control',t);return}
      }
    }

    // Interrupt rescue
    if(s.events.some(e=>e.type==='burst'&&e.weapon==='interrupt')){
      if(this.showLine('praise_interrupt',t))return
    }

    // Ally killed down to lone survivor
    const aliveAllies:{id:number,p:RaidPlane}[]=[]
    for(let idx=1;idx<s.p.length;idx++)if(s.p[idx].life>0)aliveAllies.push({id:idx,p:s.p[idx]})
    if(s.events.some(e=>e.type==='kill'&&e.actor===0)&&aliveAllies.length===1){
      if(this.showLine('kill_one',t))return
    }

    // Friendly fire comedic cue
    if(s.events.some(e=>e.type==='hit'&&e.actor>0&&e.target>0)){
      if(this.showLine('punish_ff',t))return
    }

    // Pattern recognition from observed flight tracks (0-cheat)
    const contacts=s.phase?.pursuit?.contacts
    let hasLocked=false
    if(contacts){
      for(let i=1;i<s.p.length;i++){
        const c=contacts[i]
        if(!c||!s.p[i].life)continue
        if(c.repeats>=2&&t-c.breakAt<180){
          hasLocked=true
          if(this.pattern!=='broken'){
            this.pattern='locked'
            this.patternTick=t
          }
          if(!this.spoken.has('read_turn')&&c.direction!==0){
            this.lastReadDir=c.direction
            const dirText=c.direction<0
              ?'又要向左压坡拉起？——这套飞法是我当年留的，太好猜了。'
              :'又要向右横滚脱离？——这套飞法是我当年留的，太好猜了。'
            this.showLine('read_turn',t,dirText)
          }
        }else if(this.pattern==='locked'&&c.direction!==0&&this.lastReadDir!==0&&c.direction===-this.lastReadDir&&t-c.breakAt<30){
          this.pattern='broken'
          this.patternTick=t
          this.showLine('read_broken',t)
        }
      }
    }
    if(this.pattern==='locked'&&!hasLocked&&t-this.patternTick>220)this.pattern='idle'

    // Crossfire sustained break & praise (pure Raid geometry, zero dependency on World)
    let crossActive=false
    if(aliveAllies.length>=2){
      outer:for(let i=0;i<aliveAllies.length;i++)for(let j=i+1;j<aliveAllies.length;j++){
        const uI=position(aliveAllies[i].p).sub(boss).normalize(),uJ=position(aliveAllies[j].p).sub(boss).normalize()
        const dot=uI.dot(uJ)
        if(dot<=.50&&dot>=-.9063){crossActive=true;break outer}
      }
    }
    if(crossActive)this.prevCrossTicks++
    else this.prevCrossTicks=0
    if(s.events.some(e=>e.type==='flank'&&e.target===0)){
      if(t-this.lastCrossHitTick<360)this.crossHits++
      else this.crossHits=1
      this.lastCrossHitTick=t
      if(this.pattern==='locked'){
        this.pattern='broken';this.patternTick=t
        this.showLine('read_broken',t)
      }else if(this.crossHits>=2){
        this.showLine('praise_cross',t)
      }
    }
    if(this.pattern==='locked'&&this.prevCrossTicks>=25){
      this.pattern='broken';this.patternTick=t
      this.showLine('read_broken',t)
    }

    // Stack chase & overshoot reverse punishment
    const reversing=boss.tactics?.mode===13||boss.run?.leg==='reverse'||
      s.events.some(e=>e.type==='maneuver'&&e.actor===0&&(e.detail==='眼镜蛇反咬'||e.detail==='回正截击'))
    if(reversing&&s.events.some(e=>e.type==='hit'&&e.actor===0&&e.target>0)){
      if(aliveAllies.length>=2){
        const u1=position(aliveAllies[0].p).sub(boss).normalize()
        const u2=position(aliveAllies[1].p).sub(boss).normalize()
        if(u1.dot(u2)>=.9063){this.showLine('punish_stack',t);return}
      }
      this.showLine('punish_overshoot',t)
    }else if(aliveAllies.length===1){
      const wing=aliveAllies[0]
      const r=relative(boss,wing.p)
      if(Math.abs(r.right)<.75&&r.range<480&&s.events.some(e=>e.type==='hit'&&e.actor===0&&e.target===wing.id)){
        this.showLine('punish_overshoot',t)
      }
    }

    // Stage 3 lance challenge & limit dodge recognition
    const r=boss.arsenal
    if(vitals.limiterOff&&r?.kind==='lance'&&!r.fired){
      if(!this.lanceWarned&&r.charge-r.age<=54){
        this.lanceWarned=true
        this.showLine('p3_lance',t)
      }
    }else this.lanceWarned=false

    for(const q of s.projectiles)if(q.special==='lance'&&q.owner===0){
      const tgt=s.p[q.target]
      if(!tgt?.life)continue
      const dist=Math.hypot(q.x-tgt.x,q.y-tgt.y,q.z-tgt.z)
      const rec=this.missCheck.get(q.id)
      if(!rec)this.missCheck.set(q.id,{minDist:dist,target:q.target})
      else{
        if(dist<rec.minDist)rec.minDist=dist
        else if(dist>rec.minDist+35&&rec.minDist<92&&tgt.life>0){
          this.missCheck.delete(q.id)
          if(this.pattern==='locked'){
            this.pattern='broken';this.patternTick=t
            this.showLine('read_broken',t)
          }else if(vitals.limiterOff){
            this.showLine('p3_dodge',t)
          }
        }
      }
    }
    for(const [id] of this.missCheck){
      if(!s.projectiles.some(q=>q.id===id))this.missCheck.delete(id)
    }

    // Urgent warning checks suppress low-priority early-flare banter
    const underThreat=!!r||!!boss.frostWindup||!!boss.shoulder?.locking||
      s.projectiles.some(q=>q.kind==='chaser'&&!q.passed&&q.closest<900)
    if(!underThreat&&s.events.some(e=>e.type==='flare'&&e.actor>0)){
      const actor=s.events.find(e=>e.type==='flare'&&e.actor>0)!.actor
      const hasCloseThreat=s.projectiles.some(q=>q.kind==='chaser'&&q.target===actor&&!q.passed&&q.closest<1050)
      if(!hasCloseThreat)this.showLine('read_flare',t)
    }
  }

  state(s:Raid,outroSec=0):EmberTheaterSnapshot{
    const active=isEmberTheaterActive(s)
    const phaseIndex=s.phase?.index??0
    const phasePulse=s.phase?Math.max(0,96-(s.tick-s.phase.since)):0
    return {
      active,
      mode:this.mode,
      line:active&&this.activeLine&&s.tick<this.activeLine.until?this.activeLine:null,
      vitals:computeVitals(s,outroSec,this.pattern,Math.max(0,s.tick-this.patternTick)),
      phasePulse:active?phasePulse:0,
      phaseIndex,
      reachedStage3:this.reachedStage3
    }
  }
}

function ecgSample(u:number,bpm:number):number{
  const phase=(u*(bpm/60))%1
  if(phase<.08)return Math.sin(phase/.08*Math.PI)*.2
  if(phase>=.16&&phase<.20)return -(phase-.16)/.04*.24
  if(phase>=.20&&phase<.25)return -0.24+(phase-.20)/.05*1.24
  if(phase>=.25&&phase<.30)return 1.0-(phase-.25)/.05*1.42
  if(phase>=.30&&phase<.34)return -0.42+(phase-.30)/.04*.42
  if(phase>=.46&&phase<.60)return Math.sin((phase-.46)/.14*Math.PI)*.28
  return 0
}

export function drawBossVitals(
  c:CanvasRenderingContext2D,
  s:Raid,
  bx:number,
  by:number,
  bw:number,
  barY:number,
  compact:boolean,
  snap:EmberTheaterSnapshot,
  outroSec=0
){
  if(!snap.active)return
  const v=snap.vitals
  const w=innerWidth,h=innerHeight
  // On short displays the centre below the nameplate is the weapon
  // warning lane. Keep a transient status beside the bar when it fits.
  if(conciseHud&&compact&&h<800){
    const room=Math.floor(w-bx-bw-20)
    if(room<78||!v.limiterOff&&v.pattern==='idle')return
    const status=v.limiterOff?(v.flatline?'余烬失联':'心率 '+v.bpm):
      v.pattern==='locked'?'预判同向':'预判中断'
    c.save()
    c.font='650 12px '+font;c.textAlign='right';c.textBaseline='middle'
    c.fillStyle=v.limiterOff||v.pattern==='locked'?'#ff9476':'#85ffe5'
    c.fillText(status,w-12,by+14,room)
    c.restore();return
  }
  c.save()
  if(!compact){
    const pw=206,ph=v.limiterOff?44:28
    const rx=w-pw-12
    const py=53
    if(rx>=bx+bw+18){
      c.fillStyle=v.limiterOff?'#1a070dd9':'#0a1524cf'
      c.fillRect(rx,py,pw,ph)
      c.fillStyle=v.limiterOff?'#ff4430':v.pattern==='locked'?'#ff6b52':v.pattern==='broken'?'#6cf5dc':'#dcb87a'
      c.fillRect(rx,py,3,ph)
      c.strokeStyle=v.limiterOff?'#ff49335c':'#78a7c738'
      c.lineWidth=1;c.strokeRect(rx+.5,py+.5,pw-1,ph-1)
      if(!v.limiterOff){
        const col=v.pattern==='locked'?'#ff7e66':v.pattern==='broken'?'#7df9e2':'#ffda97'
        const lbl=v.pattern==='locked'?'余烬 · 预判同向':v.pattern==='broken'?'余烬 · 预判中断':'余烬 · 限载开启'
        c.font='650 12px '+font;c.textAlign='left';c.textBaseline='middle';c.fillStyle=col
        c.fillText(lbl,rx+11,py+14,pw-84)
        c.textAlign='right';c.fillText(v.gLoad.toFixed(1)+' G',rx+pw-10,py+14)
      }else{
        const sec=s.tick/60+outroSec
        c.font='700 10px '+font;c.textAlign='left';c.textBaseline='middle'
        const blink=v.bpm>=195&&Math.sin(s.tick*.45)>0
        c.fillStyle=v.flatline?'#9f6a72':blink?'#fff0ea':'#ff5c48'
        c.fillText(v.flatline?'余烬 · 失联':'余烬 · 解限',rx+9,py+11)
        c.textAlign='right';c.fillStyle=v.flatline?'#8e757b':'#ffd0b8'
        c.font='700 11px "Consolas",'+font
        c.fillText((v.flatline?'---':v.gLoad.toFixed(1)+'G')+' · 心率 '+(v.flatline?'---':String(v.bpm).padStart(3,'0')),rx+pw-7,py+11)
        const gx=rx+8,gy=py+31,gw=pw-16,amp=v.flatline?0:v.superG?10.5:7.5
        c.strokeStyle=v.flatline?'#ff4a4460':'#ff3f2e'
        c.lineWidth=1.45;c.beginPath()
        for(let px=0;px<=gw;px+=2){
          const u=sec-(gw-px)*.012
          const y=gy-ecgSample(u,Math.max(90,v.bpm))*amp
          if(px===0)c.moveTo(gx+px,y);else c.lineTo(gx+px,y)
        }
        c.stroke()
        if(!v.flatline){
          const headY=gy-ecgSample(sec,Math.max(90,v.bpm))*amp
          c.fillStyle='#fff3ec';c.beginPath();c.arc(gx+gw,headY,2.1,0,Math.PI*2);c.fill()
        }
      }
      c.restore();return
    }
  }
  // Compact/narrow fallback strip cleanly tucked right below boss bar without colliding with crew labels
  const narrow=w<620
  const cy=narrow&&h>460?110:barY+14
  const cw=Math.min(236,w-28),cx=w/2-cw/2
  c.fillStyle=v.limiterOff?'#1b070dd9':'#091423cc'
  c.fillRect(cx,cy,cw,20)
  c.fillStyle=v.limiterOff?'#ff4532':v.pattern==='locked'?'#ff6b52':v.pattern==='broken'?'#6cf5dc':'#dcb87a'
  c.fillRect(cx,cy,3,20)
  if(!v.limiterOff){
    const col=v.pattern==='locked'?'#ff7e66':v.pattern==='broken'?'#7df9e2':'#ffda97'
    const lbl=v.pattern==='locked'?'余烬 · 预判同向':v.pattern==='broken'?'余烬 · 预判中断':'余烬 · 限载开启'
    c.font='650 11px '+font;c.textAlign='center';c.textBaseline='middle';c.fillStyle=col
    c.fillText(lbl,w/2,cy+10,cw-16)
  }else{
    const sec=s.tick/60+outroSec
    c.font='700 10px '+font;c.textAlign='left';c.textBaseline='middle';c.fillStyle=v.flatline?'#9f6a72':'#ff6650'
    c.fillText(v.flatline?'余烬 · 失联':'余烬 · 解限',cx+8,cy+10)
    const gx=cx+82,gw=cw-158,gy=cy+11,amp=v.flatline?0:6.5
    c.strokeStyle=v.flatline?'#ff4a4460':'#ff3f2e';c.lineWidth=1.2;c.beginPath()
    for(let px=0;px<=gw;px+=2){
      const y=gy-ecgSample(sec-(gw-px)*.012,Math.max(90,v.bpm))*amp
      if(px===0)c.moveTo(gx+px,y);else c.lineTo(gx+px,y)
    }
    c.stroke()
    c.textAlign='right';c.fillStyle='#ffd2be';c.font='700 10px "Consolas",'+font
    c.fillText('心率 '+(v.flatline?'---':v.bpm),cx+cw-6,cy+10)
  }
  c.restore()
}

function intentBadge(intent:RadioIntent):{badge:string,color:string}{
  if(intent==='evade'||intent==='cover')return {badge:intent==='evade'?'[求援] ':'[掩护] ',color:'#ff7b61'}
  if(intent==='vent'||intent==='flank')return {badge:intent==='vent'?'[散热] ':'[侧翼] ',color:'#78f5d6'}
  if(intent==='module'||intent==='bait')return {badge:intent==='module'?'[拆件] ':'[牵制] ',color:'#ffda86'}
  return {badge:'[协同] ',color:'#7be3ff'}
}

function stripBox(
  c:CanvasRenderingContext2D,
  tick:number,
  y:number,
  who:string,
  message:string,
  accent:string,
  bgStart:string,
  alpha:number,
  jitter=false
){
  const w=innerWidth,small=w<780
  const px=Math.min(small?13:16,Math.floor((w-64)/(message.length+who.length+5)))
  c.save()
  c.globalAlpha=alpha
  c.font='500 '+px+'px '+font
  const len=c.measureText(message).width
  c.font='700 '+(px-1)+'px '+font
  const whoLen=c.measureText(who).width
  const full=len+whoLen+52,x=(w-full)/2+(jitter?(Math.sin(tick*2.7)*.8):0)
  const g=c.createLinearGradient(x,0,x+full,0)
  g.addColorStop(0,bgStart);g.addColorStop(.86,'#09101ac4');g.addColorStop(1,'#09101a28')
  c.fillStyle=g;c.fillRect(x,y-px-3,full,px*2+6)
  c.fillStyle=accent;c.fillRect(x,y-px-3,3.5,px*2+6)
  c.textAlign='left';c.textBaseline='middle'
  c.fillStyle=accent;c.fillText(who,x+11,y)
  for(let j=0;j<4;j++){
    const amp=jitter?5.2:3.8
    const n=(1+Math.sin(tick/5+j*1.9)*.58)*amp
    c.fillRect(x+17+whoLen+j*3.2,y-n,1.6,2*n)
  }
  c.fillStyle='#ffffff';c.font='500 '+px+'px '+font
  c.fillText(message,x+whoLen+37,y)
  c.restore()
}

export function drawTheaterStrips(
  c:CanvasRenderingContext2D,
  s:Raid,
  y:number,
  snap:EmberTheaterSnapshot,
  hold=false
){
  const line=snap.line
  const showMain=!!line
  if(line){
    const age=s.tick-line.since,left=line.until-s.tick
    const alpha=hold?1:clamp(Math.min((age+2)/8,(left+2)/16),0,1)
    if(line.speaker==='sys'){
      stripBox(c,s.tick,y,'余烬座舱',line.text,'#ff4a3d','#1d0c12eb',alpha,true)
    }else{
      const p3=snap.vitals.limiterOff
      stripBox(c,s.tick,y,'余烬',line.text,p3?'#ff6544':'#ff996e',p3?'#21090de6':'#140d15df',alpha,p3)
    }
  }
  if(!hold&&s.comms){
    let bestSeat=-1,bestTick=-1
    for(let i=1;i<s.comms.length;i++){
      if(s.network&&!s.sides![i])continue
      const entry=s.comms[i]
      if(entry&&s.p[i]?.life>0&&s.tick-entry.tick<150&&entry.tick>bestTick){
        bestTick=entry.tick;bestSeat=i
      }
    }
    if(bestSeat>0){
      const entry=s.comms[bestSeat]!
      const commAge=s.tick-entry.tick
      const seatTag=s.network?tag(s,bestSeat):bestSeat===1?'长机':bestSeat===2?'僚机':'三号机'
      const custom=s.config.roster?.[bestSeat-1]?.name
      const label=custom&&custom!=='玩家'?seatTag+'·'+custom:seatTag
      const {badge,color}=intentBadge(entry.intent)
      const small=innerWidth<780
      const yAlly=showMain?y-(small?36:44):y
      stripBox(c,s.tick,yAlly,label,badge+formatRadioLine(entry),color,'#071420db',clamp(Math.min((commAge+2)/8,(150-commAge)/24),0,1),false)
    }
  }
}

export function drawPhaseFlash(c:CanvasRenderingContext2D,s:Raid,snap:EmberTheaterSnapshot){
  if(!snap.active||snap.phaseIndex<1||snap.phasePulse<=0||s.winner)return
  const age=96-snap.phasePulse
  const alpha=clamp(Math.min(age/10,snap.phasePulse/24),0,1)
  const w=innerWidth,h=innerHeight
  const bar=Math.round(Math.min(28,h*.042)*alpha)
  c.save()
  c.fillStyle='#04050ad4'
  c.fillRect(0,0,w,bar)
  c.fillRect(0,h-bar,w,bar)
  c.globalAlpha=alpha
  const third=snap.phaseIndex>=2
  const y=conciseHud?Math.max(108,Math.min(h*.275,155)):h<540?h*.275:Math.max(114,h*.142)
  const title=third?'Ⅲ　余 烬 燃 尽':'Ⅱ　近 距 缠 斗'
  const sub=conciseHud?(third?'过载限制解除':'主翼展开'):
    third?'过载解限　／　留意贯星瞄线':'翼面展开　／　提防机头回转'
  const col=third?'#ff5940':'#91dcff'
  c.textAlign='center';c.textBaseline='middle'
  c.fillStyle='#05070db8';c.fillRect(w/2-176,y-19,352,40)
  c.fillStyle=col;c.fillRect(w/2-176,y-19,3,40);c.fillRect(w/2+173,y-19,3,40)
  c.font='700 15px '+font;c.fillStyle=col;c.fillText(title,w/2,y-4)
  c.font='500 11px '+font;c.fillStyle='#e5eef8';c.fillText(sub,w/2,y+12)
  c.restore()
}

export function drawEndStamp(c:CanvasRenderingContext2D,s:Raid,outroSec:number,snap:EmberTheaterSnapshot){
  if(!snap.active||!s.winner||outroSec<1.05)return
  const w=innerWidth,h=innerHeight
  const alpha=clamp((outroSec-1.05)/.42,0,1)
  const win=s.winner==='team',draw=s.winner==='draw'
  const title=win?'EMBER EXTINGUISHED  //  余 烬 燃 尽':draw?'MUTUAL DESTRUCTION  //  同 归 于 尽':'MISSION FAILED  //  挑 战 失 败'
  const sub=win?'初代基准模板已被超越':draw?'双方编队与王牌同时失联':snap.reachedStage3?'极限过载突破 · 仅差最后一步':'未逼出目标过载限制解禁'
  const accent=win?'#ffdf96':draw?'#ffb07a':'#ff523d'
  const y=h*.71
  c.save()
  c.globalAlpha=alpha
  c.fillStyle='#050810de'
  const boxW=Math.min(440,w-32)
  c.fillRect(w/2-boxW/2,y-29,boxW,58)
  c.fillStyle=accent
  c.fillRect(w/2-boxW/2,y-29,boxW,2)
  c.fillRect(w/2-boxW/2,y+27,boxW,2)
  c.textAlign='center';c.textBaseline='middle'
  c.font='700 '+(w<600?15:19)+'px '+font;c.fillStyle=accent
  c.fillText(title,w/2,y-8,boxW-24)
  c.font='500 12px '+font;c.fillStyle='#dbe7f5'
  c.fillText(sub,w/2,y+13,boxW-24)
  c.restore()
}

export function drawAceIntroCard(c:CanvasRenderingContext2D,t:number,s:Raid){
  const w=innerWidth,h=innerHeight,small=w<760
  const b=Math.round(h*.078),x=w*.064
  const cardW=Math.min(350,w*.84),cardX=small?(w-cardW)/2:w-cardW-w*.062,cardY=h*.28
  c.save()
  const wash=c.createLinearGradient(0,h*.52,0,h)
  wash.addColorStop(0,'#02060e00');wash.addColorStop(1,'#04060ce8')
  c.fillStyle=wash;c.fillRect(0,0,w,h)
  c.fillStyle='#03050a';c.fillRect(0,0,w,b);c.fillRect(0,h-b,w,b)
  c.fillStyle='#d4cabc';c.textBaseline='middle';c.font=(small?11:13)+'px '+font
  c.textAlign='left';c.fillText('云岬空防区  //  拦 截 时 限  240 秒',x,b/2)
  c.textAlign='right';c.fillText(conciseHud?'跳过':small?'点按跳过':'空格 或 点击跳过',w-x,h-b/2)

  // Compact tactical ace nameplate on right side
  const cardAlpha=clamp(Math.min((t-.25)/.35,(3.35-t)/.25),0,1)
  if(cardAlpha>.01){
    c.save()
    c.globalAlpha=cardAlpha
    c.fillStyle='#080a12dc'
    c.fillRect(cardX,cardY,cardW,114)
    c.fillStyle='#ff4936'
    c.fillRect(cardX,cardY,4,114)
    c.strokeStyle='#ff5f4866';c.lineWidth=1;c.strokeRect(cardX+.5,cardY+.5,cardW-1,113)
    c.textAlign='left'
    c.font='700 12px "Consolas",'+font;c.fillStyle='#ff7c63'
    c.fillText('ACE // XF-01 EMBER',cardX+16,cardY+22)
    c.font='700 22px '+font;c.fillStyle='#ffffff'
    c.fillText('余 烬',cardX+16,cardY+50)
    c.font='500 13px '+font;c.fillStyle='#ffd8b2'
    c.fillText('人类最终王牌 · 初代飞控基准模板',cardX+16,cardY+76,cardW-28)
    c.font='700 11px "Consolas",'+font;c.fillStyle='#ffae6b'
    c.fillText((conciseHud?'过载限制开启　 /　':'G-LIMITER: ONLINE   /   难度: ')+(s.config.boss==='elite'?'极限':'王牌'),cardX+16,cardY+98,cardW-28)
    c.restore()
  }

  c.globalAlpha=clamp(Math.max(1-4.5*t,(t-3.22)*3.6),0,1)
  c.fillStyle='#03050a';c.fillRect(0,0,w,h)
  c.restore()
}

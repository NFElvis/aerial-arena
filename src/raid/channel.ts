import type {Raid} from './types.ts'
import {kitCapacity} from '../catalog.ts'

// Broadcast times and choice are part of the recording. A playback seek never
// asks the AI to invent another line or to speak over a warning.
export const calls={
  vetOpen:['余烬','你们的第一堂课，是跟我飞的。'],
  vetFirst:['余烬','我让你先开火。'],
  vetPack:['余烬','就来了这么几架？'],
  vetCut:['余烬','咬住了？那就跟紧。'],
  vetTail:['余烬','我在你后面。'],
  vetHit:['余烬','这一枪，打得好。'],
  vetAlone:['余烬','只剩你了。'],
  vetFinal:['余烬','最后一课。看仔细了。'],
  vetLine:['余烬','转过来。跟我对头。'],
  vetMiss:['余烬','躲得漂亮。'],
  vetAgain:['余烬','再来！'],
  vetLose:['余烬','出师了。'],
  vetWin:['余烬','回去重练。'],
  vetSnake:['余烬','太近了。'],
  vetRead:['余烬','又是这一招。'],
  ashOpen:['余烬','我是余烬。'],
  ashFirst:['余烬','我让你先开火。'],
  ashPack:['余烬','一起上。我赶时间。'],
  ashCut:['余烬','跟紧了。我要加速了。'],
  ashTail:['余烬','看看你身后。'],
  ashHit:['余烬','这枪打得好。'],
  ashAlone:['余烬','现在，就剩你了。'],
  ashFinal:['余烬','热身结束。来真的了。'],
  ashLine:['余烬','敢跟我对头飞吗？'],
  ashMiss:['余烬','躲得漂亮。'],
  ashAgain:['余烬','再躲一次。'],
  ashLose:['余烬','这次，你赢了。'],
  ashWin:['余烬','下一架。'],
  headCount:['塔台','折锋，报告机上人数。'],
  onboard:['折锋','一人。周衡。'],
  frontRow:['机务','老周，签字的坐在第一排。'],
  signAgain:['折锋','看清了。再签一遍。'],
  firstMark:['折锋','好枪。别松杆。'],
  oldTurn:['折锋','第七课，补上删掉的半圈。'],
  writeOff:['折锋','回头救僚机，算我飞错。'],
  listening:['机务','你救的那个小梁，也在听。'],
  rivets:['折锋','小梁，左翼铆得不错。'],
  pullHard:['机务','他说，让你放心拉。'],
  rudderLost:['机务','尾舵卡了。别硬扳！'],
  noVector:['机务','喷口锁死。用机翼！'],
  noRange:['折锋','雷达坏了。我眼睛没坏。'],
  lostWing:['折锋','长机。你忘了回头。'],
  succession:['折锋','僚机，接过来。'],
  overtake:['折锋','谁让你飞到我前头的？'],
  finalRoll:['折锋','最后一课。看着我。'],
  extendLeg:['折锋','不用追。我回来接你。'],
  turnLeg:['机务','老周，别再拉了！'],
  returnLeg:['折锋','这次，你先转。'],
  firingLine:['塔台','贯星充能！'],
  passTally:['折锋','还在。好。'],
  counterShot:['折锋','学会等我开炮了。'],
  savedWing:['折锋','僚机打得好。'],
  blastLine:['塔台','前方空爆！'],
  loudspeaker:['机务','老周，台上没人坐着了。'],
  takeClass:['折锋','第七课。你来教。'],
  anotherPilot:['折锋','下一位。请签字的上来。'],
  noContact:['机务','折锋，报告机上人数。'],
  rollHome:['折锋','林岚，给我留盏灯。'],
  rollCall:['塔台','苍穹杯决赛暂停。空域里有架有人机。'],
  serial:['机务','零一号，座舱密封。老周，听得见吗？'],
  firstLesson:['折锋','你第一次学会平飞，握杆的是我。'],
  soloCut:['折锋','第七课，交会。你还是往那边躲。'],
  tooSoon:['折锋','开火比我早。谁教的？'],
  sweepOne:['机务','两翼解锁。周教官，可以展翼。'],
  deleted:['折锋','接下来这段，他们从教材里删了。'],
  engineers:['机务','报废单上那两台发动机，都在你身后。'],
  tailZero:['折锋','咬住我了？再看一眼。'],
  outOfLine:['折锋','偏出航线半米，他们就判我飞错。'],
  lastCrew:['机务','全队退役那天，只有我留了把钥匙。'],
  crewGone:['折锋','我带过的十二个人，一个都没留下。'],
  eclipseEnd:['折锋','把直播接回来。我要他们看清谁在飞。'],
  finalSweep:['机务','前掠到位。左边的锁销在抖。'],
  railWarn:['塔台','炮轨通电！别走直线！'],
  fenceWarn:['塔台','前方定时空爆，离开标记区！'],
  breakLock:['机务','雷达没了！靠眼睛飞，老周！'],
  downOne:['折锋','又少了一个席位。'],
  missedRail:['折锋','这一躲，我没教过。'],
  foundFault:['折锋','你也会违背训练记录了。'],
  relicWin:['折锋','这段别删。把我的名字写上。'],
  relicFail:['折锋','让签字的人，自己上来飞。'],
  relicDraw:['机务','老周？回话。两边都没信号了。'],
  relicClock:['塔台','机库已清空。档案正在公开。'],
  duel:['折锋','我认得你的航灯。'],
  squad:['折锋','三年了。你还飞在最前面。'],
  guns:['塔台','重炮蓄能，别走直线！'],
  swarm:['塔台','六枚来袭！注意两翼！'],
  solar:['塔台','激光横扫，改变高度！'],
  merged:['折锋','这次，你来领飞。'],
  crown:['折锋','灯灭了。听听你的发动机。'],
  reversal:['折锋','你超前了。'],
  contactLost:['塔台','黑曜的雷达停了！'],
  cut:['僚机','我拖住他。你切进去！'],
  single:['折锋','很好，现在只剩我们俩了。'],
  lastPass:['折锋','记得我们第一次单飞吗？'],
  beaten:['折锋','我把长机的位置，交给你了。'],
  lesson:['折锋','下一次，别怕把机头压下去。'],
  contact:['塔台','云岬发现失联试验机，呼号折锋。'],
  ghost:['僚机','那架飞机，三年前就坠海了。'],
  answer:['折锋','你们还在用我教的队形。'],
  cross:['折锋','看好你的侧翼。'],
  split:['僚机','别急着跟，等他转向。'],
  splitSolo:['塔台','盯住弹舱，别和他对头。'],
  pair:['塔台','双弹来袭！拉开间距！'],
  final:['折锋','最后一课。别跟着我的机头转。'],
  chase:['僚机','他掉速了，轮到我们了。'],
  gun:['塔台','当心近距点射！'],
  tail:['僚机','他的机头转过来了！'],
  lose:['折锋','还有谁？'],
  alone:['塔台','只剩一架，稳住。'],
  hurt:['折锋','这一下，打得漂亮。'],
  bearing:['塔台','他盯上长机了。'],
  last:['塔台','还有十五秒。'],
  win:['折锋','这回，换我跟不上你了。'],
  fail:['折锋','记住今天的航线。'],
  timeout:['塔台','折锋已脱离拦截区。'],
  draw:['塔台','呼叫编队。有人听见吗？']
} as const
export type CueId=keyof typeof calls
export type RadioState={cue?:CueId,since:number,spoken:Partial<Record<CueId,number>>,miss?:number}

// Spacing in simulation ticks. The three linked lines run 162, 154 and
// 153 ticks in the offline voice pack. A short tower call clears the
// channel sooner, allowing the pilot to react to an actual near miss.
const exchange:Partial<Record<CueId,number>>={
  vetOpen:227,vetFirst:103,vetPack:103,vetCut:189,vetTail:93,vetHit:170,vetAlone:93,vetFinal:227,vetLine:179,vetMiss:85,vetAgain:67,vetLose:122,vetWin:73,vetSnake:146,vetRead:88,
  ashOpen:153,ashFirst:187,ashPack:199,ashCut:207,ashTail:162,ashHit:151,ashAlone:186,
  ashFinal:200,ashLine:177,ashMiss:129,ashAgain:131,ashLose:165,ashWin:139,
  headCount:182,onboard:166,frontRow:192,oldTurn:178,writeOff:171,listening:171,
  firingLine:121,blastLine:138
}
export const airTime=(cue?:CueId)=>cue&&exchange[cue]||203

// R5's little exchanges use the same 60 Hz clock as the flight. There is
// no dialogue backlog. A warning can cost us a line, never a delayed call
// about a manoeuvre which finished several seconds ago.
function instructor(s:Raid,radio:RadioState,wing:number,say:(cue:CueId,force?:boolean)=>boolean){
  const a=s.p[0],phase=s.phase!,t=s.tick,age=t-phase.since,heard=radio.spoken
  if(s.winner){
    say(s.winner==='team'?'takeClass':s.winner==='draw'?'noContact':wing?'rollHome':'anotherPilot',true)
    return
  }
  const rail=a.arsenal?.kind==='lance'?a.arsenal:undefined
  if(phase.index===2&&radio.miss===undefined&&!heard.missedRail){
    for(const q of s.projectiles)if(q.special==='lance'&&q.owner===0){
      // Only a live projectile that has actually passed a surviving target
      // qualifies. A direct hit has already removed the projectile.
      const p=s.p[q.target]
      if(p.life&&(q.x-p.x)*q.dx+(q.y-p.y)*q.dy+(q.z-p.z)*q.dz>100)radio.miss=t
    }
  }
  // Keep the approach and shock audible. A short warning can precede the
  // shot, but never repeat on every projectile, or cut off the previous voice.
  if(rail){
    if(rail.age===0&&rail.target===1)say('firingLine')
    return
  }
  if(t-radio.since<airTime(radio.cue))return
  if(phase.index===0){
    if(t===1)say('headCount')
    else if(!heard.onboard)say('onboard')
    else if(!heard.frontRow)say('frontRow')
    else if(!heard.signAgain)say('signAgain')
    else if(s.events.some(e=>e.type==='hit'&&e.target===0))say('firstMark')
    return
  }
  if(phase.index===1&&!heard.oldTurn&&age<220){say('oldTurn');return}
  if(phase.index===2&&!heard.finalRoll&&age<190&&!a.run){say('finalRoll');return}
  for(const e of s.events){
    if(e.type==='module'&&say(e.weapon==='control'?'rudderLost':e.weapon==='vector'?'noVector':'noRange'))return
    if(e.type==='kill'&&e.actor===0&&wing===1&&say(s.p[1].life?'lostWing':'succession'))return
    if(e.type==='warning'&&e.weapon==='fence'&&e.target===1&&say('blastLine'))return
    if(e.type==='hit'&&e.target===0&&e.actor>0){
      if(a.vent&&say('counterShot'))return
      if(e.actor>1&&phase.index===2&&say('savedWing'))return
    }
  }
  if(phase.index===1){
    if(heard.oldTurn&&!heard.writeOff){say('writeOff');return}
    if(heard.writeOff&&!heard.listening){say('listening');return}
    if(heard.listening&&!heard.rivets){say('rivets');return}
    if(heard.rivets&&!heard.pullHard){say('pullHard');return}
    if(s.events.some(e=>e.type==='maneuver'&&e.detail?.includes('反咬')))say('overtake')
    return
  }
  if(radio.miss!==undefined){
    const elapsed=t-radio.miss
    if(elapsed>135)delete radio.miss
    else if(elapsed>24&&say('missedRail'))return
    else return
  }
  const run=a.run
  if(run&&t-run.since<138){
    if(run.leg==='extend'&&say('extendLeg'))return
    if(run.leg==='reverse'){
      if(heard.turnLeg)say('returnLeg')
      else say('turnLeg')
      return
    }
    if(run.leg==='pass'&&s.p[run.target]?.life&&say('passTally'))return
  }
  if(heard.listening&&!heard.rivets&&t-heard.listening<480&&!run){say('rivets');return}
  if(s.config.limit-t===900)say('last')
  else if(age>1920&&!run)say('loudspeaker')
}

// The sole live speaker in the current operation is the enemy aircraft.
// Keep a cadence independent of the subtitles. A cue which no longer
// describes the fight is dropped, never queued for a different encounter.
function ember(s:Raid,radio:RadioState,wing:number,say:(key:CueId,force?:boolean)=>boolean){
  const t=s.tick,phase=s.phase!,a=s.p[0],seen=radio.spoken,age=t-phase.since
  const duel=(s.config.rules==='R7'||s.config.rules==='R8')
  if(s.winner){
    if(s.winner==='team')say('ashLose',true)
    else if(!wing&&s.winner==='boss')say('ashWin',true)
    return
  }
  if(t===1){say('ashOpen');return}
  if(phase.index===0&&t===312){
    if(wing>1)say('ashPack')
    // shots counts rounds fired, but rockets counts rounds still on board.
    else if(!s.p[1].shots&&!s.events.some(e=>e.type==='hit')&&
        (!duel||s.p.every(p=>!p.shots&&p.rockets===kitCapacity(p))))say('ashFirst')
    return
  }
  if(!duel&&phase.index===1&&age===1){say('ashCut',true);return}
  if(!duel&&phase.index===2&&age===1){say('ashFinal',true);return}
  const pause=t-radio.since
  if(duel&&radio.miss&&t-radio.miss>=119)delete radio.miss
  if(phase.index===2&&!seen.ashMiss&&!radio.miss){
    for(const q of s.projectiles)if(q.special==='lance'){
      const p=s.p[q.target]
      const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z,along=x*q.dx+y*q.dy+z*q.dz
      if(p.life&&along>100&&Math.hypot(x,y,z)<310&&
        (!duel||Math.hypot(x-along*q.dx,y-along*q.dy,z-along*q.dz)<80))radio.miss=t
    }
  }
  if(s.config.rules==='R8'){
    if(a.shoulder?.locking)return
    if(a.tactics?.mode===13&&t-a.tactics.since<21&&pause>airTime(radio.cue)+10&&say('vetSnake'))return
    if(!a.arsenal&&!a.frostWindup&&pause>350&&phase.index>0){
      const pursuit=s.phase?.pursuit?.contacts[s.target[0]]
      if(pursuit&&pursuit.tick===t-1&&pursuit.repeats>1&&t-pursuit.breakAt<22&&say('vetRead'))return
    }
  }
  if(duel){
    // Keep lock tones, salvo and fence warnings clear. A genuine engine
    // or hull hit while the radiator is open outranks praise for dodging.
    if(pause<airTime(radio.cue)+48||a.arsenal||a.frostWindup||
       s.projectiles.some(q=>q.special==='fence'||q.kind==='chaser'&&q.owner===0&&!q.passed&&q.closest<780))return
    if(wing===1&&s.events.some(e=>e.type==='kill'&&e.actor===0)&&say('ashAlone'))return
    if(phase.index===0)return
    if(a.vent&&s.contacts.some(h=>h.owner>0&&h.target===0&&h.power&&(h.part==='hull'||h.part==='engine'))&&say('ashHit'))return
    if(phase.index===2&&age<80&&say('ashFinal'))return
    if(phase.index===1&&a.boosting&&a.speed>140&&age<=400){
      const p=s.p[s.target[0]],behind=(p.x-a.x)*Math.sin(a.yaw)+(p.z-a.z)*Math.cos(a.yaw)
      if((s.config.rules!=='R8'||behind>110&&behind<1400)&&say('ashCut'))return
    }
    if(pause<300)return
  }
  if(pause<296||a.arsenal||s.projectiles.some(q=>q.special==='fence'&&q.pop&&q.pop>t))return
  if(s.events.some(e=>e.type==='kill'&&e.actor===0)&&wing===1&&say('ashAlone'))return
  if(phase.index===0)return
  if(phase.index===2){
    if(radio.miss&&t-radio.miss>22&&t-radio.miss<119&&say('ashMiss'))return
    const r=a.run
    if(r?.leg==='reverse'&&t-r.since<110&&(!duel||!!a.powerUnit?.lance&&!!s.p[r.target].life)){
      if(!seen.ashLine&&say('ashLine'))return
      if(seen.ashMiss&&pause>462&&say('ashAgain'))return
    }
  }
  if(pause<415)return
  if(s.events.some(e=>e.type==='hit'&&e.target===0&&(e.value??0)>=6)&&say('ashHit'))return
  if(duel||a.tactics?.mode===5||a.tactics?.mode===12){
    const p=s.p[s.target[0]]
    const d=Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)
    const aft=(a.x-p.x)*Math.sin(p.yaw)+(a.z-p.z)*Math.cos(p.yaw)
    const tail=duel?aft*Math.cos(p.pitch)-(a.y-p.y)*Math.sin(p.pitch):aft
    const front=((a.x-p.x)*Math.sin(a.yaw)+(a.z-p.z)*Math.cos(a.yaw))*Math.cos(a.pitch)+(p.y-a.y)*Math.sin(a.pitch)
    if(p.life&&d<780&&tail>d*.77&&(!duel||front>d*.87&&d>100))say('ashTail')
  }
}

export function channel(s:Raid){
  if(!s.phase)return
  const radio:RadioState=s.radio??={since:-600,spoken:{}}
  const t=s.tick,wing=s.p.slice(1).filter(a=>a.life>0).length
  function say(key:CueId,force=false){
    if(radio.spoken[key]!==undefined||!force&&t-radio.since<airTime(radio.cue))return false
    const actual=s.config.rules==='R8'&&key.startsWith('ash')?'vet'+key.slice(3):key
    radio.cue=actual as CueId;radio.since=t;radio.spoken[key]=t
    return true
  }
  if((s.config.rules==='R6'||(s.config.rules==='R7'||s.config.rules==='R8')))return ember(s,radio,wing,say)
  if(s.config.rules==='R5')return instructor(s,radio,wing,say)
  if(s.p[0].relic){
    if(s.winner){
      say(s.winner==='team'?'relicWin':s.winner==='draw'?'relicDraw':wing?'relicClock':'relicFail',true)
      return
    }
    const phase=s.phase.index,age=t-s.phase.since
    if(t===1){say('rollCall');return}
    if(t===240){say('firstLesson');return}
    for(const e of s.events){
      if(e.type==='phase'){say(phase===1?'sweepOne':'eclipseEnd',true);return}
      if(e.type==='kill'&&wing===1&&say('downOne'))return
      if(e.type==='module'&&e.weapon==='radar'&&say('breakLock'))return
      if(e.type==='maneuver'&&e.detail?.includes('反咬')&&say('tailZero'))return
      if(e.type==='warning'&&e.weapon==='fence'&&say('fenceWarn'))return
      if(e.type==='warning'&&e.weapon==='lance'&&say('railWarn'))return
      if(e.type==='hit'&&!e.target&&phase===0&&say('tooSoon'))return
      if(e.type==='hit'&&!e.target&&phase===2&&age>400&&say('foundFault'))return
    }
    if(phase===0&&s.phase.merge&&age<700)say('soloCut')
    if(phase===1){
      if(age>220&&age<435)say('deleted')
      if(age>432&&age<660)say('crewGone')
      if(age>657&&age<897)say('engineers')
      if(age>929&&age<1250)say('lastCrew')
      if(age>1300)say('outOfLine')
    }
    if(phase===2){
      if(age>240&&age<495)say('finalSweep')
      if(s.config.limit-t===900)say('last')
      if(age>540&&s.projectiles.some(q=>q.special==='lance'&&
        (q.x-s.p[q.target].x)*q.dx+(q.y-s.p[q.target].y)*q.dy+(q.z-s.p[q.target].z)*q.dz>160)&&
        s.p[0].powerUnit?.previous==='lance')say('missedRail')
    }
    return
  }
  if(s.winner){
    if(s.p[0].duel&&s.winner!=='draw'&&(s.winner==='team'||!wing)){
      say(s.winner==='team'?'beaten':'lesson',true);return
    }
    say(s.winner==='team'?'win':s.winner==='draw'?'draw':wing?'timeout':'fail',true)
    return
  }
  if(s.p[0].duel){
    if(t===1){say(wing>1?'squad':'duel');return}
    for(const e of s.events){
      if((e.type==='kill'||e.type==='crash')&&wing===1){say('single',true);return}
      if(e.type==='phase'&&e.value===3){say('crown',true);return}
      if(e.type==='warning'&&t-radio.since>145){
        const id=e.weapon==='lance'?'guns':e.weapon==='salvo'?'swarm':e.weapon==='sun'?'solar':undefined
        if(id&&say(id,true))return
      }
      if(e.type==='module'&&say(e.weapon==='radar'?'contactLost':'hurt'))return
      if(e.type==='maneuver'&&e.detail==='过失速反咬'&&say('reversal'))return
      if(e.type==='maneuver'&&e.detail==='跃升翻顶'&&wing>1&&say('tail'))return
      if(e.type==='switch'&&wing>1&&e.target!==1&&t>1040&&say('cut'))return
      if(e.type==='launch'&&e.weapon==='frost'&&wing>1&&say('pair'))return
    }
    if(s.phase.index===1&&t-s.phase.since>55&&t-s.phase.since<270)say('merged')
    if(s.phase.index===2&&t-s.phase.since>591&&wing===1)say('lastPass')
    if(s.config.limit-t===900)say('last')
    return
  }
  if(t===1){say('contact');return}
  if(t===254&&wing>1){say('ghost');return}
  if(t===460&&s.phase.index===0){say('answer');return}
  for(const e of s.events){
    if(e.type==='phase'){say(e.value===3?'final':'cross',true);return}
    if(e.type==='kill'||e.type==='crash'){say(wing===1?'alone':'lose',true);return}
    if(e.type==='launch'&&e.weapon==='frost'&&wing>1&&say('pair'))return
    if(e.type==='module'&&say('hurt'))return
    if(e.type==='burst'&&e.target===1&&say('gun'))return
    if(e.type==='maneuver'&&wing>1&&say('tail'))return
    if(e.type==='switch'&&t>650&&e.target===1&&say('bearing'))return
  }
  if(s.config.limit-t===900)say('last')
  else if(s.phase.index===1&&t-s.phase.since>214&&t-s.phase.since<360&&!s.p[0].modules?.radar.disabled)say(wing>1?'split':'splitSolo')
  else if(wing>1&&s.p[0].speed<130&&t>950)say('chase')
}

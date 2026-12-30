import type {Raid} from './types.ts'

// Broadcast times and choice are part of the recording. A playback seek never
// asks the AI to invent another line or to speak over a warning.
export const calls={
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
export type RadioState={cue?:CueId,since:number,spoken:Partial<Record<CueId,number>>}
export function channel(s:Raid){
  if(!s.phase)return
  const radio:RadioState=s.radio??={since:-600,spoken:{}}
  const t=s.tick,wing=s.p.slice(1).filter(a=>a.life>0).length
  function say(key:CueId,force=false){
    if(radio.spoken[key]!==undefined||!force&&t-radio.since<203)return false
    radio.cue=key;radio.since=t;radio.spoken[key]=t
    return true
  }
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

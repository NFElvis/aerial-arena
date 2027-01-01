import {conciseHud} from '../hudCanvas.ts'
import {tag,wingSlot} from './formation.ts'
import {since} from './rules.ts'
import {calls,airTime} from './channel.ts'
import {INTENT_LABELS,formatRadioLine} from './coop.ts'
import {drawAceIntroCard,drawTheaterStrips,type EmberTheaterSnapshot} from './emberTheater.ts'
import type {RadioIntent,Raid} from './types.ts'
declare const R6_EDITION:boolean
declare const R8_EDITION:boolean
declare const R7_EDITION:boolean
declare const R12_EDITION:boolean
const font='"Microsoft YaHei UI",system-ui,sans-serif'
const clamp=(v:number)=>Math.max(0,Math.min(1,v))

export type TacticalRelay={who:string,message:string,color:string}
export function tacticalRelay(s:Raid,viewerId:number):TacticalRelay|null{
  if(!since(s.config.rules,10))return null
  for(const e of s.events){
    if(e.type==='burst'&&e.weapon==='interrupt')
      return {who:'塔台',message:conciseHud?'余烬蓄力中断，散热口开启。':'蓄力已被集火强断！余烬散热口强迫敞开，立即集火引擎！',color:'#ffda97'}
    if(e.type==='module'&&e.target===0){
      if(conciseHud)continue // Already confirmed beside the sight and on the boss bar.
      if(e.weapon==='radar')return {who:'塔台',message:'余烬测距雷达已毁！其导弹预警退化，放手侧翼齐射！',color:'#ffda97'}
      if(e.weapon==='vector')return {who:'塔台',message:'余烬矢量喷口瘫痪！低能眼镜蛇反咬已锁死！',color:'#ffda97'}
      if(e.weapon==='control')return {who:'塔台',message:'余烬尾舵损毁！滚转与近距扫射显著受限！',color:'#ffda97'}
    }
    if(e.type==='warning'&&e.weapon==='lance'&&e.target>0&&e.target!==viewerId)
      return {who:'塔台',message:conciseHud?'贯星正在瞄准友机。':'友机遭贯星锁线！侧翼立即集火强断蓄力！',color:'#ffda97'}
  }
  return null
}

function intentBadge(intent:RadioIntent):{badge:string,color:string}{
  if(intent==='evade'||intent==='cover')return {badge:intent==='evade'?'[求援] ':'[掩护] ',color:'#ff7b61'}
  if(intent==='vent'||intent==='flank')return {badge:intent==='vent'?'[散热] ':'[侧翼] ',color:'#78f5d6'}
  if(intent==='module'||intent==='bait')return {badge:intent==='module'?'[拆件] ':'[牵制] ',color:'#ffda86'}
  return {badge:'['+INTENT_LABELS[intent].slice(0,2)+'] ',color:'#7be3ff'}
}

function drawRadioStrip(c:CanvasRenderingContext2D,tick:number,y:number,who:string,message:string,color:string,alpha:number){
  const width=innerWidth,small=width<780
  const px=Math.min(small?13:17,Math.floor((width-52)/(message.length+who.length+4)))
  c.save()
  c.globalAlpha=alpha
  c.textAlign='center';c.textBaseline='middle'
  c.font='500 '+px+'px '+font
  const len=c.measureText(message).width
  c.font='700 '+(px-1)+'px '+font
  const whoLen=c.measureText(who).width
  const full=len+whoLen+46,x=(width-full)/2
  const tone=c.createLinearGradient(x,0,x+full,0)
  tone.addColorStop(0,'#08101ad9');tone.addColorStop(.82,'#071220c4');tone.addColorStop(1,'#08111a2d')
  c.fillStyle=tone;c.fillRect(x,y-px-3,full,px*2+6)
  c.fillStyle=color;c.fillRect(x,y-px-3,3,px*2+6)
  c.textAlign='left'
  c.fillText(who,x+10,y)
  for(let j=0;j<4;j++){
    const n=(1+Math.sin((tick/6+j*2))*.55)*4
    c.fillRect(x+16+whoLen+j*3,y-n,1.5,2*n)
  }
  c.textAlign='center';c.fillStyle='#fff';c.font='500 '+px+'px '+font
  c.fillText(message,x+whoLen+34+len/2,y)
  c.restore()
}

export function transmission(c:CanvasRenderingContext2D,s:Raid,y:number,hold=false,relay?:TacticalRelay|null,theater?:EmberTheaterSnapshot,viewer?:number){
  if(theater?.active&&theater.mode!=='radio'){
    drawTheaterStrips(c,s,y,theater,hold)
    return
  }
  const line=s.radio?.cue
  const age=line?s.tick-s.radio!.since:Infinity
  const last=line?(line==='contact'?252:airTime(line)-5):0
  const showMain=!!line&&(hold||age<last)
  const showRelay=!showMain&&!hold&&since(s.config.rules,10)&&!!relay
  if(showMain&&line){
    const [role,message]=calls[line]
    const who:string=since(s.config.rules,6)&&role==='折锋'?'余烬':
      role==='机务'&&s.config.rules==='R5'?'林岚':role
    const color=who==='余烬'||who==='折锋'?'#ff9670':who==='塔台'?'#ffda97':'#8ce8ff'
    const alpha=hold?1:clamp(Math.min((age+2)/8,(last-age)/20))
    drawRadioStrip(c,s.tick,y,who,message,color,alpha)
  }else if(showRelay&&relay){
    drawRadioStrip(c,s.tick,y,relay.who,relay.message,relay.color,.95)
  }
  if(!hold&&since(s.config.rules,10)&&s.comms){
    let bestSeat=-1,bestTick=-1
    for(let i=s.network?0:1;i<s.comms.length;i++){
      if(s.network&&(s.sides![i]!==s.sides![viewer??1]||viewer===i))continue
      const entry=s.comms[i]
      if(entry&&s.p[i]?.life>0&&s.tick-entry.tick<150&&entry.tick>bestTick){
        bestTick=entry.tick;bestSeat=i
      }
    }
    if(bestSeat>=0){
      const entry=s.comms[bestSeat]!
      const commAge=s.tick-entry.tick
      const seatTag=s.network?tag(s,bestSeat):bestSeat===1?'长机':bestSeat===2?'僚机':'三号机'
      const custom=s.network&&!s.sides![bestSeat]?s.config.redRoster?.[wingSlot(s.config,bestSeat)-1]?.name:s.config.roster?.[bestSeat-1]?.name
      const label=custom&&custom!=='玩家'?seatTag+'·'+custom:seatTag
      const {badge,color}=intentBadge(entry.intent)
      const msg=badge+formatRadioLine(entry)
      const small=innerWidth<780
      const yAlly=showMain||showRelay?y-(small?36:44):y
      drawRadioStrip(c,s.tick,yAlly,label,msg,color,clamp(Math.min((commAge+2)/8,(150-commAge)/24)))
    }
  }
}

// An independent presentation pose, before the first simulation step. Neither
// elapsed wall time nor a skip command can move the start of a recorded fight.
export function pass(s:Raid,t:number):Raid{
  const yaw=-.65,travel=(t-2.6)*215
  return {...s,p:s.p.map((p,i)=>i?p:{...p,x:4700-travel*Math.sin(yaw),y:750+t*7,z:1200-travel*Math.cos(yaw),
    yaw,pitch:.032,bank:.08+.42*Math.sin(t*.76),surge:.44+.48*clamp(t-3.2),throttle:.98,load:.12,flash:0})}
}
export function titles(c:CanvasRenderingContext2D,t:number,duel=false,relic=false,s?:Raid){
  if(typeof R12_EDITION!=='undefined'&&R12_EDITION&&relic&&s&&!s.network&&since(s.config.rules,12)){
    drawAceIntroCard(c,t,s)
    return
  }
  const w=innerWidth,h=innerHeight,b=Math.round(h*.085),x=w*.062,small=w<760
  const n=Math.min(w/25,h/14),base=h-b-h*.103
  const ember=relic&&typeof R6_EDITION!=='undefined'&&R6_EDITION
  c.save()
  const fade=c.createLinearGradient(0,h*.59,0,h)
  fade.addColorStop(0,'#02071000');fade.addColorStop(1,'#05070dee')
  c.fillStyle=fade;c.fillRect(0,0,w,h)
  c.fillStyle='#030509';c.fillRect(0,0,w,b);c.fillRect(0,h-b,w,b)
  c.fillStyle='#d4cabc';c.textBaseline='middle';c.font=(small?11:13)+'px '+font
  c.textAlign='left';c.fillText(typeof R8_EDITION!=='undefined'&&R8_EDITION?'拦截时限　 /　 240 秒':ember?'拦截时限　 /　 150 秒':
    '云岬群岛　 /　 17:42　　'+(small?'':relic?'最后一批飞行员退役后第 365 天':'失联后的第 1096 天'),x,b/2)
  c.textAlign='right';c.fillText(conciseHud?'跳过':small?'点按跳过':'空格 或 点击跳过',w-x,h-b/2)
  c.globalAlpha=clamp(t*3);c.textAlign='left'
  c.fillStyle='#ffae77';c.fillRect(x,base-n*(ember?1.25:1.11),(ember?n*3:Math.min(260,w*.31))*clamp(t*.98),2)
  c.fillStyle='#fff';c.shadowColor='#07101b';c.shadowBlur=12
  if(ember){
    c.font='bold '+n*1.22+'px '+font;c.fillText('余烬',x,base-n*.41)
    c.globalAlpha=clamp((t-.63)*1.8)
    c.font='600 '+Math.max(12,Math.min(20,n*.42))+'px '+font
    c.fillStyle='#ffcc9e';c.fillText(typeof R7_EDITION!=='undefined'&&R7_EDITION?'首代无人机飞行教官　 /　 已退役':'敌方王牌　 /　 可变翼截击机',x,base+n*.65)
  }else{
    c.font='bold '+n+'px '+font;c.fillText('折 锋',x,base-n*.38)
    c.font='600 '+n*.5+'px Arial';c.fillText(relic?'XF-01  /  余烬':duel?'XF-39  /  黑曜':'XF-27',x+n*2.74,base-n*.3)
    c.globalAlpha=clamp((t-.63)*1.8);c.font=Math.max(12,Math.min(18,n*.41))+'px '+font
    c.fillStyle='#ffdaa9';c.fillText(relic?'首代无人机飞行教官　周衡　 /　已退役':duel?'旧频道重新接通。那是教官的声音。':'三年前，教官与这架原型机一同坠海。',x,base+n*.6)
  }
  c.shadowBlur=0;c.globalAlpha=clamp(Math.max(1-4*t,(t-4.88)*3.125))
  c.fillStyle='#030509';c.fillRect(0,0,w,h)
  c.restore()
}

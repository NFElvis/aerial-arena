import {calls,airTime} from './channel.ts'
import type {Raid} from './types.ts'
declare const R6_EDITION:boolean
declare const R8_EDITION:boolean
declare const R7_EDITION:boolean
const font='"Microsoft YaHei UI",system-ui,sans-serif'
const clamp=(v:number)=>Math.max(0,Math.min(1,v))

export function transmission(c:CanvasRenderingContext2D,s:Raid,y:number,hold=false){
  const line=s.radio?.cue
  if(!line)return
  const age=s.tick-s.radio!.since,last=line==='contact'?252:airTime(line)-5
  if(!hold&&age>=last)return
  const [role,message]=calls[line],width=innerWidth,small=width<780
  const who:string=(s.config.rules==='R6'||(s.config.rules==='R7'||s.config.rules==='R8'))&&role==='折锋'?'余烬':
    role==='机务'&&s.config.rules==='R5'?'林岚':role
  const px=Math.min(small?13:17,Math.floor((width-52)/(message.length+4)))
  const color=who==='余烬'||who==='折锋'?'#ff9670':who==='塔台'?'#ffda97':'#8ce8ff'
  c.save()
  c.globalAlpha=hold?1:clamp(Math.min((age+2)/8,(last-age)/20))
  c.textAlign='center';c.textBaseline='middle'
  c.font='500 '+px+'px '+font
  const len=c.measureText(message).width
  const full=len+px*3+54,x=(width-full)/2
  const tone=c.createLinearGradient(x,0,x+full,0)
  tone.addColorStop(0,'#08101ad9');tone.addColorStop(.82,'#071220c4');tone.addColorStop(1,'#08111a2d')
  c.fillStyle=tone;c.fillRect(x,y-px-3,full,px*2+6)
  c.fillStyle=color;c.fillRect(x,y-px-3,3,px*2+6)
  c.font='700 '+(px-1)+'px '+font
  c.fillText(who,x+px*1.4+8,y)
  for(let j=0;j<4;j++){
    const n=(1+Math.sin((s.tick/6+j*2))*.55)*4
    c.fillRect(x+px*2.8+7+j*3,y-n,1.5,2*n)
  }
  c.fillStyle='#fff';c.font='500 '+px+'px '+font
  c.fillText(message,x+px*3+30+len/2,y)
  c.restore()
}

// An independent presentation pose, before the first simulation step. Neither
// elapsed wall time nor a skip command can move the start of a recorded fight.
export function pass(s:Raid,t:number):Raid{
  const yaw=-.65,travel=(t-2.6)*215
  return {...s,p:s.p.map((p,i)=>i?p:{...p,x:4700-travel*Math.sin(yaw),y:750+t*7,z:1200-travel*Math.cos(yaw),
    yaw,pitch:.032,bank:.08+.42*Math.sin(t*.76),surge:.44+.48*clamp(t-3.2),throttle:.98,load:.12,flash:0})}
}
export function titles(c:CanvasRenderingContext2D,t:number,duel=false,relic=false){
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
  c.textAlign='right';c.fillText(small?'点按跳过':'空格 或 点击跳过',w-x,h-b/2)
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

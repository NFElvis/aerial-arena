import {describeHit} from './hitFeedback.ts'
import {missiles} from './catalog.ts'
import {isE6,runs} from './e6/weapons.ts'
import {isE7} from './e7/revision.ts'
import {isSpecial} from './payload.ts'
import {HZ,LIMIT,clamp,type Match} from './core.ts'
import {amber,label,white,type Context,type Layout} from './hudCanvas.ts'

// Use match time, including on pause, seek and takeover. No wall timers.
export function closingTime(s:Match){
  const ticks=(s.court?.end??LIMIT)-s.tick
  if(s.free||ticks>30*HZ||ticks<0)return null
  return {ticks,entering:ticks>28*HZ,urgent:ticks<=10*HZ}
}

export function finalClock(g:Context,l:Layout,phase:NonNullable<ReturnType<typeof closingTime>>,time:string,top:number,barLeft?:number,extra=false){
  const u=l.compact?.86:l.unit
  const {urgent,entering,ticks}=phase
  const pulse=urgent?(ticks%HZ/HZ)**5:0
  const y=top+20*u,w=(entering?144:118)*u
  const x=barLeft&&barLeft>160?Math.min(l.w/2,barLeft-w/2):l.w/2
  const tint=urgent?'#ff8966':amber
  g.save()
  g.translate(x,y)
  const wash=g.createLinearGradient(-w*.5,0,w*.5,0)
  for(const [at,opacity] of [[0,'00'],[.16,'d4'],[.84,'d4'],[1,'00']] as const)
    wash.addColorStop(at,(urgent?'#410f0a':'#0a1524')+opacity)
  g.fillStyle=wash
  g.fillRect(-w*.5,-16*u,w,32*u)
  if(entering){
    label(g,extra?'加时':'最后',-33*u,0,14*u,tint,'center',false,false)
    label(g,'秒',33*u,0,14*u,tint,'center',false,false)
  }
  label(g,entering?String(Math.ceil(ticks/HZ)):time,0,0,(urgent?24+pulse*2:21)*u,urgent?'#ffb59b':white,'center',true,false)
  g.fillStyle='#ffffff47'
  g.fillRect(-39*u,15*u,78*u,2*u)
  g.fillStyle=tint
  g.fillRect(-39*u,15*u,78*u*ticks/(30*HZ),2*u)
  g.restore()
  return y+17*u
}

// Only name a result once it is real. No target position or predicted
// outcome is derived from the recorded future, including on a seek.
export function stageText(s:Match,id:0|1){
  const a=s.p[id],active=a.flight||a.salvo
  if(!a.pack)return ''
  if(isE6(a)&&active){
    // A selected group can change while earlier missiles remain airborne.
    // Name a single outgoing type only when all live rounds agree.
    const flying=s.projectiles.filter(p=>p.owner===id&&p.kind==='chaser'&&!p.passed)
    const card=flying[0]?.card
    if(flying.length>1)return (card&&flying.every(p=>p.card===card)?missiles[card].name:'导弹')+' · '+flying.length+' 枚在途'
    if(card&&isSpecial(card)){
      const age=s.tick-flying[0].born,r=runs[card]
      return missiles[card].name+(age<r.ignition?' · 离架':age<r.guide?' · 加速':
        age>=r.ignition+r.burn?' · 滑翔':' · 追逐中')
    }
  }else if(active){
    const name=missiles[a.missile].name
    if(a.salvo)return name+' · 首枚离架'
    if(a.missile==='twin')return name+(a.waveHits?' · 已中一枚':' · 次枚在途')
    const age=s.tick-(a.departure??0)
    return name+(age<18?' · 离架':' · 追逐中')
  }
  if(a.resultTick===undefined||s.tick-a.resultTick>=54||!a.resultCard||a.lock)return ''
  const name=missiles[a.resultCard].name
  if(a.resultCard==='twin'&&a.resultHits){
    if(a.resultHits===2)return name+' · 双枚命中'
    if(isE6(a))return name+' · 单枚命中'
    return name+(a.salvoHits===2?' · 次枚命中':' · 首枚命中')
  }
  return ''
}

// The camera reads the outgoing hit of the viewed aircraft. One short
// line stays on the same anchor during a burst, including a paused replay.
export type CaptionObstacle={x:number,y:number,half:number,height:number}
// The sight reacts to actual life loss, including a combined receipt for
// several rounds. Leave a clear centre and never display a predicted hit.
export function hitReticle(g:Context,l:Layout,s:Match,id:0|1,x:number,y:number){
  const hit=s.strikes?.[id],age=s.p[id].scoreAge
  if(!hit||hit.tick>s.tick||hit.loss<=0||age<0||s.free)return
  const strong=hit.loss>=12||hit.critical||hit.fatal
  const t=age/(strong?.35:.24)
  if(t>=1)return
  const u=l.dense?.76:l.compact?.89:Math.min(l.unit,1.18)
  const kick=Math.min(1,hit.loss/12)*(1-t)**3
  const inner=(9+2.5*kick)*u,outer=inner+(strong?6:4.5)*u
  g.save()
  g.globalAlpha=clamp((1-t)*1.8,0,1)
  g.beginPath()
  for(const dx of [-1,1])for(const dy of [-1,1]){
    g.moveTo(x+dx*inner,y+dy*inner);g.lineTo(x+dx*outer,y+dy*outer)
  }
  g.strokeStyle='#181008dc';g.lineWidth=(strong?4.2:3.35)*u;g.stroke()
  g.strokeStyle=hit.graze?'#ffdfaa':strong?'#ff9552':'#ffda7c'
  g.lineWidth=(strong?2.65:2)*u;g.stroke()
  g.strokeStyle='#fffbeb';g.lineWidth=1.04*u;g.stroke()
  g.restore()
}
type CaptionSpace={barHeight:number,top?:number,cockpit?:boolean,glass?:boolean,barLeft?:number,avoid?:CaptionObstacle[]}
export function hitCaption(g:Context,l:Layout,s:Match,id:0|1,space:CaptionSpace){
  const hit=s.strikes?.[id],age=s.p[id].scoreAge
  if(!hit||age<0||age>=1.5)return
  const {result,area,major,change}=describeHit(hit)
  const duration=major||!hit.gun||change?1.5:1
  if(age>=duration)return
  const {top=0,barHeight,barLeft=l.w,glass,cockpit}=space
  const u=l.dense?.8:l.compact?.9:l.unit
  // A short cockpit with raised controls has no central gap between
  // the sight and the instruments. Use the space below the flight name.
  const left=Math.min(l.w*.36,barLeft)
  const beside=cockpit&&l.compact&&!l.tiny&&left>=200&&l.h>=310
  let x=beside?left/2:l.w/2
  const bottom=l.h-barHeight-(l.dense?42:49)*u
  // Portrait instruments occupy the full width below the nose. In a
  // cockpit keep a lane above the projected compass and below alerts.
  const upper=Math.max(l.h*(glass?.255:.31),top+34*u)
  const above=(cockpit||l.tiny||l.touch)&&upper<l.h*(glass?.285:.375)
  let y=beside?Math.max(l.dense?88:118,l.h*.24):Math.min(above?upper:l.h*.79,bottom)
  const ink=hit.fatal||hit.critical||change===3?'#ff9773':hit.graze?'#b7daf4':major?'#ffc16d':'#ffdf97'
  // Reserve a fixed-width receipt so numbers stay still across 9 → 10.
  const damage=isE7(s.p[id])&&x>114*u?52*u:0
  const word=(major?22:20)*u,zone=Math.max(1,Math.min(19*u,(2*x-120*u-damage)/area.length))
  const width=58*u+area.length*zone+damage
  const half=Math.min(x-10*u,Math.max(92*u,width*.5+40*u))
  if(space.avoid){
    // Keep the caption still through a continuous burst. The upper-left
    // gap clears the aim point and lock badge on a short landscape screen.
    // If the target moves there, use the gap between the two thumb pads.
    const clear=(cx:number,cy:number)=>!space.avoid!.some(r=>
      Math.abs(cx-r.x)<half+r.half+5&&Math.abs(cy-r.y)<18*u+r.height+5)
    const side=l.w*.215,high=Math.max(96,l.h*.26)
    const lo=l.rx+1.6*l.radius+half+8,hi=(l.thumbs?.keysLeft??l.w*.7)-half-8
    const center=clamp(l.w/2,lo,Math.max(lo,hi))
    const low=Math.min(bottom,l.h*(s.p[id].manual?.73:.87))
    if(side>half+9&&clear(side,high)){x=side;y=high}
    else if(hi>=lo&&clear(center,low)){x=center;y=low}
  }
  const flash=major&&hit.loss===hit.total?Math.max(0,1-age/.18)**2:0
  g.save()
  g.globalAlpha=clamp((duration-age)/.3,0,1)
  const wash=g.createLinearGradient(x-half,0,x+half,0)
  for(const [at,opacity] of [[0,'00'],[.2,'db'],[.8,'db'],[1,'00']] as const)
    wash.addColorStop(at,'#081321'+opacity)
  g.fillStyle=wash;g.fillRect(x-half,y-18*u,2*half,36*u)
  // Only the end marks recoil. Text remains still even at high fire rates.
  for(const side of [-1,1]){
    const xx=x+side*(half-8*u+flash*8*u)
    g.beginPath()
    g.moveTo(xx+side*5*u,y-6*u);g.lineTo(xx-side*u,y);g.lineTo(xx+side*5*u,y+6*u)
    g.strokeStyle='#081321b8';g.lineWidth=4*u;g.stroke()
    g.strokeStyle=ink;g.lineWidth=2*u;g.stroke()
  }
  const divider=x+(2*word-area.length*zone-damage)*.5
  label(g,result,divider-9*u,y,word,ink,'right')
  g.fillStyle=ink;g.fillRect(divider-u,y-1.5*u,3*u,3*u)
  label(g,area,divider+9*u,y,zone,white,'left')
  if(damage){
    const end=divider+9*u+area.length*zone+damage
    label(g,'−'+hit.total,end,y,20*u,ink,'right',true,true,damage-6*u)
  }
  g.restore()
}

// Piggyback on the existing range row. The score never moves the frame,
// the cursor or flight instruments. Damage costs a sliver of the same bar.
export function rivalReadout(g:Context,x:number,y:number,dir:number,span:number,font:number,
                             dist:string,life:number|null,team:string,edge=false){
  if(!dist&&life===null)return
  const both=!!dist&&life!==null
  const width=Math.min(span,both?(edge?88:font*7.55):font*(dist?4.8:3.35))
  const left=x+(dir<0?-width:dir===0?-width/2:0)
  const size=Math.min(font,width/(both?6.62:dist?4.4:3))
  g.save()
  g.fillStyle='#071424be'
  g.fillRect(left-3,y-size*.68,width+6,size*1.38+(life===null?0:3))
  if(dist)label(g,dist,both?left:left+width/2,y,size,white,both?'left':'center',true,false,width*(both?.56:1))
  if(life!==null){
    const ink=life<=30?'#ff8666':life<=60?'#ffd080':team
    label(g,Math.round(life)+'%',left+width*(both?1:.5),y,size,ink,both?'right':'center',true,false,width*(both?.39:1))
    const base=y+size*.66
    g.fillStyle='#ffffff50'
    g.fillRect(left,base,width,2.5)
    g.fillStyle=ink
    g.fillRect(left,base,width*clamp(life/100,0,1),2.5)
  }
  g.restore()
}

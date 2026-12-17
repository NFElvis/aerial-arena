import {describeHit} from './hitFeedback.ts'
import {missiles} from './catalog.ts'
import {HZ,LIMIT,clamp,type Match} from './core.ts'
import {amber,label,white,type Context,type Layout} from './hudCanvas.ts'

// Use match time, including on pause, seek and takeover. No wall timers.
export function closingTime(s:Match){
  const ticks=LIMIT-s.tick
  if(s.free||ticks>30*HZ||ticks<0)return null
  return {ticks,entering:ticks>28*HZ,urgent:ticks<=10*HZ}
}

export function finalClock(g:Context,l:Layout,phase:NonNullable<ReturnType<typeof closingTime>>,time:string,top:number,barLeft?:number){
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
    label(g,'最后',-33*u,0,14*u,tint,'center',false,false)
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
  if(active){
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
    return name+(a.salvoHits===2?' · 次枚命中':' · 首枚命中')
  }
  if(a.resultHits)return ''
  return name+(a.followUp?' · 可补发':' · 落空')
}

// The camera reads the outgoing hit of the viewed aircraft. One short
// line stays on the same anchor during a burst, including a paused replay.
type CaptionSpace={barHeight:number,top?:number,cockpit?:boolean,glass?:boolean,barLeft?:number}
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
  const x=beside?left/2:l.w/2,bottom=l.h-barHeight-(l.dense?42:49)*u
  // Portrait instruments occupy the full width below the nose. In a
  // cockpit keep a lane above the projected compass and below alerts.
  const upper=Math.max(l.h*(glass?.255:.31),top+34*u)
  const above=(cockpit||l.tiny||l.touch)&&upper<l.h*(glass?.285:.375)
  const y=beside?Math.max(l.dense?88:118,l.h*.24):Math.min(above?upper:l.h*.79,bottom)
  const ink=hit.fatal||hit.critical||change===3?'#ff9773':hit.graze?'#b7daf4':major?'#ffc16d':'#ffdf97'
  const word=(major?22:20)*u,zone=Math.max(1,Math.min(19*u,(2*x-120*u)/area.length))
  const width=58*u+area.length*zone
  const half=Math.min(x-10*u,Math.max(92*u,width*.5+40*u))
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
  const divider=x+(2*word-area.length*zone)*.5
  label(g,result,divider-9*u,y,word,ink,'right')
  g.fillStyle=ink;g.fillRect(divider-u,y-1.5*u,3*u,3*u)
  label(g,area,divider+9*u,y,zone,white,'left')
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

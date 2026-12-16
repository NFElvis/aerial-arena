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

// Age comes from the viewed aircraft's recorded frame. A paused replay
// holds the same picture and repeated hits refresh a single caption.
export function hitCaption(g:Context,l:Layout,p:Match['p'][number],glass:boolean,barHeight:number){
  const age=p.scoreAge,heavy=p.scoreKind>=2,duration=heavy?1.5:1
  if(age<0||age>=duration||!p.scoreKind)return
  const combo=p.missile==='twin'&&p.waveHits===2&&heavy
  const message=combo?'双重命中':p.scoreKind===3?'命中 · 重创':p.splashAge<=age?'近炸命中':heavy?'导弹命中':'命中'
  const burst=heavy?Math.max(0,1-age/.2)**2:0
  const u=(l.dense?.76:l.compact?.88:l.unit)*(1+.14*burst)
  const half=(message==='命中'?56:message.includes('·')?91:78)*u
  const x=l.w/2,y=Math.min(l.h*(glass?.32:.74),l.h-barHeight-36*u)
  const ink=heavy?'#ffb356':'#ffe0a2'
  g.save()
  g.globalAlpha=clamp((duration-age)/.32,0,1)
  const wash=g.createLinearGradient(x-half,0,x+half,0)
  for(const [at,opacity] of [[0,'00'],[.21,'cb'],[.79,'cb'],[1,'00']] as const)
    wash.addColorStop(at,'#10131d'+opacity)
  g.fillStyle=wash;g.fillRect(x-half,y-20*u,2*half,40*u)
  for(const side of [-1,1]){
    const xx=x+side*(half+burst*11*u)
    g.beginPath()
    g.moveTo(xx+side*6*u,y-8*u);g.lineTo(xx-side*2*u,y);g.lineTo(xx+side*6*u,y+8*u)
    g.strokeStyle='#311b11c9';g.lineWidth=5*u;g.stroke()
    g.strokeStyle=ink;g.lineWidth=2.6*u;g.stroke()
  }
  label(g,message,x,y,(heavy?24:20)*u,heavy?'#ffdb8a':'#fff4d9','center',false,true,half*1.76)
  g.fillStyle=ink
  g.fillRect(x-half*.44,y+18*u,half*.88,2*u)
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

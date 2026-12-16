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

// Piggyback on the existing range row. The score never moves the frame,
// the cursor or flight instruments. Damage costs a sliver of the same bar.
export function rivalReadout(g:Context,x:number,y:number,dir:number,span:number,font:number,
                             dist:string,life:number,team:string,edge=false){
  const frac=clamp(life/100,0,1),width=Math.min(span,edge?88:font*7.55)
  const left=x+(dir<0?-width:dir===0?-width/2:0)
  const ink=life<=30?'#ff8666':life<=60?'#ffd080':team
  const size=Math.min(font,width/6.62)
  g.save()
  g.fillStyle='#071424be'
  g.fillRect(left-3,y-size*.68,width+6,size*1.38+3)
  label(g,dist,left,y,size,white,'left',true,false,width*.56)
  label(g,Math.round(life)+'%',left+width,y,size,ink,'right',true,false,width*.39)
  const base=y+size*.66
  g.fillStyle='#ffffff50'
  g.fillRect(left,base,width,2.5)
  g.fillStyle=ink
  g.fillRect(left,base,width*frac,2.5)
  g.restore()
}


import {motion13} from './skyEdition.ts'
import {conciseHud,arc,label,segment,stroke,tau,white,type Context,type Layout} from './hudCanvas.ts'

// The ring remains a steering request. Never move the real gun line to it.
// A number is useful only on the compressed, wide part of a sweep.
export function turnHint(g:Context,angle:number,x:number,y:number,layout:Layout){
  const {w,h,unit,compact}=layout
  if(motion13||Math.abs(angle)<55||Math.abs(x-w/2)<w*.28||h<250)return
  const u=compact?.9:unit,dir=x<w/2?1:-1
  const px=x+dir*24*u,py=y+(y>h*.59?-21:21)*u
  g.save()
  label(g,Math.round(Math.abs(angle))+'°',px,py,14*u,white,dir>0?'left':'right',true)
  g.restore()
}

// Keep this away from the gun line, the aiming ring, and the bottom key strip.
// The dot reports physical deflection; the central cross is the neutral zone.
export function stickGauge(g:Context,stick:[number,number],centerKey:string,layout:Layout,cockpit:boolean){
  const {w,h,unit,compact,dense}=layout
  const u=dense?.69:compact?.85:unit
  if(h<220||w<300)return
  // Leave the centre console readable in the cockpit. In chase view
  // the gauge must not jump when the first ten seconds of hints expire.
  const radius=28,cx=cockpit?layout.pad+52*u:w*.5
  const cy=cockpit?h*.47:h-(compact?79:107)*u
  const [x,y]=stick,r=Math.hypot(x,y)
  const colour=r>.98?'#ffda91':r>.045?'#a7e8ff':white
  g.save()
  g.translate(cx,cy);g.scale(u,u)
  arc(g,0,0,radius,0,tau,'#dae8fabf',1,'#06172785')
  g.beginPath()
  for(const side of [-1,1]){
    segment(g,side*5,0,side*11,0);segment(g,0,side*5,0,side*11)
    segment(g,side*24,0,side*31,0);segment(g,0,side*24,0,side*31)
  }
  stroke(g,'#d6eaf6dd',1.45,1)
  if(r>.045){
    g.beginPath();segment(g,0,0,radius*x,-radius*y)
    stroke(g,colour,1.65,1)
  }
  arc(g,r>.045?radius*x:0,r>.045?-radius*y:0,3.6,0,tau,'#081623',1.3,colour)
  if(!conciseHud&&!dense)label(g,centerKey+' 回中',0,43,12.5,white)
  g.restore()
}

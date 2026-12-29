import type {View} from './view.ts'
import {clamp,toDeg,type Plane} from './core.ts'
import {flapLabel} from './e5/flaps.ts'
import {headingOf,pitchMarks,presetLabel,throttlePercent} from './flightInstruments.ts'
import {label,phosphor,amber,skyBlue,stroke,segment,polygon,type Layout,type Context} from './hudCanvas.ts'
import type {Point} from './flightLabels.ts'

// A collimated projection sits in front of the metal supports. Its scales
// track the lens and only the most important numbers extend past the glass.
export function seatLayout(l:Layout,fov:number,glance:boolean){
  const {w,h}=l
  const focal=h*.5/Math.tan(fov/toDeg/2)
  const scale=Math.min(focal/560,h/590,w/556,1.87)
  const glass=!glance&&scale>=.68&&w>=402
  return {focal,scale,glass}
}
export type SeatLayout=ReturnType<typeof seatLayout>

const degree=(n:number)=>String((Math.round(n)+360)%360).padStart(3,'0')
const pearl='#fffdf0'
const cardinal=['N','E','S','W']
function heading(g:Context,a:Plane,u:number){
  const yaw=headingOf(a.yaw)
  g.save();g.scale(u,u);g.translate(0,-49)
  // The central heading is fixed. Only the graduation slides.
  g.beginPath()
  for(let i=Math.ceil((yaw-28)/5);i<=(yaw+28)/5;i++){
    const x=(i*5-yaw)*3.7,deg=(i*5+360)%360
    if(Math.abs(x)<25)continue
    const major=deg%10===0
    segment(g,x,-68,x,major?-75:-72)
    if(major&&Math.abs(x)>35&&Math.abs(x)<96){
      label(g,deg%90===0?cardinal[deg/90]:degree(deg),x,-82,Math.max(10.8,10/u),pearl,'center',true)
    }
  }
  segment(g,-21,-84,-21,-69);segment(g,21,-84,21,-69)
  stroke(g,pearl,1.25,1.45)
  label(g,degree(yaw)+'°',0,-77,Math.max(16,13/u),pearl,'center',true)
  polygon(g,[[-3.5,-65],[0,-60],[3.5,-65]])
  g.fillStyle=amber;g.fill();stroke(g,'#16202ba1',.9)
  g.restore()
}

function ladder(g:Context,a:Plane,view:View,seat:SeatLayout){
  const {scale:u,focal}=seat
  const basis=view.camera?.matrixWorld.elements
  const roll=basis?Math.atan2(basis[1],basis[5]):a.bank+a.spin
  const reach=91*u
  g.save()
  g.rotate(roll)
  for(const {degree:n,y} of pitchMarks(a.pitch,focal,reach)){
    const major=n%10===0
    const start=(Math.abs(y)<25*u?42:27)*u,end=(n===0?91:major?72:53)*u
    g.globalAlpha=(n?.86:.94)*clamp((reach-Math.abs(y))/(13*u),0,1)
    g.beginPath()
    if(n<0)g.setLineDash([4*u,3*u])
    for(const d of [-1,1]){
      segment(g,d*start,y,d*end,y)
      if(n)g.lineTo(d*end,y+Math.sign(n)*4*u)
    }
    stroke(g,phosphor,(n?1.2:1.5)*u,1.55)
    g.setLineDash([])
    if(major&&n!==0&&Math.abs(y)>10*u){
      for(const d of [-1,1])label(g,String(n),d*(end+12*u),y,Math.max(10,11.5*u),pearl,'center',true)
    }
  }
  g.restore()
  // Bank scale sits under the nose so it cannot cross the heading strip.
  g.save();g.scale(u,u)
  g.beginPath()
  for(const n of [-60,-45,-30,-15,0,15,30,45,60]){
    const x=Math.sin(n/toDeg),y=Math.cos(n/toDeg),r=n%30===0?104:101
    segment(g,x*97,y*97,x*r,y*r)
  }
  stroke(g,pearl,1.42,1.45)
  const angle=a.bank+a.spin
  const bank=Math.atan2(Math.sin(angle),Math.cos(angle))
  g.rotate(clamp(bank,-Math.PI/3,Math.PI/3))
  polygon(g,[[0,96],[-4,88],[4,88]])
  g.fillStyle=Math.abs(bank)>Math.PI/3?amber:pearl;g.fill();stroke(g,'#182130e8',.9)
  g.restore()
}

export function combinerFlight(g:Context,a:Plane,view:View,seat:SeatLayout,x:number,y:number){
  g.save();g.translate(x,y)
  heading(g,a,seat.scale)
  ladder(g,a,view,seat)
  g.restore()
}

// Open brackets leave the terrain visible. A trend line and the secondary
// line distinguish the two values without opaque cards or desktop widgets.
export function combinerReadout(g:Context,a:Plane,seat:SeatLayout,origin:Point,sign:number,
                                  slow:boolean,clearance:number,stressed:boolean,tip:string,
                                  marks:({x:number,y:number,back?:boolean}|null|undefined)[],strain=0){
  const speed=sign<0,u=seat.scale
  const x=origin.x+sign*202*u,y=origin.y
  const value=speed?a.speed*3.6:a.y
  const warn=speed?slow:clearance<35
  const tone=warn?amber:pearl
  const rate=speed?a.speedRate*3.6:a.vy
  const line=speed?'油门 '+throttlePercent(a)+'%':clearance<280?'离地 '+Math.max(0,Math.round(clearance))+' m':
    (Math.round(rate)>0?'↑ ':Math.round(rate)<0?'↓ ':'')+Math.round(Math.abs(rate))+' m/s'
  let alpha=1
  for(const p of marks)if(p&&!p.back){
    const dist=Math.max(Math.abs(x-p.x),Math.abs(y-p.y))/u
    alpha=Math.min(alpha,clamp((dist-23)/38,.13,1))
  }
  g.save();g.translate(x,y);g.scale(u,u)
  g.globalAlpha=alpha
  const small=Math.max(12.2,11/u)
  const spacing=8,step=speed?10:20,offset=value/step
  g.beginPath()
  segment(g,-sign*52,-96,-sign*52,98)
  for(const yy of [-96,98])segment(g,-sign*52,yy,-sign*44,yy)
  for(let i=Math.max(0,Math.ceil(offset-11));i<=offset+11;i++){
    const dy=(offset-i)*spacing
    if(Math.abs(dy)<7)continue
    segment(g,-sign*52,dy,-sign*(i%5===0?39:45),dy)
  }
  stroke(g,tone,1.24,1.52)
  label(g,speed?'速度  km/h':'高度  m',0,-24,small,tone,'center',false,true,75)
  const preset=speed&&presetLabel(a)
  if(preset)label(g,preset,0,-45,small,skyBlue,'center',false,true,78)
  label(g,String(Math.round(value)),0,.8,Math.max(21,16/u),tone,'center',true,true,55)
  label(g,line,0,25,small,speed&&a.boosting?amber:tone,'center',false,true,78)
  g.beginPath()
  g.moveTo(sign*21,-13);g.lineTo(-sign*27,-13);g.lineTo(-sign*37,0)
  g.lineTo(-sign*27,13);g.lineTo(sign*21,13)
  segment(g,sign*29,-11,sign*29,11)
  stroke(g,tone,1.42,1.7)
  if(Math.abs(rate)>7){
    const r=clamp(-rate*.68,-83,83)
    polygon(g,[[-sign*53,r],[-sign*61,r-4],[-sign*61,r+4]])
    g.fillStyle=tone;g.fill();stroke(g,'#17202e92',1)
  }
  if(speed&&a.realistic&&(strain||stressed||Math.abs(a.normalG-1)>.95)){
    const n=(a.normalG>0?'+':'')+a.normalG.toFixed(1)+' G'
    label(g,(strain<0?'红视 ':strain?'黑视 ':'')+n,0,46,small+1,strain<0?'#ffac89':stressed||strain?amber:phosphor,'center',true,false,85)
  }
  const flaps=speed&&flapLabel(a)
  if(flaps)label(g,flaps,0,66,small,skyBlue,'center',false,true,80)
  if(!speed&&a.realistic&&Math.abs(a.alpha)>.18)
    label(g,'迎角 '+(a.alpha*toDeg).toFixed(1)+'°',0,46,small,amber,'center',false,true,68)
  g.restore()
  if(speed&&tip)label(g,tip,origin.x,origin.y-165*u,Math.max(12,13*u),amber)
  return {x,y}
}

export function combinerNose(g:Context,x:number,y:number,ink:string,scale:number){
  g.save();g.translate(x,y);g.scale(scale,scale)
  g.beginPath()
  for(const d of [-1,1]){
    segment(g,d*23,0,d*12,0);g.lineTo(d*8,4);g.lineTo(d*4,0)
  }
  segment(g,0,-5,0,-9)
  stroke(g,ink,1.68,1.9)
  g.beginPath();g.arc(0,0,1.55,0,Math.PI*2)
  g.fillStyle=ink;g.fill()
  g.restore()
}

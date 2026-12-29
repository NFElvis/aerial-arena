import {clamp,toDeg,type Plane} from './core.ts'
import {liftLimit} from './e2/instruments.ts'
import {flapLabel} from './e5/flaps.ts'
import type {View} from './view.ts'
import {arc,stroke,segment,polygon,label,backing,phosphor,white,amber,pale,skyBlue,tau,type Layout,type Context} from './hudCanvas.ts'

export const headingOf=(yaw:number)=>((-yaw*toDeg%360)+360)%360
// During a temporary boost or trigger override the lever still has a saved
// detent. Use the actual throttle on all instruments until the override ends.
export const shownThrottle=(a:Plane)=>a.savedLever==null?a.lever:a.throttle
export const throttlePercent=(a:Plane)=>Math.round(50+50*shownThrottle(a))
export const presetLabel=(a:Plane)=>a.savedLever!=null&&Math.abs(a.savedLever-a.lever)>.001?
  '预设 '+Math.round(50+50*a.savedLever)+'%':''
const degree=(v:number)=>String(Math.round(v)%360).padStart(3,'0')
const cardinal=['N','E','S','W']

export function compassStrip(g:Context,a:Plane,layout:Layout){
  const {w,compact,tiny,unit,headingY:y}=layout
  const x=w/2,u=compact?.84:unit,heading=headingOf(a.yaw)
  const spacing=3.8*u,span=Math.min(195*u,w*(compact?.158:.174))
  g.save()
  g.translate(x,y)
  const wash=g.createLinearGradient(-span,0,span,0)
  wash.addColorStop(0,'#08142700');wash.addColorStop(.35,'#0a12204a');wash.addColorStop(.5,'#09152859')
  wash.addColorStop(.65,'#0a12204a');wash.addColorStop(1,'#08142700')
  g.fillStyle=wash;g.fillRect(-span,-18*u,2*span,35*u)
  if(!tiny){
    const start=Math.ceil((heading-span/spacing)/5)
    for(let n=start;n*5<=heading+span/spacing;n++){
      const offset=(n*5-heading)*spacing
      if(Math.abs(offset)<36*u)continue
      const val=(n*5+360)%360
      const long=n%3===0
      g.globalAlpha=clamp((span-Math.abs(offset))/(23*u),0,1)
      g.beginPath();segment(g,offset,13*u,offset,(long?5:9)*u)
      stroke(g,phosphor,long?1.5:1,1.25)
      if(long&&Math.abs(offset)>45*u){
        label(g,val%90===0?cardinal[val/90]:degree(val),offset,-4*u,Math.max(11,13*u),
          val%90===0?phosphor:white,'center',true)
      }
    }
  }
  g.globalAlpha=1
  polygon(g,[[-30*u,-15*u],[30*u,-15*u],[30*u,12*u],[6*u,12*u],[0,18*u],[-6*u,12*u],[-30*u,12*u]])
  g.fillStyle=backing;g.fill();stroke(g,phosphor,1.25,1.6)
  label(g,degree(heading)+'°',0,0,19*u,white,'center',true,false)
  g.restore()
  return y+18*u
}

export function pitchMarks(pitch:number,focal:number,span:number){
  const angle=pitch*toDeg
  const reach=Math.atan2(span,focal)*toDeg
  const marks=[]
  for(let k=Math.max(-90,Math.ceil((angle-reach)/5)*5);k<=Math.min(90,angle+reach);k+=5)
    marks.push({degree:k,y:focal*Math.tan(pitch-k/toDeg)})
  return marks
}

// Camera roll can be damped independently of aircraft bank. Project the
// pitch ladder through the current lens. The small top index uses true bank.
export function attitude(g:Context,a:Plane,view:View,layout:Layout,x:number,y:number){
  const {w,h,unit,compact,dense,tiny}=layout
  if(tiny||h<330||layout.tapeOffset<111)return
  const u=Math.min(unit,h/655,w/930)
  const basis=view.camera?.matrixWorld.elements
  const roll=basis?Math.atan2(basis[1],basis[5]):a.bank+a.spin
  const focal=h*.5/Math.tan((view.camera?.fov??57)/toDeg/2)
  const reach=Math.min(h*.117,87*u)
  g.save()
  g.translate(x,y)
  g.save();g.rotate(roll)
  for(const tick of pitchMarks(a.pitch,focal,reach)){
    const angle=tick.degree,dy=tick.y
    const level=angle===0
    if(dense&&!level&&angle%10!==0)continue
    const start=level?51:70,end=level?128:angle%10===0?117:101
    g.globalAlpha=(level?.89:.75)*clamp((reach-Math.abs(dy))/(18*u),0,1)
    if(angle<0)g.setLineDash([5*u,4*u])
    g.beginPath()
    for(const d of [-1,1]){
      segment(g,d*start*u,dy,d*end*u,dy)
      if(!level)g.lineTo(d*end*u,dy+Math.sign(angle)*5*u)
    }
    stroke(g,level?phosphor:'#f5f7ff',level?1.65:1.1,1.75)
    g.setLineDash([])
    if(!dense&&angle%10===0){
      for(const d of [-1,1])label(g,String(angle),d*(end+15)*u,dy,Math.max(10,12*u),white,'center',true)
    }
  }
  g.restore()
  if(!compact){
    const r=103*u
    g.beginPath()
    for(const degrees of [-45,-30,-15,0,15,30,45]){
      const angle=degrees/toDeg
      const dx=Math.sin(angle),dy=-Math.cos(angle)
      const a=r+(degrees%30===0?8:4)*u
      segment(g,dx*r,dy*r,dx*a,dy*a)
    }
    stroke(g,'#f2f4ffec',1.45,1.65)
    const bank=a.bank+a.spin
    const delta=Math.atan2(Math.sin(bank),Math.cos(bank))
    g.rotate(clamp(-delta,-Math.PI/4,Math.PI/4))
    polygon(g,[[0,-r+2*u],[-5*u,-r+10*u],[5*u,-r+10*u]])
    g.fillStyle=Math.abs(delta)>Math.PI/4?amber:phosphor;g.fill();stroke(g,'#0b132c9f',1)
  }
  g.restore()
}

export function flightTape(g:Context,a:Plane,layout:Layout,sign:number,x:number,y:number,
                           slow:boolean,clearance:number,stressed:boolean,tip:string,strain=0){
  const {unit,compact,dense}=layout
  const u=dense?.76:compact?.86:unit
  const speed=sign<0
  const value=speed?a.speed*3.6:a.y
  const rangeStep=speed?10:20
  const tick=10*u,half=68*u,point=43*u
  const warn=speed?slow:clearance<35
  const ink=warn?amber:phosphor
  const power='油门 '+throttlePercent(a)+'%'
  const title=speed?'速度':'高度'
  const units=speed?'km/h':'m'
  g.save()
  const size=dense?11:compact?12:13*u
  const valueSize=dense?17:compact?20:24*u
  if(!dense){
    const x0=x-sign*point
    const offset=value/rangeStep
    const base=Math.round(offset)
    for(const major of [false,true]){
      g.beginPath()
      for(let i=Math.max(0,base-7);i<=base+7;i++){
        if((i%5===0)!==major)continue
        const delta=(offset-i)*tick
        if(Math.abs(delta)>half||Math.abs(delta)<6*u)continue
        const fade=Math.min(1,(half-Math.abs(delta))/(11*u))
        segment(g,x0,y+delta,x0-sign*(major?13:6)*u*fade,y+delta)
        if(major&&!compact){
          g.globalAlpha=fade
          label(g,String(i*rangeStep),x0-sign*18*u,y+delta,12*u,white,speed?'left':'right',true)
          g.globalAlpha=1
        }
      }
      stroke(g,major?phosphor:pale,major?1.7:1,1.6)
    }
    if(speed){
      const limit=(value-liftLimit(a)*3.6)*tick/rangeStep
      if(Math.abs(limit)<half){
        g.beginPath();segment(g,x0,y+limit,x0+13*u,y+limit);stroke(g,amber,3,1.4)
      }
    }
    const delta=(speed?-a.speedRate*3.6:-a.vy)*.5*tick/rangeStep
    if(Math.abs(delta)>6){
      const end=y+clamp(delta,-half,half),tail=end-Math.sign(delta)*5*u,xx=x+sign*42*u
      g.beginPath();segment(g,xx,y,xx,end)
      segment(g,xx-4*u,tail,xx,end);g.lineTo(xx+4*u,tail)
      stroke(g,warn?amber:phosphor,1.8,2)
    }
  }
  const wide=34*u,high=16*u
  polygon(g,[[x+sign*wide,y-high],[x-sign*wide,y-high],[x-sign*point,y],
    [x-sign*wide,y+high],[x+sign*wide,y+high]])
  g.fillStyle=backing;g.fill();stroke(g,ink,1.45,1.65)
  label(g,String(Math.round(value)),x,y+u,valueSize,warn?amber:white,'center',true,false)
  label(g,title+' '+units,x,y-29*u,size,ink)
  const terrain=clearance<280
  const vs=Math.round(a.vy)
  const extra=speed?power:terrain?'离地 '+Math.max(0,Math.round(clearance))+' m':
    (vs>0?'↑ ':vs<0?'↓ ':'')+Math.abs(vs)+' m/s'
  label(g,extra,x,y+29*u,size,speed?a.boosting?amber:white:warn?amber:white)
  if(speed){
    const preset=presetLabel(a)
    if(preset)label(g,preset,x,y-49*u,size,skyBlue,'center',false,true,78*u)
    let row=51
    if(a.realistic&&(strain||Math.abs(a.normalG-1)>.95||a.sustained>.06||Math.abs(a.alpha)>.18)){
      const gValue=Math.round(a.normalG*10)/10
      let info=(gValue>=0?'+':'')+gValue.toFixed(1)+' G'
      if(strain)info=(strain<0?'红视 ':'黑视 ')+info
      else if(!compact&&Math.abs(a.alpha)>=.18)info+='   迎角 '+(a.alpha*toDeg).toFixed(1)+'°'
      // Keep the trailing degree sign to the left of the moving scale.
      const long=info.includes('迎角')
      label(g,info,long?x-10*u:x,y+row*u,size,strain<0?'#ffb493':stressed||strain?amber:white,'center',false,true,99*u)
      row+=20
    }
    // The touch switch carries the actual flap travel and pending state.
    const flaps=!layout.touch&&flapLabel(a)
    if(flaps){label(g,flaps,x,y+row*u,size,skyBlue);row+=20}
    if(strain&&!tip)tip=strain<0?'负过载 · 松杆恢复':'正过载 · 松杆恢复'
    if(tip)label(g,tip,dense?x:x-9*u,y+row*u,size,amber,'center',false,true,dense?119*u:99*u)
  }
  g.restore()
}

// One fixed boresight for the chase and cockpit views. Leave the middle
// open around the dot so a distant aircraft stays visible while tracking.
export function sightScale(layout:Layout){
  return layout.compact?.88:Math.min(layout.unit,1.18)
}

export function noseMark(g:Context,x:number,y:number,ink:string,u:number){
  g.save();g.translate(x,y);g.scale(u,u)
  g.lineCap='round'
  g.beginPath()
  for(const d of [-1,1])segment(g,d*6,0,d*14,0)
  segment(g,0,-6,0,-10)
  stroke(g,ink,1.36,1.45)
  arc(g,0,0,1.45,0,tau,'#0a1224ad',.75,ink)
  g.restore()
}

export function flightSight(g:Context,x:number,y:number,ink:string,layout:Layout){
  noseMark(g,x,y,ink,sightScale(layout))
}

// Give the ring and all three arms one continuous dark rim on bright sky.
// Keep the original projected centre, size and pale-blue foreground.
export function flightPathMark(g:Context,x:number,y:number,compact:boolean){
  const ink='#bad3ff'
  if(compact){
    arc(g,x,y,3,0,tau,'#142033',1.4,ink)
    return
  }
  g.beginPath()
  g.arc(x,y,6,0,tau)
  segment(g,x-15,y,x-6,y)
  segment(g,x+6,y,x+15,y)
  segment(g,x,y-6,x,y-12)
  stroke(g,ink,1.7,2.6)
}

// Hide only the redundant ring at the nose. The angular target and
// the movement of a single mouse sample are independent of this fade.
export function steering(g:Context,x:number,y:number,range:number,layout:Layout,crowded=false){
  const u=sightScale(layout)
  const fade=clamp((range/u-(crowded?9:2))/10,0,1)
  if(!fade)return
  g.save();g.translate(x,y);g.scale(u,u)
  g.globalAlpha*=fade*fade*(3-2*fade)
  g.lineCap='round'
  g.beginPath()
  for(let i=0;i<4;i++){
    const a=i*tau/4+.16
    g.moveTo(9*Math.cos(a),9*Math.sin(a))
    g.arc(0,0,9,a,(i+1)*tau/4-.16)
  }
  stroke(g,'#fffffcf0',1.35,1.45)
  g.restore()
}

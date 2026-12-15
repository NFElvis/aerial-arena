import {toDeg,type Plane} from './core.ts'
import {arc,label,polygon,segment,stroke,tau,amber,phosphor,type Context} from './hudCanvas.ts'
import {headingOf} from './flightInstruments.ts'

const pearl='#f0eee1',dim='#b1b5b0'
function rim(g:Context,r:number){
  const shadow=g.createRadialGradient(0,2,r*.74,0,2,r+1)
  shadow.addColorStop(0,'#07090c00');shadow.addColorStop(.77,'#05060a29');shadow.addColorStop(1,'#030506cf')
  g.fillStyle=shadow;g.fillRect(-r,-r,2*r,2*r)
  const glint=g.createLinearGradient(-12,-r,16,r)
  glint.addColorStop(0,'#deeafa41');glint.addColorStop(.3,'#ccdae311');glint.addColorStop(.36,'#cfdee303')
  glint.addColorStop(.86,'#fcf6df00');glint.addColorStop(1,'#fcf6df14')
  g.fillStyle=glint;g.fillRect(-r,-r,2*r,2*r)
}

// Draw the painted sphere in its own frame, with a fixed aeroplane and
// bank index in front. The horizon moves down when the nose pitches up.
export function attitudeDial(g:Context,a:Plane){
  const angle=a.bank+a.spin
  g.fillStyle='#15191c';g.fillRect(-59,-59,118,118)
  g.save()
  g.beginPath();g.arc(0,0,47.8,0,tau);g.clip()
  g.rotate(angle)
  g.translate(0,a.pitch*toDeg*1.37)
  const sky=g.createLinearGradient(0,-70,0,70)
  sky.addColorStop(0,'#1d3a54');sky.addColorStop(.499,'#5086a9')
  sky.addColorStop(.5,'#966239');sky.addColorStop(1,'#523a2d')
  g.fillStyle=sky;g.fillRect(-65,-214,130,428)
  g.beginPath();segment(g,-60,0,60,0);stroke(g,phosphor,1.8,1.2)
  for(let n=-90;n<=90;n+=5){
    const y=-n*1.37
    if(n===0||Math.abs(y+a.pitch*toDeg*1.37)>47)continue
    const long=n%10===0,l=long?14:6
    g.beginPath();segment(g,-l,y,l,y);stroke(g,pearl,long?1.4:.8)
    if(long)for(const sign of [-1,1])label(g,String(Math.abs(n)),sign*22,y+.5,7.8,pearl,'center',true,false)
  }
  g.restore()
  arc(g,0,0,47.8,0,tau,'#0d1012cc',2)
  g.save();g.rotate(angle)
  polygon(g,[[0,-47.5],[-4.8,-39],[4.8,-39]])
  g.fillStyle=pearl;g.fill();stroke(g,'#22262c',.8)
  g.restore()
  g.beginPath()
  for(const n of [-90,-60,-45,-30,-20,-10,0,10,20,30,45,60,90]){
    const t=n/toDeg,x=Math.sin(t),y=-Math.cos(t),d=n%30===0?56:53
    segment(g,x*49,y*49,x*d,y*d)
  }
  stroke(g,pearl,1.6)
  for(const sign of [-1,1]){
    g.beginPath();segment(g,sign*38,0,sign*14,0);g.lineTo(sign*14,5)
    stroke(g,'#efad4f',3.9,3.5)
  }
  arc(g,0,0,2.8,0,tau,'#422c16',1.2,amber)
  g.fillStyle='#12161a';g.fillRect(-20,30.5,40,17)
  label(g,String(Math.round(headingOf(a.yaw))%360).padStart(3,'0')+'°',0,39.2,13,pearl,'center',true,false)
  rim(g,58)
}

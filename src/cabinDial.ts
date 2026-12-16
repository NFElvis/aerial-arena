import type {Auxiliary} from './cabinDimensions.ts'
import {toDeg,clamp,type Plane} from './core.ts'
import {arc,label,polygon,segment,stroke,tau,amber,phosphor,type Context} from './hudCanvas.ts'
import {headingOf} from './flightInstruments.ts'

const pearl='#f0eee1'

// Draw the painted sphere in its own frame, with a fixed aeroplane and
// bank index in front. The horizon moves down when the nose pitches up.
export function attitudeDial(g:Context,a:Plane){
  const angle=a.bank+a.spin
  const square=a.jet==='volt'
  g.fillStyle='#1b1a19';g.fillRect(-59,-59,118,118)
  g.save()
  g.beginPath()
  if(square)g.rect(-55,-55,110,110)
  else g.arc(0,0,47.8,0,tau)
  g.clip()
  g.rotate(angle)
  g.translate(0,a.pitch*toDeg*1.37)
  const sky=g.createLinearGradient(0,-70,0,70)
  sky.addColorStop(0,'#142741');sky.addColorStop(.499,'#4579aa')
  sky.addColorStop(.5,'#aa7040');sky.addColorStop(1,'#543321')
  g.fillStyle=sky;g.fillRect(-84,-214,168,428)
  g.beginPath();segment(g,-80,0,80,0);stroke(g,phosphor,1.8,1.2)
  for(let n=-90;n<=90;n+=5){
    const y=-n*1.37
    if(n===0||Math.abs(y+a.pitch*toDeg*1.37)>47)continue
    const long=n%10===0,l=long?14:6
    g.beginPath();segment(g,-l,y,l,y);stroke(g,pearl,long?1.4:.8)
    if(long)for(const sign of [-1,1])label(g,String(Math.abs(n)),sign*22,y+.5,7.8,pearl,'center',true,false)
  }
  g.restore()
  if(square){
    for(const side of [-1,1]){
      g.beginPath();segment(g,side*34,0,side*9,0);g.lineTo(side*9,6)
      stroke(g,amber,3,2)
      for(let i=-3;i<=3;i++)g.fillRect(side*49,10*i,i%2?2:4,1)
    }
    g.fillStyle='#12161a';g.fillRect(-30,-53,60,15);g.fillRect(-26,37,52,16)
    label(g,Math.round(a.pitch*toDeg)+'°',0,-45,13,pearl,'center',true,false)
    label(g,Math.round(a.speed*3.6).toString(),0,45,13,pearl,'center',true,false)
    return
  }
  // The bowl's shading stays under the fixed index and the bank scale.
  // Only the painted sphere moves. Lens highlights come from the shader.
  const shade=g.createRadialGradient(-9,-9,8,0,0,48)
  shade.addColorStop(0,'#fff6dc14');shade.addColorStop(.5,'#07090c00')
  shade.addColorStop(.85,'#03060d42');shade.addColorStop(1,'#020307df')
  g.fillStyle=shade;g.beginPath();g.arc(0,0,48,0,tau);g.fill()
  arc(g,0,0,47.8,0,tau,'#090b0c',1.7)
  arc(g,0,0,48.9,.3,tau*.46,'#746f66',.9)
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
    g.beginPath();segment(g,sign*39,3,sign*15,3);g.lineTo(sign*15,8)
    stroke(g,'#0c0b0b91',5)
    g.beginPath();segment(g,sign*39,0,sign*14,0);g.lineTo(sign*14,5)
    stroke(g,'#ffb344',3.9,3.5)
  }
  arc(g,0,0,2.8,0,tau,'#422c16',1.2,amber)
  g.fillStyle='#12161a';g.fillRect(-20,30.5,40,17)
  label(g,String(Math.round(headingOf(a.yaw))%360).padStart(3,'0')+'°',0,39.2,13,pearl,'center',true,false)
}

const gaugeLimits={
  speed:{code:'KM/H',start:0,end:1800},
  altitude:{code:'ALT M',start:0,end:6000},
  climb:{code:'M/S',start:-350,end:350},
  load:{code:'G',start:-4,end:12}
}

export function gaugeValue(a:Plane,key:Auxiliary['reading']){
  if(key==='load'&&!a.realistic){
    const u=clamp(a.load,0,1)
    return {code:'LOAD',value:Math.round(u*100)+'%',u}
  }
  const range=gaugeLimits[key]
  const value=key==='speed'?a.speed*3.6:key==='altitude'?a.y:key==='climb'?a.vy:a.normalG
  return {code:range.code,value:key==='load'?value.toFixed(1):String(Math.round(value)),
    u:clamp((value-range.start)/(range.end-range.start),0,1)}
}

// 76-unit face shared by the centre power gauges and the small outboard
// instruments. Its ticks stay fixed as the needle moves over the numerals.
export function needle(g:Context,code:string,value:string,u:number,rim=pearl){
  arc(g,0,0,37,0,tau,'#333234',1.5,'#111215')
  arc(g,0,0,35.2,0,tau,'#57595b',.9)
  const a0=.364*tau,sweep=.772*tau
  for(const major of [false,true]){
    g.beginPath()
    for(let i=0;i<=40;i++){
      if((i%5===0)!==major)continue
      const t=a0+sweep*i/40,x=Math.cos(t),y=Math.sin(t),inner=major?26:30
      segment(g,x*inner,y*inner,33*x,33*y)
    }
    stroke(g,major?rim:'#b1b0a5',major?1.9:.88)
  }
  arc(g,0,0,34,a0+sweep*.88,a0+sweep,'#c16242',1.45)
  label(g,code,0,-12,8.8,rim,'center',true,false,35)
  g.save()
  g.rotate(a0+sweep*u)
  polygon(g,[[-8,2.5],[18,1.45],[32,.4],[32,-.4],[18,-1.45],[-8,-2.5]])
  g.fillStyle=pearl;g.fill();stroke(g,'#0a0909a8',.55)
  g.fillStyle='#d68240';g.fillRect(22,-1.2,7,2.4)
  g.restore()
  arc(g,0,0,4.4,0,tau,'#080a0a',1.4,'#aaa69d')
  arc(g,0,0,2.5,0,tau,'#414345',1,'#1d1d1c')
  g.fillStyle='#08090b';g.fillRect(-16,12,32,14)
  label(g,value,0,19.5,11.4,pearl,'center',true,false,29)
}

export function auxiliaryReading(g:Context,a:Plane,p:Auxiliary){
  const {code,value,u}=gaugeValue(a,p.reading)
  if(p.round){
    g.translate(38,38)
    needle(g,code,value,u,a.jet==='orca'?'#f0d9a5':pearl)
    return
  }
  g.scale(.5,1)
  g.fillStyle='#09111a';g.fillRect(0,0,152,76)
  const ink=a.jet==='volt'?amber:'#dae6f9'
  label(g,code,11,24,14,ink,'left',true,false,41)
  label(g,value,140,25,29,pearl,'right',true,false,86)
  for(let i=0;i<=24;i++){
    g.fillStyle=i/24<u?ink:'#474a52'
    g.fillRect(12+i*5.18,49,3.5,i%6?9:14)
  }
}

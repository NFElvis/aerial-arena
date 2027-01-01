import {Vector3} from 'three'
import {clamp,type Plane,type Match} from './core.ts'
import {inbound} from './inbound.ts'
import {isE8} from './e8/revision.ts'
import {warningBand} from './warning.ts'
import {conciseHud,label,tau,type Context} from './hudCanvas.ts'
import type {View} from './view.ts'

type Danger=NonNullable<ReturnType<typeof inbound>>
type Pt={x:number,y:number,back:boolean}
export function defenseCue(a:Plane,seconds:number,key:string,watch:boolean,card?:Danger['piece']['card'],ageTicks=Infinity){
  const phase=warningBand(seconds,card,a,ageTicks)
  if(a.flareAge<.28)return conciseHud?'诱饵已释放':'已释放'
  if(phase==='close')return '来弹逼近'
  if(conciseHud){
    if(phase==='far')return ''
    if(!a.flares)return '诱饵耗尽'
    if(a.flareCD)return '诱饵冷却 '+(a.flareCD/60).toFixed(1)+' s'
    return phase==='break'?'诱饵就绪':''
  }
  if(phase==='break'&&a.flares>0&&!a.flareCD)return watch?'诱饵时机':key+' 诱饵'
  if(phase==='far')return ''
  if(isE8(a)){
    // A barrel roll may leave the velocity vector virtually unchanged.
    // Keep the manoeuvre visible when the dispenser is unavailable.
    const steer=Math.abs(a.bank)>.60&&Math.abs(a.normalG)<1.65?'拉杆转弯':'变向'
    if(!a.flares)return steer+' · 无诱饵'
    if(a.flareCD)return steer+' · 冷却 '+(a.flareCD/60).toFixed(1)+'s'
    return steer
  }
  if(!a.flares)return '诱饵用尽'
  if(a.flareCD)return '冷却 '+(a.flareCD/60).toFixed(1)+' 秒'
  return '变向'
}

// One bearing on a ring around the sight. A centred head-on approach is
// always above the sight; a centred rear approach is always below it.
export function bearing(x:number,y:number,z:number){
  const side=Math.hypot(x,y)
  const axis=Math.max(1,Math.abs(z))
  const bias=clamp(1-side/(axis*.22),0,1)
  return Math.atan2(-y+Math.sign(z||1)*axis*.24*bias,x)
}
export function drawIncoming(g:Context,view:View,a:Plane,threat:Danger,aim:Pt,
  sight:boolean,key:string,watch:boolean,s:Match){
  const tick=s.tick
  const w=view.width,h=view.height
  const p=threat.piece,phase=warningBand(threat.time,p.card,a,tick-p.born)
  const hot=phase==='close'||phase==='break'
  const color=hot?'#ff6944':phase==='turn'?'#ffb442':'#ffda91'
  const outline='#230e0ad9'
  const pt=new Vector3(p.x,p.y,p.z)
  const spot=view.project(pt.clone())
  const rel=pt.sub(new Vector3(a.x,a.y,a.z)).applyQuaternion(view.camera.quaternion.clone().invert())
  const angle=bearing(rel.x,rel.y,rel.z)
  const zoom=clamp(Math.min(w/1200,h/780),.76,1.37)
  const hiddenPanel=view.cockpit?.visible&&!view.glance&&spot.y>h*.62&&Math.abs(spot.x-w/2)<w*.24
  const visible=!spot.back&&!hiddenPanel&&spot.x>12&&spot.x<w-12&&spot.y>12&&spot.y<h-12
  g.save()
  g.lineJoin='round';g.lineCap='round'
  const ink=(width:number,c:string)=>{
    g.lineWidth=width+2.65;g.strokeStyle=outline;g.stroke()
    g.lineWidth=width;g.strokeStyle=c;g.stroke()
  }
  // Keep a second beat visible when its bearing separates. Do not draw two
  // overlapping diamonds, or leave the first one's marker after a pass.
  if(threat.count>1){
    for(const q of s.projectiles){
      if(q===p||!q.modern||q.passed||q.owner!==p.owner)continue
      const second=view.project(new Vector3(q.x,q.y,q.z))
      if(second.back||second.y<16||second.y>h-16||second.x<16||second.x>w-16||
         (view.cockpit?.visible&&second.y>h*.62)||visible&&Math.hypot(second.x-spot.x,second.y-spot.y)<25*zoom)continue
      g.save();g.translate(second.x,second.y);g.rotate(tau/8)
      g.beginPath();g.rect(-4*zoom,-4*zoom,8*zoom,8*zoom)
      ink(1.35*zoom,'#ffcb79');g.restore()
    }
  }
  // A high-contrast hot core remains legible even against pale clouds.
  if(visible&&threat.range>28){
    const r=zoom*(8+6*(1-clamp(threat.time/1.55,0,1)))
    g.save();g.translate(spot.x,spot.y)
    const halo=g.createRadialGradient(0,0,0,0,0,r*1.83)
    halo.addColorStop(0,'#ffffee')
    halo.addColorStop(.08,'#fff6c7')
    halo.addColorStop(.16,'#ff963bfa')
    halo.addColorStop(.25,'#b73c0dbd')
    halo.addColorStop(.46,'#ff732443')
    halo.addColorStop(1,'#ff762000')
    g.fillStyle=halo;g.fillRect(-2*r,-2*r,r*4,r*4)
    g.beginPath()
    for(let j=0;j<4;j++){
      g.rotate(tau/4)
      g.moveTo(-.36*r,-.64*r);g.lineTo(0,-r);g.lineTo(.36*r,-.64*r)
    }
    ink(1.65*zoom,color)
    g.restore()
  }
  if(sight&&!view.glance&&!aim.back&&aim.x>w*.2&&aim.x<w*.8&&aim.y>h*.18&&aim.y<h*.71){
    const u=clamp(Math.min(h*.115,w*.143),43,112)
    const ring=u*(.61+.39*clamp(threat.time/1.45,0,1))
    const r=Math.max(31,ring),span=hot?.36:.25
    g.save()
    g.translate(aim.x,aim.y)
    g.rotate(angle)
    g.beginPath()
    g.arc(0,0,r,-span,span)
    ink(zoom*(hot?3.7:2.1),color)
    // Two ticks close towards the bright centre as the danger rises.
    const sweep=.1+.5*clamp((threat.time-.37)/1.16,0,1)
    for(const side of [-1,1]){
      g.save();g.rotate(side*sweep);g.beginPath()
      g.moveTo(r-3*zoom,0);g.lineTo(r+6*zoom,0)
      ink(zoom*1.6,'#fff7dc')
      g.restore()
    }
    g.beginPath()
    const notch=rel.z>0?2:1
    for(let j=0;j<notch;j++){
      const x=r+(7+6*j)*zoom
      g.moveTo(x,-5*zoom);g.lineTo(x+4*zoom,0);g.lineTo(x,5*zoom)
    }
    ink(zoom*1.9,color)
    g.restore()
    const text=defenseCue(a,threat.time,key,watch,p.card,tick-p.born)
    if(text&&h>=345){
      const size=Math.round(zoom*13)
      const offset=Math.min(u*.93+24*zoom,w*.16)
      const cy=aim.y+Math.min(44*zoom,.05*h)
      const bw=Math.max(60,18+text.length*12)*zoom
      const cx=w<550?aim.x:aim.x-offset
      g.save();g.translate(cx,w<550?aim.y+u+zoom*23:cy)
      g.fillStyle='#101825d9'
      g.beginPath();g.roundRect(-bw/2,-12*zoom,bw,24*zoom,4*zoom);g.fill()
      g.fillStyle=color;g.fillRect(-bw/2,-8*zoom,2*zoom,16*zoom)
      label(g,text,0,0,size,'#fff8e6','center',false,false,bw-7)
      g.restore()
    }
  }
  if(hot&&sight){
    // No full-screen flash. A soft peripheral reflection marks the side
    // even when the incoming piece is wholly behind the camera.
    const dx=Math.cos(angle),dy=Math.sin(angle)
    const r=Math.min(w,h)*.39
    const edge=Math.min(w*.5/Math.max(.001,Math.abs(dx)),h*.5/Math.max(.001,Math.abs(dy)))
    const x=w*.5+dx*edge,y=h*.5+dy*edge
    const grad=g.createRadialGradient(x,y,0,x,y,r)
    grad.addColorStop(0,'rgba(255,75,28,'+(.21+.06*Math.cos(tick*.27))+')')
    grad.addColorStop(1,'rgba(255,75,28,0)')
    g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r)
  }
  g.restore()
}

import {gunCue,moveCue,railCue} from './counterHud.ts'
import {ribbon,tideAlert} from './ribbon.ts'
import {tag} from './formation.ts'
import {drawContacts14} from './contacts14.ts'
import {since} from './rules.ts'
import {maxLife} from './ace.ts'
import {Vector3 as V,type PerspectiveCamera} from 'three'
import {ahead,clamp,position,skyDist,type Match} from '../core.ts'
import {attitude,compassStrip,flightTape,noseMark,sightScale,steering} from '../flightInstruments.ts'
import {conditionHud} from '../conditionHud.ts'
import {conciseHud,hudLayout,label,stroke,amber,phosphor,coral,skyBlue} from '../hudCanvas.ts'
import {Radar,contact} from '../radar.ts'
import {defaults,legends} from '../bindings.ts'
import {inSight} from '../sight.ts'
import {ground} from '../terrain.ts'
import {steeringCue} from '../steering.ts'
import {drawSky,skyMark} from '../skyView.ts'
import {leadCue,drawLead} from '../lead.ts'
import {missiles} from '../e8/weapons.ts'
import {fleet} from '../fleet.ts'
import {transmission,type TacticalRelay} from './theater.ts'
import {drawPhaseFlash,type EmberTheaterSnapshot} from './emberTheater.ts'
import type {View} from '../view.ts'
import type {Human} from './human.ts'
import type {Raid,RaidCamera} from './types.ts'
import {duelPhase as names,relicPhase,emberPhase} from './mission.ts'
import {fenceMarks} from './escape.ts'
import {opticalFrame} from './optic.ts'
import {commitTicks} from './relicWeapons.ts'
const keys=legends(defaults())
const radar=new Radar()
const yellow='#ffdb84'
export const arsenalNames={salvo:'赤潮',lance:'贯星',sun:'日冕',fence:'断层'}
const evade={salvo:'横切航线　/　末段 G 诱饵',lance:'立即改变航向',sun:'穿过光束　/　改变高度',fence:'离开爆区'}
const clock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
const phaseName=(i:number,relic?:boolean,ember=false)=>['Ⅰ','Ⅱ','Ⅲ'][i]+'  '+(ember?emberPhase:relic?relicPhase:names)[i]

export type HitFeedback={tier:0|1|2|3|4,tag:string,tick:number,confirmed?:boolean}

export function duelPanel(c:CanvasRenderingContext2D,s:Raid,cam:RaidCamera,camera:PerspectiveCamera,ctrl:Human,
  hurt:number,hit:number,message:string,relief?:Float32Array,hitFx?:HitFeedback,relay?:TacticalRelay|null,theater?:EmberTheaterSnapshot){
  const w=innerWidth,h=innerHeight,m=w/2,id=cam.focus,a=s.p[id],target=s.target[id],boss=s.p[target]
  const tactical=s.config.rules==='R14'
  const modern=since(s.config.rules,11),inside=modern&&cam.cockpitView==='cockpit'&&cam.mode==='chase'
  const r10=since(s.config.rules,10)
  const ember=since(s.config.rules,6)
  const duel=since(s.config.rules,7),vent=duel&&boss.vent&&boss.life>0
  const touch=matchMedia('(pointer:coarse)').matches,layout=hudLayout(w,h,false,touch)
  // The raid touch controls occupy three rows plus a 32 px bottom gutter.
  // The shared layout also serves a shorter single-row control scheme.
  if(touch&&since(s.config.rules,12))layout.bottom=Math.min(layout.bottom,h-182)
  const {dense,compact,unit}=layout,u=compact?.86:unit
  const vis=boss.life>0&&(tactical&&s.network?s.network.lines[id][target].sight?.tick===s.tick:inSight(a,{...boss,clouded:a.clouded}))
  const project=(pos:V)=>{
    const v=pos.clone().project(camera)
    return {x:(v.x+1)*m,y:(1-v.y)*h/2,back:v.z>1||v.z< -1}
  }
  const nose=project(position(a).addScaledVector(ahead(a),2000))
  const visible=!nose.back&&nose.x>0&&nose.x<w&&nose.y>0&&nose.y<h
  const dir=(pos:V)=>{
    const d=pos.clone().sub(position(a)).applyQuaternion(camera.quaternion.clone().invert())
    return Math.abs(d.y)+Math.abs(d.x)<.0001?Math.PI*.5:Math.atan2(-d.y,d.x)
  }
  const wash=c.createLinearGradient(0,0,0,h)
  wash.addColorStop(0,'#071021ac');wash.addColorStop(.22,'#060f2000');wash.addColorStop(.73,'#0a132100');wash.addColorStop(1,'#05132891')
  c.fillStyle=wash;c.fillRect(0,0,w,h)
  if(s.tick-hurt<22){
    const g=c.createRadialGradient(m,h/2,h*.21,m,h/2,Math.hypot(m,h/2))
    g.addColorStop(0,'#ff490000');g.addColorStop(1,'rgba(255,44,8,'+(.71*(1-(s.tick-hurt)/22))+')')
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }
  const look=cam.mode==='track'||!!cam.look&&Math.hypot(...cam.look)>.12
  const range=vis?skyDist(a,boss):null
  if(!dense){
    if(!modern)compassStrip(c,a,layout)
    else if(h>665&&w>910&&!inside){c.save();c.translate(0,66);compassStrip(c,a,layout);c.restore()}
    if(visible&&!look)attitude(c,a,{camera} as View,layout,nose.x,nose.y)
  }
  const altitude=a.y-ground(a.x,a.z,a.map)
  const tip=a.stalled?(conciseHud?'失速':'失速 · 压低机头'):
    a.lowAssist?(conciseHud?'低空辅助介入':'低空保护'):a.returnTurn||a.returnDive?'边界返航':''
  if(w>450)for(const side of [-1,1])flightTape(c,a,layout,side,m+side*layout.tapeOffset,h*.442,
    a.stalled||a.speed<100,altitude,a.normalG>9,tip)
  else{
    label(c,Math.round(a.speed*3.6)+' km/h   '+Math.round(a.y)+' m',m,h*.72,13)
    if(conciseHud&&tip)label(c,tip,m,h*.72-21,12,amber)
  }
  if(!inside)conditionHud(c,a,layout,false,range,true,undefined,false,keys)
  else{
    const status=a.overheat?'过热':a.reload?'装填':a.gun==='laser'?'热 '+Math.ceil(a.heat):String(a.ammo)
    const stats=Math.ceil(a.life)+'%   /   主炮 '+status+'   /   '+missiles[a.missile].name+' '+a.rockets+'   /   诱饵 '+a.flares
    if(touch&&since(s.config.rules,12)&&h>520){
      c.fillStyle='#091b2bdb';c.fillRect(w*.5-144,h-194,288,23)
      label(c,stats,w*.5,h-182,12,phosphor)
    }else label(c,stats,w*.5,h-52,13,phosphor)
  }
  if(layout.radius>1&&!inside){
    const local={tick:s.tick,p:[a,boss],free:false,sight:null} as Match
    radar.draw(c,local,0,[],layout,!vis,relief)
    for(let j=0;j<s.p.length;j++)if(j!==id&&j!==target&&s.p[j].life&&(!s.network||s.sides![j]===s.sides![id]||s.network.lines[id][j].sight?.tick===s.tick)){
      const p=contact(a,s.p[j],layout.radius)
      c.save();c.translate(layout.rx+p.x,layout.ry+p.y);c.rotate(a.yaw-s.p[j].yaw)
      c.beginPath();c.moveTo(0,-6);c.lineTo(4,4);c.lineTo(0,2);c.lineTo(-4,4);c.closePath()
      c.fillStyle=s.network&&s.sides![j]!==s.sides![id]?coral:'#83f5e6';c.fill();stroke(c,'#0c1a27',1.1);c.restore()
    }
    for(const q of s.projectiles)if(q.kind==='chaser'&&q.target===id&&!q.passed){
      const p=contact(a,q,layout.radius)
      c.fillStyle='#ffa164';c.beginPath();c.arc(layout.rx+p.x,layout.ry+p.y,2.8,0,Math.PI*2);c.fill()
    }
  }
  const lock=clamp(a.lock/Math.max(1,missiles[a.missile].lock),0,1),locked=lock>=1&&a.rockets>0
  const l=Math.max(14,layout.pad),top=compact?18:28
  const status=s.phase?phaseName(s.phase.index,boss.relic,ember):'陪练'
  const enemy=s.phase?ember?'余烬':'折锋':'逆翎'
  if(modern)ribbon(c,s,id,true,theater,cam.outro??0)
  else{
  label(c,enemy+'   '+Math.ceil(boss.life)+'    /    '+status,l,top,Math.max(12,15*u),coral,'left')
  const width=compact?129:183*u
  c.fillStyle='#160f16a0';c.fillRect(l,top+12,width,4)
  c.fillStyle='#ff896b';c.fillRect(l,top+12,width*clamp(boss.life/Math.max(1,maxLife(s.config,0)),0,1),4)
  if(!dense){
    label(c,clock(Math.ceil((s.config.limit-s.tick)/60)),l+width+22,top,17*u,phosphor,'left',true)
    let row=0
    for(let j=1;j<s.p.length;j++)if(j!==id){
      const v=s.p[j]
      label(c,(j===1?'长机':j===2?'僚机':'三号')+'  '+fleet[v.jet].name+'   '+(v.life?Math.ceil(v.life)+'%':'出局'),l,top+36+21*row++,13*u,skyBlue,'left')
    }
  }
  }
  const cue=vis&&ctrl.showLead!==false?leadCue(a,boss,{glance:look,width:w,height:h,project,pilotSight:true},0,false):undefined
  const radius=Math.max(1,sightScale(layout)*1.08)
  const occupied:{x:number,y:number}[]=[]
  const sky=!ctrl.expert&&!look&&!touch?skyMark(camera,a,ctrl.pilot.displayCursor(a),w,h):undefined
  if(tactical)drawContacts14(c,s,cam,camera,false,{
    layout,nose:visible?nose:undefined,lead:cue?.mark,cursor:sky,lock,locked,visible:vis
  })
  else for(let j=0;j<s.p.length;j++){
    const b=s.p[j]
    const selected=j===target,hostile=s.network?s.sides![j]!==s.sides![id]:!j
    if(j===id||!b.life||selected&&!vis||s.network&&hostile&&s.network.lines[id][j].sight?.tick!==s.tick)continue
    const p=project(position(b)),d=skyDist(a,b)
    const tint=!hostile?skyBlue:!selected?coral:vent?'#a6f6ee':locked?amber:coral
    const name=s.network?tag(s,j)+' '+fleet[b.jet].name:j?fleet[b.jet].name:enemy
    const meters=d>=1000?(d/1000).toFixed(1)+' km':Math.round(d)+' m'
    if(!p.back&&p.x>23&&p.x<w-23&&p.y>25&&p.y<h-25){
      const close=duel&&selected&&d<540
      const side=clamp((!selected?7:close?17:14)*h/d,!selected?8:15,close?73:40)*u
      c.save();c.translate(p.x,p.y);c.beginPath()
      const corner=duel?Math.min(8,side*.39):side*.52
      for(const x of [-1,1])for(const y of [-1,1]){
        c.moveTo(x*side,y*(side-corner));c.lineTo(x*side,y*side);c.lineTo(x*(side-corner),y*side)
      }
      if(close)c.globalAlpha=.71
      stroke(c,tint,!selected?1.25:duel?1.55:1.9,1.85)
      if(selected&&lock>0&&a.rockets>0){
        const arc=close?Math.PI*.6:Math.PI*2,start=close?-Math.PI*.8:-Math.PI/2
        c.beginPath();c.arc(0,0,side+6,start,start+arc*lock);stroke(c,locked?yellow:phosphor,1.6,1.4)
      }
      c.restore()
      const tx=clamp(p.x,75,w-75)
      let y=p.y-side-21
      if(y<70||Math.hypot(p.x-nose.x,y-nose.y)<53||cue&&Math.hypot(p.x-cue.mark.x,y-cue.mark.y)<48)y=p.y+side+25
      if(occupied.some(v=>Math.abs(v.x-tx)<136&&Math.abs(v.y-y)<23))y+=24
      if(duel&&Math.abs(tx-m)<182){
        const banner=dense?h*.215:Math.max(h*.175,85)
        if(y>banner-25&&y<banner+50)y=p.y+side+25>banner+50?p.y+side+25:banner+56
      }
      // Keep a crossing contact's name and range off the speed/altitude
      // digits. The corner brackets remain on the exact projection.
      if(boss.drive&&w>450&&Math.abs(Math.abs(tx-m)-layout.tapeOffset)<115*u){
        const centre=h*.442
        if(y>centre-62*u&&y<centre+88*u){
          const upper=centre-(dense?59:82)*u,lower=centre+(dense?86:103)*u
          y=p.y<centre+10*u&&upper>113?upper:Math.min(h-30,lower)
          if(occupied.some(v=>Math.abs(v.x-tx)<125&&Math.abs(v.y-y)<20))y+=y<centre?-20:20
        }
      }
      occupied.push({x:tx,y})
      if(!close||d>155)label(c,(selected&&vent&&!conciseHud?'散热中':selected&&locked?'已锁定':name)+'  '+meters,tx,duel?Math.min(h-24,y):y,Math.max(12,14*u),tint)
    }else if(selected){
      const theta=dir(position(b)),x=m+Math.min(.29*w,layout.tapeOffset*.73)*Math.cos(theta),y=h*(.455+.28*Math.sin(theta))
      c.save();c.translate(x,y);c.rotate(theta)
      c.beginPath();c.moveTo(-7,-8);c.lineTo(9,0);c.lineTo(-7,8)
      stroke(c,tint,3,2);c.restore()
      label(c,name+'  '+meters,x,y+22,13,tint)
    }
  }
  if(visible){
    noseMark(c,nose.x,nose.y,locked?yellow:phosphor,radius)
    if(r10&&hitFx&&hitFx.tier>0){
      const age=s.tick-hitFx.tick
      if(hitFx.tier===1&&age<14){
        for(const x of [-1,1])for(const y of [-1,1]){
          c.beginPath();c.moveTo(nose.x+x*9*radius,nose.y+y*9*radius);c.lineTo(nose.x+x*15*radius,nose.y+y*15*radius)
          stroke(c,'#fff6d6',1.8,1.3)
        }
      }else if(hitFx.tier===2&&age<39){
        if(age<18){
          const k=1-age/18,s1=(8+age*.45)*radius,s2=(17+age*.7)*radius
          c.save();c.globalAlpha=.9*k
          for(const x of [-1,1])for(const y of [-1,1]){
            c.beginPath();c.moveTo(nose.x+x*s1,nose.y+y*s1);c.lineTo(nose.x+x*s2,nose.y+y*s2)
            stroke(c,yellow,2.5,1.6)
          }
          c.beginPath();c.moveTo(nose.x,nose.y-s2);c.lineTo(nose.x+s2,nose.y);c.lineTo(nose.x,nose.y+s2);c.lineTo(nose.x-s2,nose.y);c.closePath()
          stroke(c,'#ffae42',1.6,1.2)
          c.restore()
        }
        if(hitFx.tag){
          const alpha=clamp(age<18?1:1-(age-18)/21)
          c.save();c.globalAlpha=alpha
          label(c,hitFx.tag,nose.x,nose.y+28*radius,12,yellow)
          c.restore()
        }
      }else if(hitFx.tier===3&&age<96){
        if(age<28){
          const p=age/28,fade=1-p
          c.save();c.globalAlpha=fade
          c.beginPath();c.arc(nose.x,nose.y,(1.3+1.8*p)*20*radius,0,Math.PI*2)
          stroke(c,'#7ef9e6',2.8,1.5)
          const r1=(10+age*.55)*radius,r2=(21+age*.85)*radius
          for(const x of [-1,1])for(const y of [-1,1]){
            c.beginPath();c.moveTo(nose.x+x*r1,nose.y+y*r1);c.lineTo(nose.x+x*r2,nose.y+y*r2)
            stroke(c,'#ffda70',3,1.8)
          }
          c.restore()
        }
      }else if(hitFx.tier===4&&age<110){
        const fade=clamp(1-age/110)
        c.save();c.globalAlpha=fade
        const r1=9*radius,r2=(24+Math.min(20,age)*.6)*radius
        for(const x of [-1,1])for(const y of [-1,1]){
          c.beginPath();c.moveTo(nose.x+x*r1,nose.y+y*r1);c.lineTo(nose.x+x*r2,nose.y+y*r2)
          stroke(c,'#fffce6',3.4,2)
        }
        c.beginPath();c.arc(nose.x,nose.y,r2*.9,0,Math.PI*2);stroke(c,yellow,2.6,1.6)
        c.restore()
      }
    }else if(!r10&&s.tick-hit<14)for(const x of [-1,1])for(const y of [-1,1]){
      c.beginPath();c.moveTo(nose.x+x*9*radius,nose.y+y*9*radius);c.lineTo(nose.x+x*15*radius,nose.y+y*15*radius)
      stroke(c,yellow,2,1.5)
    }
    if(!sky&&!ctrl.expert&&!look&&!touch){
      const cursor=ctrl.pilot.displayCursor(a)
      const dest=cursor.active?steeringCue(a,w,h,0,false,nose,cursor):nose
      const x=clamp(dest.x,20,w-20),y=clamp(dest.y,20,h-20)
      const d=Math.hypot(x-nose.x,y-nose.y)
      if(d>48*radius){
        const dx=(x-nose.x)/d,dy=(y-nose.y)/d
        c.save();c.beginPath();c.setLineDash([3,5])
        c.moveTo(nose.x+dx*25*radius,nose.y+dy*25*radius);c.lineTo(x-dx*16*radius,y-dy*16*radius)
        stroke(c,'#ebefffbd',1.1,1);c.restore()
      }
      steering(c,x,y,layout)
    }
  }
  if(sky)drawSky(c,sky,nose,layout)
  if(cue)drawLead(c,cue,compact)
  const weapon=boss.arsenal,charging=weapon&&(weapon.target===id||weapon.spread?.some(x=>x.id===id))
  const danger=s.projectiles.filter(q=>q.kind==='chaser'&&q.target===id&&!q.passed).sort((x,y)=>skyDist(x,a)-skyDist(y,a))[0]
  const frost=boss.frostWindup&&boss.frostTarget===id
  const shoulder=boss.shoulder?.locking
  const alertY=modern?Math.max(h*.186,h>665?133:105):dense?h*.215:Math.max(h*.175,85)
  let alert=''
  let alertTint=amber
  const marks=ember?fenceMarks(s,id):[]
  const rail=boss.drive&&charging&&weapon.kind==='lance'
  if(rail){
    alert='贯星'
    railCue(c,s,id,dir(position(boss)),touch,h<530?111:alertY)
  }else if(charging&&!(modern&&weapon.kind==='salvo')&&!(ember&&weapon.kind==='fence')){
    const remain=Math.max(0,weapon.charge-weapon.age)/60
    const name=arsenalNames[weapon.kind]+(remain?'   '+remain.toFixed(1)+' s':'')
    alert=weapon.kind==='sun'&&!remain&&weapon.end===weapon.origin?
      (conciseHud?'日冕受阻':'日冕暂时被遮挡　/　保持机动'):conciseHud?name:name+'   /   '+evade[weapon.kind]
    if(since(s.config.rules,8)&&weapon.kind==='salvo'&&weapon.spread&&weapon.fired){
      alert=conciseHud?'赤潮齐射':weapon.fired<=3?'赤潮第二波   /   继续横切':'赤潮   /   末段 G 诱饵'
    }
    if(boss.relic&&weapon.kind==='lance'){
      const axis=position(boss).sub(a).normalize().applyQuaternion(camera.quaternion.clone().invert())
      const rear=axis.z>0
      const close=position(boss).sub(a).normalize().dot(new V(a.vx-boss.vx,a.vy-boss.vy,a.vz-boss.vz))
      const inbound=boss.interceptor&&vis&&axis.z<-.81&&close>160
      const sector=inbound?'迎头':(rear?'后方':axis.x<-.36?'左前':axis.x>.36?'右前':'前方')
      const committed=remain<=commitTicks(s)/60
      alert=remain===0?'贯星已发射':sector+' · 贯星 '+remain.toFixed(1)+' s　/　'+(committed?(conciseHud?'已锁线':'已锁线　拉离'):'即将锁线')
      const theta=dir(position(boss))
      c.save();c.translate(m,h*.45);c.rotate(theta)
      c.beginPath();c.arc(0,0,h*.133,-.23,.23)
      stroke(c,committed?'#ff8463':amber,committed?3:1.8,1.4);c.restore()
      if(inbound&&!compact&&remain>0&&!danger)label(c,'接近速度  '+Math.round(close)+' m/s',m,alertY+32,13,phosphor)
    }
    const t=clamp(weapon.age/weapon.charge,0,1)
    c.fillStyle='#0f1521bd';c.fillRect(m-92,alertY+14,184,3)
    c.fillStyle='#ff9068';c.fillRect(m-92,alertY+14,184*t,3)
  }else if(shoulder?.target===id){
    const time=Math.max(0,shoulder.release-s.tick)
    alert='越肩霜刃  '+(Math.ceil(time/6)/10).toFixed(1)+(conciseHud?' s':' s　/　横切脱离')
    alertTint=coral
    c.fillStyle='#0f1521bd';c.fillRect(m-91,alertY+13,182,3)
    c.fillStyle='#ff8859';c.fillRect(m-91,alertY+13,182*(1-time/54),3)
  }else if(frost)alert=conciseHud?'霜刃锁定':'霜刃锁定   /   立即横切'
  if(r10){
    const chasers=s.projectiles.filter(q=>q.kind==='chaser'&&q.target===id&&!q.passed)
      .map(q=>({q,eta:skyDist(q,a)/Math.max(1,q.pace*60)}))
      .sort((x,y)=>x.eta-y.eta).slice(0,4)
    const rArc=h*.155
    for(const {q,eta:mEta} of chasers){
      const theta=dir(new V(q.x,q.y,q.z))
      const critical=mEta<1.0,soon=mEta<2.2
      const col=critical?'#ff4226':soon?'#ff9b42':'#ffda86a8'
      const width=critical?3.4:soon?2.4:1.6
      const span=critical?.17:soon?.21:.24
      c.save()
      if(critical)c.globalAlpha=.76+.24*Math.sin(s.tick*.6)
      c.beginPath();c.arc(m,h*.45,rArc,theta-span,theta+span)
      stroke(c,col,width,1.3)
      if(critical){
        const tip=rArc-8,out=rArc+1
        c.beginPath()
        c.moveTo(m+Math.cos(theta)*tip,h*.45+Math.sin(theta)*tip)
        c.lineTo(m+Math.cos(theta-.07)*out,h*.45+Math.sin(theta-.07)*out)
        c.lineTo(m+Math.cos(theta+.07)*out,h*.45+Math.sin(theta+.07)*out)
        c.closePath();c.fillStyle=col;c.fill()
      }
      c.restore()
    }
  }
  if(danger){
    const dist=skyDist(danger,a),soon=dist/Math.max(1,danger.pace*60)<1.4
    const theta=dir(new V(danger.x,danger.y,danger.z))
    if(!r10){
      const x=m+Math.cos(theta)*h*.18,y=h*.45+Math.sin(theta)*h*.18
      c.save();c.translate(x,y);c.rotate(theta);c.beginPath()
      c.moveTo(8,-7);c.lineTo(-3,0);c.lineTo(8,7);stroke(c,coral,2.6,2);c.restore()
    }
    const turning=danger.overShoulder&&s.tick-danger.born<40
    const shot=danger.overShoulder?'越肩霜刃':danger.special==='salvo'?'赤潮':danger.special==='frost'?'霜刃':'导弹来袭'
    const state=turning?'正在折返':conciseHud?(soon?'逼近':''):soon&&a.flares&&!a.flareCD?'G  诱饵':'转向规避'
    const incoming=shot+'   '+Math.round(dist)+' m'+(state?'   /   '+state:'')
    if(boss.relic&&alert&&weapon?.kind==='lance')label(c,incoming,m,alertY+32,compact?12:15,coral)
    else if(soon||!alert)alert=incoming
  }
  if(boss.relic){
    const phase=s.phase!
    const age=s.tick-phase.since
    if(!theater?.active&&!dense&&phase.index>0&&age>=0&&age<138&&!alert&&!marks.length&&!vent){
      c.save()
      c.globalAlpha=clamp(Math.min(age/12,(138-age)/22),0,1)
      const desc=phase.index===1?'翼面展开　　近距格斗':boss.interceptor?(conciseHud?'折返截击':'注意折返　　迎头截击'):'主翼前掠　　电磁炮上线'
      label(c,ember?phaseName(phase.index,true,true):phaseName(phase.index,true)+'    /    '+desc,m,alertY,17,yellow)
      c.fillStyle='#eee3cb57';c.fillRect(m-130,alertY+16,260,1)
      c.fillStyle='#ffc18b';c.fillRect(m-130,alertY+16,260*clamp(age/111,0,1),2);c.restore()
      message=''
    }
    const near=ember?marks.map(q=>({burst:[q.x,q.y,q.z] as [number,number,number],radius:q.radius,pop:s.tick+q.ticks})):
      s.projectiles.filter(q=>q.special==='fence'&&q.burst&&q.pop&&q.pop>s.tick&&(!boss.interceptor||q.target===id))
    let dangerSoon=false,eta=0
    for(const q of near){
      const p=new V(...q.burst!),mark=project(p),k=(q.pop!-s.tick)/60
      const gap=p.distanceTo(position(a).addScaledVector(new V(a.vx,a.vy,a.vz),k))
      const intercept=gap<(q.radius??66)+(ember?6:18)
      dangerSoon||=intercept;eta=k
      if(mark.back||!intercept&&(!ember||gap>220)||mark.x<w*.11||mark.x>w*.89||mark.y<52||mark.y>h*.79)continue
      const z=p.distanceTo(camera.position),r=clamp((q.radius??66)*h*camera.projectionMatrix.elements[5]/(2*z),8,104)
      if(!r10){
        c.save();c.setLineDash(intercept?[7,6]:[3,9]);c.beginPath();c.arc(mark.x,mark.y,r,0,2*Math.PI)
        stroke(c,intercept?'#ff6a40':'#fcce9a94',intercept?2.1:1.2,.9)
        c.restore()
      }
    }
    if(ember&&marks.length){
      const col=dangerSoon?'#ffaf69':'#8df2d8'
      const hint=conciseHud?(dangerSoon?'航线冲突':'航线已避开'):dangerSoon?(since(s.config.rules,8)?'避开橙圈，切向空隙':touch?'横切或拉起':Math.cos(a.bank)>.81&&Math.abs(a.pitch)<.48?'横切或按住 S 拉起':'向侧方横切'):'航线已避开'
      const cue='空爆  '+(Math.ceil(eta*10)/10).toFixed(1)+' s    '+hint
      if(alert)label(c,cue,m,alertY+32,compact?12:15,col)
      else{
        alert=cue;alertTint=col
        c.fillStyle='#07162499';c.fillRect(m-88,alertY+14,176,3)
        c.fillStyle=col;c.fillRect(m-88,alertY+14,176*clamp(eta/3,0,1),3)
      }
    }else if(near.length&&!danger)alert='断层  '+eta.toFixed(1)+' s   /   '+(conciseHud?(dangerSoon?'航线冲突':'航线已避开'):dangerSoon?'航线冲突　立即拉离':'避开标记爆区')
    opticalFrame(c,s,cam)
  }
  if(modern&&tideAlert(c,s,id))alert='赤潮'
  else if(rail){/* The dedicated rail cue already carries its countdown. */}
  else if(alert)label(c,alert,m,alertY,compact?14:18,alertTint)
  else if(vent&&vis){
    const t=boss.vent!,start=boss.ventStart??s.tick
    const angle=ahead(a).dot(position(boss).sub(a).normalize())
    const hint=conciseHud?'余烬散热':angle>.90&&range!==null&&range<1350?'反击　瞄准机身':angle<.2?'转回抢位':'余烬散热'
    label(c,hint+'　'+(Math.ceil(t/6)/10).toFixed(1)+' s',m,alertY,compact?13:16,'#a6f6ee')
    c.fillStyle='#091f279c';c.fillRect(m-67,alertY+13,134,2)
    c.fillStyle='#95f2e3';c.fillRect(m-67,alertY+13,134*t/Math.max(t,t+s.tick-start),2)
  }
  else if(boss.relic&&boss.vent&&vis)label(c,'炮轨散热　/　机身与发动机暴露  '+(boss.vent/60).toFixed(1)+' s',m,alertY,compact?13:16,'#a7eaf3')
  else if(!vis||boss.talon?.id!==id){
    const move=vis&&moveCue(c,s,id,true,Math.max(alertY+10,h<530?118:153))
    if(!move&&message&&(dense||!hitFx?.confirmed))label(c,message,m,alertY,compact?12:15,phosphor)
  }
  const gun=vis&&gunCue(c,s,id,camera,!!alert||!!vent)
  if(modern&&theater?.active&&!alert&&!marks.length&&!vent&&!danger&&!gun&&boss.drive?.leg==='idle')drawPhaseFlash(c,s,theater)
  if(!dense){
    if(r10&&hitFx&&hitFx.tier>=3&&hitFx.tag){
      const age=s.tick-hitFx.tick,maxAge=hitFx.tier===4?110:96
      if(age>=0&&age<maxAge){
        const alpha=clamp(1-(age-maxAge*.45)/(maxAge*.55))
        c.save();c.globalAlpha=alpha
        label(c,conciseHud?hitFx.tag:hitFx.tier===4?'★ 目标击落 ★':'[击破确认] '+hitFx.tag,m,alertY+(alert?52:32),compact?13:15,hitFx.tier===4?'#fff5b8':'#7ef9e6')
        c.restore()
      }
    }
    if(!tactical||!s.network)transmission(c,tactical?{...s,comms:undefined}:s,h-(touch?220:105),false,relay,theater,id)
    if(cam.mode==='track')label(c,conciseHud?'目标视角':'目标视角　/　松开 T 返回',m,h-65,14,amber)
    else if(!conciseHud&&s.tick<355&&!touch&&!inside)label(c,r10?'左键 机炮    空格 导弹    G 诱饵    V 视角    按住 T 跟敌    P 暂停':'左键 机炮    空格 导弹    G 诱饵    按住 T 跟敌    P 暂停',m,h-67,12)
  }
}

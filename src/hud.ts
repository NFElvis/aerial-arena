import {fleet,jetName} from './fleet.ts'
import {handlingHint,lowSpeed} from './flight.ts'
import {partName,statusLine} from './damage.ts'
import {arenas,missiles,channelWidth,LINK_TICKS} from './catalog.ts'
import {closingTime,finalClock,rivalReadout} from './duelHud.ts'
import {boundaryLabel,boundaryState} from './boundary.ts'
import {Radar} from './radar.ts'
import {keyHints,alertCaption} from './flightHints.ts'
import {conditionHud} from './conditionHud.ts'
import {visibleMonitor} from './cabinDimensions.ts'
import {label,hudLayout,phosphor,pale,white,amber,stroke} from './hudCanvas.ts'
import {callout,edgeMarkerY,markerArea,type Point} from './flightLabels.ts'
import {compassStrip,attitude,flightTape,flightSight,flightPathMark,steering} from './flightInstruments.ts'
import {seatLayout,combinerFlight,combinerReadout,combinerNose} from './combinerHud.ts'
import {ahead,clamp,orientation,position,relative,inZone,toDeg,HZ,LIMIT,CEILING,type Match,type Slot} from './core.ts'
import {inSight,lastContact} from './sight.ts'
import {cockpitIndicators,type CockpitIndicators} from './cockpitAlerts.ts'
import {type View,views} from './view.ts'
import {drawMap} from './mapHud.ts'
import {drawLead,leadCue} from './lead.ts'
import {decoySpan} from './projectiles.ts'
import type {Keymap} from './bindings.ts'
export {markerLabel} from './flightLabels.ts'
export function clock(t:number){
  const sec=Math.max(0,Math.floor(t/HZ))
  return Math.floor(sec/60).toString().padStart(2,'0')+':'+(sec%60).toString().padStart(2,'0')
}
const blue='#adc8ff',red='#ff805d',ice='#fafaff',warm='#ffcf65',dark='#0c142199'
const tau=2*Math.PI
export class Hud {
  blind=false
  ctx:CanvasRenderingContext2D
  private radar=new Radar()
  barHeight=0
  upperBar?:Pick<DOMRect,'left'|'bottom'>
  prompt?:Pick<DOMRect,'left'|'right'|'top'>
  keys:Keymap
  constructor(c:HTMLCanvasElement,keys:Keymap){this.ctx=c.getContext('2d')!;this.keys=keys}
  resize(){
    const d=Math.min(window.devicePixelRatio,1.5),c=this.ctx.canvas
    c.width=innerWidth*d;c.height=innerHeight*d;this.ctx.setTransform(d,0,0,d,0,0)
  }
  draw(s:Match,view:View,id:Slot,camera:number,names:string[],watch:boolean,replay:boolean,hidden:boolean,history:Match[],follow:boolean,fps:number,touch:boolean,control='',preview=s.p[id].gunAssist,flightPath=false,handling=false,gesture='',indicators?:CockpitIndicators,gamepad=false){
    const g=this.ctx,w=view.width,h=view.height,mid=w/2,small=w<820||h<500,tiny=w<540
    g.clearRect(0,0,w,h)
    if(hidden)return
    const a=s.p[id],b=s.p[1-id],t=s.tick/HZ
    const layout=hudLayout(w,h,watch,touch,this.upperBar?0:this.barHeight)
    // A transient tiny viewport can round the chart radius down to zero.
    // Skip this frame before the one-pixel inset makes the clip invalid.
    if(layout.radius<1)return
    const seat=camera===6&&view.cockpit?.visible?
      seatLayout(layout,view.camera.fov,view.glance):undefined
    const ui=layout.unit
    function text(str:string,x:number,y:number,sz=14,c=ice,align:CanvasTextAlign='center',mono=false){
      label(g,str,x,y,sz,c,align,mono)
    }
    function line(x:number,y:number,X:number,Y:number,c=ice,l=1.35){
      g.strokeStyle=c;g.lineWidth=l;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
    }
    function box(x:number,y:number,ww:number,hh:number,c=dark){
      g.fillStyle=c;g.fillRect(x,y,ww,hh)
    }
    function circle(x:number,y:number,rad:number,c=ice,l=1.35,fill=''){
      g.beginPath();g.arc(x,y,rad,0,tau)
      if(fill){g.fillStyle=fill;g.fill()}
      g.strokeStyle=c;g.lineWidth=l;g.stroke()
    }
    if(a.hitAge<.35){
      const grad=g.createRadialGradient(mid,h*.5,h*.23,mid,h*.5,w*.59)
      const strength=(a.impact===2?.57:.32)*(1-a.hitAge/.35)
      grad.addColorStop(0,'#ff250000');grad.addColorStop(1,'rgba(255,55,16,'+strength+')')
      g.fillStyle=grad;g.fillRect(0,0,w,h)
    }
    const wash=g.createLinearGradient(0,0,0,h)
    wash.addColorStop(0,'#00152a8a');wash.addColorStop(.15,'#00152a00');wash.addColorStop(.78,'#00152a00')
    if(!seat)wash.addColorStop(1,'#00152a66')
    g.fillStyle=wash;g.fillRect(0,0,w,h)
    if(camera===0&&!view.glance&&a.load>.75){
      const shade=g.createRadialGradient(mid,h*.44,h*.22,mid,h*.44,w*.615)
      shade.addColorStop(0,'#18232b00')
      shade.addColorStop(1,'rgba(7,16,26,'+clamp((a.load-.75)*.65,0,.32)+')')
      g.fillStyle=shade;g.fillRect(0,0,w,h)
    }
    const Y=layout.headingY
    if(s.winner!==null&&s.p.some(q=>!q.life)){
      const won=s.winner===2?'双方出局':watch?(s.winner===0?'蓝方':'红方')+'获胜':s.winner===id?'目标击毁':a.crashed?'战机坠毁':'战机损毁'
      const c=s.winner===id?warm:ice
      text(won,mid,h*.218,Math.round(31*ui),c)
      line(mid-68,h*.218+26,mid+68,h*.218+26,c,2)
      text(clock(s.tick)+'   /   '+s.reason,mid,h*.218+47,13,ice)
      return
    }
    if(view.map){
      drawMap(g,s,history,view.map,id,names,replay,clock(s.free?s.tick:LIMIT-s.tick+59),fps)
      return
    }
    const m=missiles[a.missile]
    const masked=!s.free&&camera!==2&&!(view.rivalVisible??inSight(a,b))
    const last=masked?lastContact(s,id):null
    const r=relative(a,masked?last??a:b),aim=!masked&&inZone(a,b)
    const locked=!masked&&a.lock===m.lock
    const relay=a.missile==='relay'&&a.flight>0
    const signal=a.channel===LINK_TICKS?'续引中':a.channel?'返回蓝框':'失联直飞'
    const channelColor=!a.channel?red:a.channel<LINK_TICKS?warm:'#a1bdff'
    const {alert,incoming,clearance,hazard,steep,low,stressed}=indicators??cockpitIndicators(s,id)
    const edge=boundaryState(a)
    const cue=preview&&!s.free&&!masked?leadCue(a,b,view,camera,watch):undefined
    const slow=lowSpeed(a)
    const tag=replay?'回放':watch?'观战':control||(a.manual?'专家操控':follow?'辅助跟随':s.free?'自由飞行':'对战')
    const pad=layout.pad
    const elapsed=clock(s.free?s.tick:LIMIT-s.tick+59)
    const leftSize=layout.compact?12:14*ui
    const mode=handling?tag+' / '+(a.realistic?'拟真':'经典'):tag
    const ending=closingTime(s)
    if(!ending&&!this.blind)text(elapsed,pad,Y,layout.compact?18:23*ui,white,'left',true)
    if(ending||this.blind)label(g,mode,pad,Y,leftSize,phosphor,'left',false,true,mid-55)
    else if(!tiny){
      const xx=pad+(layout.compact?64:81*ui)
      line(xx,Y-8,xx,Y+8,phosphor,2)
      label(g,mode,xx+11,Y,leftSize,phosphor,'left',false,true,mid-xx-w*.18-12)
    }
    const row=layout.compact?18:23*ui
    const cap=tiny?mid-54:w*.28
    const detail=s.free?arenas[a.map].name+(tiny?'':'  /  '+(camera!==0?views[camera]:this.blind?'盲飞 · Esc 猜机型':jetName(a.jet))):
      (watch?names[id]+'  /  ':tiny?'':arenas[a.map].name+'  /  ')+views[camera]
    label(g,tiny&&control?control:detail,pad,Y+row,leftSize-1,pale,'left',false,true,cap)
    if(handling&&!tiny){
      const cue=t<1?'平飞':t<1.5?'鼠标向右':t<5?'反向左拉':t<7?'微调':t<11.5?'右翻滚':
        t<12.5?'拉起':t<16?'回正':t<17.5?'鼠标向右':'鼠标下压'
      const deg=Math.round(-a.bank*toDeg)
      const course=Math.round(Math.atan2(a.vx,-a.vz)*toDeg+360)%360
      const bank=deg===0?'平翼':Math.abs(deg)===180?'倒飞 180°':(deg>0?'右倾 ':'左倾 ')+Math.abs(deg)+'°'
      text((gesture||cue)+'   /   '+bank+'   /   航迹 '+String(course).padStart(3,'0')+'°',pad,Y+row*2,13,blue,'left')
    }
    if(fps)text(fps+' FPS',pad,Y+row*(2+Number(handling&&!tiny)),12,blue,'left',true)
    const sight=camera===0||camera===3||camera===6
    if(!sight||seat&&view.glance){
      const n=2+Number(handling&&!tiny)+Number(!!fps)
      const flight=Math.round(a.speed*3.6)+' km/h   /   '+Math.round(a.y)+' m'
      label(g,flight,pad,Y+row*n,leftSize,phosphor,'left',true,true,cap)
    }
    const tapes:Point[]=[]
    function leader(x:number,y:number,tx:number,ty:number,color:string,width:number,dashed=false){
      g.save()
      g.beginPath();g.rect(0,0,w,h)
      for(const tape of tapes){
        const u=seat?.glass?seat.scale:layout.unit
        g.rect(tape.x-49*u,tape.y-46*u,98*u,112*u)
      }
      g.clip('evenodd')
      if(dashed)g.setLineDash([3,6])
      line(x,y,tx,ty,color,width)
      g.restore()
    }
    const aimP=view.glance||!sight?{x:mid,y:h*.41,back:true}:view.project(position(a).addScaledVector(ahead(a),2000))
    const compass=seat?.glass?layout.headingY:compassStrip(g,a,layout)
    const bar=this.upperBar
    const clockTop=ending?finalClock(g,layout,ending,elapsed,Math.max(compass,Y+16*(layout.compact?.84:ui)),bar?.left):compass
    const top=bar&&bar.left<mid+101?Math.max(clockTop,bar.bottom):clockTop
    if(sight&&!(seat&&view.glance)){
      const x=aimP.x,y=aimP.y
      const {tapeOffset:u}=layout
      // Keep a clear horizontal lane through the nose. Anchor the tapes to
      // the nominal sight height so camera vibration cannot shake the text.
      const iy=(camera===0?.442:.486)*h
      if(!aimP.back&&x>0&&x<w&&y>0&&y<h){
        if(seat?.glass)combinerFlight(g,a,view,seat,x,y)
        else attitude(g,a,view,layout,x,y)
      }
      const target=s.free||masked?null:view.project(position(b))
      if(!view.glance&&!s.free&&!masked&&a.missile==='relay'&&(a.channel>0||a.lock>0)){
        // Draw the actual game focus boundary at the marked avatar's depth.
        // Remain registered during zoom, banking and offset chase cameras.
        const basis=orientation(a),rad=channelWidth('relay'),center=position(a)
        const radius=Math.max(40,r.range)
        const p=center.clone()
        g.save();g.beginPath();g.rect(0,Y+(small?45:69),w,h);g.clip();g.beginPath()
        for(let k=0;k<=80;k++){
          const t=k*tau/80
          p.set(Math.cos(t)*Math.sin(rad),Math.sin(t)*Math.sin(rad),-Math.cos(rad))
          const v=view.project(p.applyQuaternion(basis).multiplyScalar(radius).add(center))
          if(!k||v.back||camera===0&&Math.abs(v.x-mid)<w*.102&&v.y>h*.565)g.moveTo(v.x,v.y)
          else g.lineTo(v.x,v.y)
        }
        g.lineWidth=relay?1.85:1.2;g.setLineDash(relay?[14,6]:[4,10])
        g.strokeStyle=relay?'#94bcffed':'#a4c3ffa8';g.stroke();g.restore()
      }
      const crowded=[view.goal,target,cue?.mark]
      for(const sign of [-1,1]){
        const warn=a.sustained>.36&&a.load>.72&&(a.speedRate< -3||a.speed<145)
        const advice=!warn?'':small?'减小转向':'急转耗速 · 减小转向'
        const tip=watch||a.lowAssist||a.returnTurn||a.returnDive?'':(!this.blind&&handlingHint(a))||advice
        if(seat?.glass){
          tapes.push(combinerReadout(g,a,seat,aimP,sign,slow,clearance,stressed,tip,crowded))
          continue
        }
        const xx=mid+sign*u
        tapes.push({x:xx,y:iy})
        flightTape(g,a,layout,sign,xx,iy,slow,clearance,stressed,tip)
      }
      const col=cue?((cue.pair??[cue.mark]).some(p=>Math.hypot(p.x-x,p.y-y)<9)?'#ffe089':ice):aim&&!s.free?warm:ice
      const noseVisible=!aimP.back&&x>14&&x<w-14&&y>16&&y<h-16
      if(noseVisible){
        if(seat?.glass)combinerNose(g,x,y,col,seat.scale)
        else flightSight(g,x,y,col,layout)
      }
      if(flightPath&&noseVisible&&(a.vx||a.vy||a.vz)){
        const v=position(a).set(a.vx,a.vy,a.vz).normalize()
        const p=view.project(position(a).addScaledVector(v,2000))
        // Merge with the nose symbol when velocity and nose agree.
        const gap=Math.hypot(p.x-x,p.y-y)
        const pedal=a.realistic&&Math.abs(a.pedal)>.08
        if(!p.back&&p.x>20&&p.x<w-20&&p.y>compass+18&&p.y<h-66&&(gap>18||pedal&&gap>10)){
          flightPathMark(g,p.x,p.y,gap<=18)
        }
      }
      if(!view.glance&&!a.manual&&!a.returnTurn&&!a.returnDive&&((!watch&&!touch&&!follow&&!control)||(replay&&a.mouseAim&&view.goal))){
        const dest=view.goal??{x,y,back:false}
        const mx=dest.x,my=dest.y
        const range=Math.hypot(mx-x,my-y)
        if(range>43&&noseVisible){
          const u=(mx-x)/range,v=(my-y)/range
          leader(x+u*24,y+v*24,mx-u*19,my-v*19,'#ebefffa6',1.4,true)
        }
        steering(g,mx,my,range,layout)
      }
      if(a.scoreAge<.13&&!s.free&&noseVisible){
        for(const dx of [-1,1])for(const dy of [-1,1])line(x+dx*13,y+dy*13,x+dx*18,y+dy*18,warm,2.3)
      }
    }
    const hints=t<10&&!watch&&camera!==6&&!touch&&!small&&w>910
    const bounds=(x:number)=>{
      const lane=markerArea(layout,x,this.barHeight,this.upperBar,seat,top)
      const p=this.prompt
      if(!watch&&p&&x>p.left-46&&x<p.right+46)lane.bottom=Math.min(lane.bottom,p.top-38)
      if(hints)lane.bottom=Math.min(lane.bottom,h-46*ui-38)
      lane.bottom=Math.max(lane.top+17,lane.bottom)
      return lane
    }
    const marker=(j:number)=>{
      const unit=s.p[j],p=view.project(position(unit))
      let x=p.x,y=p.y
      const area=bounds(x)
      const visible=!p.back&&x>42&&x<w-42&&y>area.top&&y<area.bottom
      const col=j!==id&&relay&&sight?channelColor:j!==id&&locked&&camera!==2&&camera!==1?warm:j===0?blue:red
      const name=names[j]+(small?'':' · '+fleet[unit.jet].name),dist=r.range<1000?Math.round(r.range)+' m':(r.range/1000).toFixed(2)+' km'
      if(!visible&&j!==id){
        let dx=x-mid,dy=y-h*.5
        if(p.back&&Math.abs(dx)<w*.13){dx=r.right>=0?w:-w;dy=-clamp(r.up)*h}
        const k=Math.min((mid-48)/Math.max(1,Math.abs(dx)),(h*.5-58)/Math.max(1,Math.abs(dy)))
        x=mid+dx*k
        const lane=bounds(x)
        y=edgeMarkerY(x,h*.5+dy*k,w,lane,warning)
        g.save();g.translate(x,y);g.rotate(Math.atan2(dy,dx));g.fillStyle=col
        g.beginPath();g.moveTo(16,0);g.lineTo(-7,10);g.lineTo(-3,0);g.lineTo(-7,-10);g.closePath()
        g.fill();stroke(g,'#0a1426b8',1.3);g.restore()
        rivalReadout(g,x,y+29,0,86,13,dist,unit.life,j===0?blue:red,true)
      }else if(visible){
        const size=camera===2?32:clamp(10+2900/r.range,20,44)
        g.save();g.translate(x,y)
        g.strokeStyle=col;g.lineWidth=2
        for(let k=0;k<4;k++){
          g.rotate(Math.PI/2);g.beginPath();g.moveTo(-size,-size*.49);g.lineTo(-size,-size);g.lineTo(-size*.49,-size)
          stroke(g,col,2,1.5)
        }
        if(j!==id&&relay&&sight&&a.channel>0){
          g.fillStyle='#0f192abf';g.fillRect(-size,-size-8,size*2,4)
          g.fillStyle=channelColor;g.fillRect(-size,-size-8,size*2*a.channel/LINK_TICKS,4)
        }
        if(j!==id&&a.lock>0&&camera!==2&&camera!==1){
          g.lineWidth=locked?2.25:2;g.strokeStyle=locked?warm:'#ffffffe6'
          g.beginPath();g.arc(0,0,size+7,-Math.PI/2,-Math.PI/2+tau*a.lock/m.lock);g.stroke()
        }
        g.restore()
        const title=j!==id&&relay&&sight?signal:locked&&j!==id&&camera!==2&&camera!==1?'目标已锁定':name
        const labels=callout(x,y,size,layout,tapes,[aimP,view.goal,cue?.mark],area.bottom,warning,seat,top)
        const font=layout.dense?12:layout.compact?13:Math.round(14*ui)
        if(labels){
          const {x:tx,y:ty,dir,span,dy}=labels,align=dir>0?'left':'right'
          const v=Math.atan2(ty-y,tx-x)
          leader(x+Math.cos(v)*(size+5),y+Math.sin(v)*(size+5),tx-dir*5,ty,col,1.35)
          label(g,title,tx,ty-dy,font,col,align,false,true,span)
          if(j!==id)rivalReadout(g,tx,ty+dy,dir,span,font,dist,unit.life,j===0?blue:red)
        }else{
          text(title,x,y-size-20,font,col)
          if(j!==id)rivalReadout(g,x,y+size+19,0,Math.min(106,2*x-10,2*(w-x)-10),font,dist,unit.life,j===0?blue:red)
        }
      }
    }
    let alarm=''
    if(incoming&&b.missile==='relay')alarm=b.channel?'天衡来袭  ·  续引中':'天衡来袭  ·  已断开'
    else if(incoming)alarm=missiles[b.missile].name+'来袭'+(a.flareAge<decoySpan?'  ·  干扰中':!watch&&a.flares>0&&!a.flareCD?'   ·   '+(touch?'诱饵':this.keys.flare+' 诱饵'):'')
    else if(hazard)alarm='前方  ·  '+hazard.name
    else if(steep)alarm='下降过快  ·  拉起余量不足'
    else if(a.evadeAge<1.14)alarm=['来袭结束','机动摆脱','干扰后脱险','撞击地形'][a.evadeKind]
    else if(a.returnTurn)alarm=(edge.outside?'越界  ·  ':a.returnDive?'超高  ·  ':'')+(a.returnTurn>0?'自动右转回场':'自动左转回场')
    else if(a.returnDive)alarm='超高  ·  自动压低航迹'
    else if(edge.outside&&!edge.inbound)alarm='已越界  ·  请回场'
    else if(edge.outside||a.y>CEILING)alarm='已交还操控  ·  请继续回场'
    else if(a.lowAssist)alarm='低空辅助  ·  拉起'
    else if(low)alarm='高度过低'
    else if(s.collision&&s.tick-s.collision.tick<1.15*HZ)
      alarm=partName[s.collision.parts[id]]+'碰撞 · 机况 −'+s.collision.loss[id]
    else if(slow){
      if(a.stall>.32)alarm=a.mouseAim&&!watch?'失速  ·  下移指向圈，加油门':'失速  ·  松杆加油门'
      else if(a.realistic&&Math.abs(a.alpha)>.25)alarm='迎角过大  ·  放松操纵'
      else if(a.speedRate>3)alarm='低速  ·  正在恢复'
      else alarm=a.load>.55?'低速  ·  放缓转弯':'低速  ·  加油门'
    }
    else if(a.y+3*a.vy>CEILING)alarm='接近高度上限  ·  '+CEILING+' m'
    else if(edge.urgent)alarm='即将越界  ·  '+(edge.turn>0?'建议右转':edge.turn<0?'建议左转':'请转向')
    else if(a.drain)alarm='脉冲命中  ·  加力暂停'
    else if(a.overheat)alarm='流光过热  ·  冷却中'
    else if(a.hitAge<(a.realistic?1.55:.83)){
      if(a.realistic&&a[a.hitPart]>=.22&&a.hitAge<1.15)alarm=statusLine(a,a.hitPart)
      else if(!a.realistic&&a[a.hitPart]>=.13)alarm=(a.hitPart==='engine'?'机身':partName[a.hitPart])+'受损'
    }
    // Keep terrain and flight warnings legible while the other pilot's
    // progress is building. Text also distinguishes the two amber states.
    const preparing=!alarm&&(alert.stage==='building'||alert.stage==='locked')
    if(preparing)alarm=alert.stage==='locked'?'本机已被锁定':'对方正在锁定本机'
    const ay=Math.max(Math.round(h*(small?.245:.196)),top+22)
    const warning=alarm?{y:ay+(incoming?12:0),half:incoming?172:preparing?94:Math.min(165,18+alarm.length*(small?7:8*ui)),height:incoming?28:18}:undefined
    if(!s.free){
      if(!masked){
        g.save()
        if(sight||!watch)g.globalAlpha=.28+.72*s.clarity
        marker(1-id)
        g.restore()
      }
      if(camera===2)marker(id)
    }
    if(cue)drawLead(g,cue,small)
    if(masked&&!alarm){
      const status=a.clouded?'云中视距不足':last?'失去视野':'未发现对手'
      const y=top+(small?18:23)
      const age=last?'  ·  '+last.age.toFixed(1)+' 秒':''
      text(status+age,mid,y,small?12:14,'#ffd9a4')
      text('对手机况  '+Math.round(b.life)+'%',mid,y+(small?16:20),small?11:13,ice)
    }
    if(alarm){
      if(preparing){
        const tint=alert.stage==='locked'?'#ff975a':warm
        box(mid-94,ay-15,188,31,'#291905d9')
        box(mid-94,ay+14,188,3,'#ffdc8c38')
        box(mid-94,ay+14,188*alert.amount,3,tint)
      }else if(incoming){
        const pulse=.62+.18*alert.amount+.1*Math.cos(t*12)
        box(mid-113,ay-15,226,31,'rgba(156,29,14,'+pulse+')')
        const inset=118+(1-alert.amount)*Math.min(w*.052,54)
        for(const side of [-1,1]){
          const x=mid+side*inset
          line(x+side*7,ay-8,x,ay,red,3);line(x,ay,x+side*7,ay+8,red,3)
        }
        box(mid-113,ay+16,226,24,'#051625ae')
        text('来袭距离',mid-101,ay+28,12,ice,'left')
        text(b.nearest<0?'—':Math.round(b.nearest)+' m',mid+101,ay+28,14,ice,'right',true)
      }
      if(incoming||preparing)text(alarm,mid,ay,small?13:16,incoming?'#fff':warm)
      else alertCaption(g,alarm,mid,ay,small?13:Math.round(16*ui),a.evadeAge<1.14?blue:amber)
    }
    if(!s.free&&a.diverted&&a.recycle>0&&s.tick-a.exitFrame<HZ&&a.scoreAge>.55&&!tiny){
      text('未命中',mid,h*(seat?.glass?.30:.755),15,ice)
    }
    if(!s.free&&a.scoreAge<.5&&!tiny){
      const combo=a.missile==='twin'&&a.waveHits===2&&a.scoreKind>=2
      const msg=combo?'双中 · 冷却 −1.5s':a.splashAge<=a.scoreAge?'近炸命中':a.scoreKind===3?'重创':a.scoreKind===2?'导弹命中':'命中'
      const ay=h*(seat?.glass?.30:.755)
      g.globalAlpha=clamp(2-a.scoreAge*4,0,1)
      text(msg,mid,ay,a.scoreKind>1?21:16,warm)
      const edge=combo?94:msg.length>2?50:31
      line(mid-edge-16,ay,mid-edge,ay,warm);line(mid+edge,ay,mid+edge+16,ay,warm)
      g.globalAlpha=1
    }
    const usable=touch||watch&&w<740?layout.bottom:h
    const monitor=(which:'nav'|'systems')=>seat&&(
      visibleMonitor(which,view.cockpit.matrix,seat.focal,w,h,usable)??
      (w>=470&&h>=510&&!touch?view.cockpit.displays.repeat(g,which,layout):undefined))
    const nav=monitor('nav'),systems=monitor('systems')
    if(!nav)this.radar.draw(g,s,id,history,layout,masked,view.relief)
    const notice=boundaryLabel(edge)
    if(notice){
      const color=edge.urgent?'#ff925d':amber
      const y=nav?(nav.bottom+64*ui>layout.bottom?nav.top-52*ui:layout.bottom-18*ui):layout.ry-layout.radius-36
      const width=Math.min(w-2*pad,small?183:218)
      // In a short cockpit the old corner position overlaps the throttle.
      // Narrow portraits also need to clear the replay controls above it.
      let yy=y
      if(layout.dense&&(y<h*.63||tiny&&seat&&!view.glance)){
        const rows=2+Number(handling&&!tiny)+Number(!!fps)+Number(!sight||!!seat&&view.glance)
        const bar=this.upperBar
        yy=Math.max(Y+row*rows+10,bar&&bar.left<pad+width?bar.bottom+22:0)
      }
      box(pad,yy-14,width,28,'#081323df')
      box(pad,yy-14,3,28,color)
      label(g,notice,pad+width/2,yy,small?12:14,color,'center',false,false,width-12)
    }
    conditionHud(g,this.blind?{...a,jet:'falcon'}:a,layout,s.free,masked?null:r.range,preview,systems,this.blind)
    if(hints)keyHints(g,layout,t,s.free,this.keys,gamepad,a.manual)
  }
}

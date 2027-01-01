import {drawSky} from './skyView.ts'
import {fleet,jetName} from './fleet.ts'
import {handlingHint} from './flight.ts'
import {lowSpeed} from './e2/instruments.ts'
import {courtCaption} from './contestRules.ts'
import {damageNotice,partName,statusLine} from './damage.ts'
import {guns,missiles,channelWidth,LINK_TICKS} from './catalog.ts'
import {isE6,missiles as trialMissiles} from './e6/weapons.ts'
import {arenas} from './venues.ts'
import {closingTime,finalClock,hitCaption,hitReticle,rivalReadout,stageText,type CaptionObstacle} from './duelHud.ts'
import {isE7} from './e7/revision.ts'
import {boundaryLabel,boundaryState} from './boundary.ts'
import {finalDamage,finishingHit} from './hitFeedback.ts'
import {Radar} from './radar.ts'
import {drawTurnPlot} from './turnPlot.ts'
import type {TurnTrace} from './energyTour.ts'
import {drawIncoming} from './threatHud.ts'
import {warningBand} from './warning.ts'
import {loadVision,drawLoadVision} from './loadVision.ts'
import {keyHints,alertCaption,turnCostHint} from './flightHints.ts'
import {conditionHud} from './conditionHud.ts'
import {visibleMonitor} from './cabinDimensions.ts'
import {conciseHud,label,hudLayout,phosphor,pale,white,amber,stroke,type ThumbArea} from './hudCanvas.ts'
import {callout,edgeMarkerY,markerArea,type Point} from './flightLabels.ts'
import {compassStrip,attitude,flightTape,flightSight,flightPathMark,sightScale,steering} from './flightInstruments.ts'
import {seatLayout,combinerFlight,combinerReadout,combinerNose} from './combinerHud.ts'
import {ahead,clamp,orientation,position,relative,inZone,toDeg,HZ,LIMIT,CEILING,type Match,type Slot} from './core.ts'
import {inSight,lastContact,sightRange} from './sight.ts'
import {cockpitIndicators,type CockpitIndicators} from './cockpitAlerts.ts'
import {type View,views} from './view.ts'
import {drawMap} from './mapHud.ts'
import {stickGauge,turnHint} from './mouseHud.ts'
import {drawLead,leadCue} from './lead.ts'
import type {Keymap} from './bindings.ts'
import {reviewLayers,hasOverlay} from './reviewInterface.ts'
export {markerLabel} from './flightLabels.ts'
export function clock(t:number){
  const sec=Math.max(0,Math.floor(t/HZ))
  return Math.floor(sec/60).toString().padStart(2,'0')+':'+(sec%60).toString().padStart(2,'0')
}
const blue='#adc8ff',red='#ff805d',ice='#fafaff',warm='#ffcf65',dark='#0c142199'
const tau=2*Math.PI
const pilotLayers=reviewLayers()
export class Hud {
  review=reviewLayers()
  blind=false
  eventLabel?:string
  mouseStick?:[number,number]
  pendingTurn=false
  gEffects=false
  energy=false
  turnTrace?:TurnTrace
  ctx:CanvasRenderingContext2D
  private radar=new Radar()
  barHeight=0
  upperBar?:Pick<DOMRect,'left'|'bottom'>
  prompt?:Pick<DOMRect,'left'|'right'|'top'>
  thumbArea?:ThumbArea
  keys:Keymap
  constructor(c:HTMLCanvasElement,keys:Keymap){this.ctx=c.getContext('2d')!;this.keys=keys}
  resize(){
    const d=Math.min(window.devicePixelRatio,1.5),c=this.ctx.canvas
    c.width=innerWidth*d;c.height=innerHeight*d;this.ctx.setTransform(d,0,0,d,0,0)
  }
  draw(s:Match,view:View,id:Slot,camera:number,names:string[],watch:boolean,replay:boolean,hidden:boolean,history:Match[],fps:number,touch:boolean,control='',preview=s.p[id].gunAssist,flightPath=false,handling=false,gesture='',indicators?:CockpitIndicators,gamepad=false,comparison?:string){
    const g=this.ctx,w=view.width,h=view.height,mid=w/2,small=w<820||h<500,tiny=w<540
    g.clearRect(0,0,w,h)
    const layers=watch||replay?this.review:pilotLayers
    if(hidden||layers!==pilotLayers&&!hasOverlay(layers))return
    const a=s.p[id],b=s.p[1-id],t=s.tick/HZ
    const layout=hudLayout(w,h,watch,touch,this.upperBar?0:this.barHeight,touch?this.thumbArea:undefined)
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
    if(layers.alerts&&a.hitAge<.35){
      const grad=g.createRadialGradient(mid,h*.5,h*.23,mid,h*.5,w*.59)
      const strength=(a.impact===2?.57:.32)*(1-a.hitAge/.35)
      grad.addColorStop(0,'#ff250000');grad.addColorStop(1,'rgba(255,55,16,'+strength+')')
      g.fillStyle=grad;g.fillRect(0,0,w,h)
    }
    const wash=g.createLinearGradient(0,0,0,h)
    wash.addColorStop(0,'#00152a8a');wash.addColorStop(.15,'#00152a00');wash.addColorStop(.78,'#00152a00')
    if(!seat)wash.addColorStop(1,'#00152a66')
    g.fillStyle=wash;g.fillRect(0,0,w,h)
    const stress=this.gEffects&&!watch&&!replay&&!this.blind&&a.realistic&&(camera===0||camera===6)?
      loadVision(history,s.tick,id):undefined
    if(stress)drawLoadVision(g,w,h,stress)
    const strain=stress&&Math.max(stress.red,stress.dark)>.075?(stress.red>stress.dark?-1:1):0
    const Y=layout.headingY
    if(layers.match&&s.winner!==null&&s.p.some(q=>!q.life)){
      const hit=layers.hit?finishingHit(s):undefined
      const won=s.winner===2?'双方出局':watch?(s.winner===0?'蓝方':'红方')+'获胜':
        s.winner===id?(s.reason==='战机被击毁'?'目标击毁':'胜利'):a.crashed?'战机坠毁':'战机损毁'
      const c=s.winner===id?warm:ice
      text(won,mid,h*.218,Math.round(31*ui),c)
      line(mid-68,h*.218+26,mid+68,h*.218+26,c,2)
      const reason=hit?(s.winner?'蓝方':'红方')+finalDamage(hit):s.reason
      text(clock(s.tick)+'   /   '+reason,mid,h*.218+47,13,ice)
      return
    }
    if(view.map){
      drawMap(g,s,history,view.map,id,names,replay,clock(s.free?s.tick:(s.court?.end??LIMIT)-s.tick+59),fps,layers)
      if(layers.hit&&!s.free)hitCaption(g,layout,s,id,{barHeight:this.barHeight})
      return
    }
    const trial=isE6(a),m=(trial?trialMissiles:missiles)[a.missile]
    const masked=!s.free&&camera!==2&&!(view.rivalVisible??inSight(a,b))
    const last=masked?lastContact(s,id):null
    const r=relative(a,masked?last??a:b),aim=!masked&&inZone(a,b)
    const locked=!masked&&a.lock===m.lock
    const relay=a.missile==='relay'&&a.flight>0
    const signal=a.channel===LINK_TICKS?'续引中':a.channel?conciseHud?'续引减弱':'返回蓝框':'失联直飞'
    const channelColor=!a.channel?red:a.channel<LINK_TICKS?warm:'#a1bdff'
    const {alert,incoming,clearance,hazard,steep,low,stressed}=indicators??cockpitIndicators(s,id)
    const edge=boundaryState(a)
    const cue=layers.aim&&preview&&!s.free&&!masked?leadCue(a,b,view,camera,watch):undefined
    // The midpoint of a pod-only pair is a drawing anchor, not an aim point.
    const aimPoints=cue&&!cue.podOnly?[cue.mark]:[]
    if(cue?.pair)aimPoints.push(...cue.pair)
    const slow=lowSpeed(a)
    const tag=replay?'回放':watch?'观战':control||(a.manual?'专家操控':s.free?'自由飞行':'对战')
    const pad=layout.pad
    const elapsed=clock(s.free?s.tick:(s.court?.end??LIMIT)-s.tick+59)
    const leftSize=layout.compact?12:14*ui
    const mode=s.court?this.eventLabel?this.eventLabel+(s.court.end>LIMIT?' 加时':''):(s.court.end>LIMIT?'加时':'试赛')+' / '+tag:
      handling?tag+' / '+(a.realistic?'拟真':'经典'):tag
    const ending=layers.match&&closingTime(s)
    if(layers.match&&!ending&&!this.blind)text(elapsed,pad,Y,layout.compact?18:23*ui,white,'left',true)
    if(layers.match&&(ending||this.blind))label(g,mode,pad,Y,leftSize,phosphor,'left',false,true,mid-55)
    else if(layers.match&&!tiny){
      const xx=pad+(layout.compact?64:81*ui)
      line(xx,Y-8,xx,Y+8,phosphor,2)
      label(g,mode,xx+11,Y,leftSize,phosphor,'left',false,true,mid-xx-w*.18-12)
    }
    const row=layout.compact?18:23*ui
    const cap=tiny?mid-54:w*.28
    const detail=s.free?arenas[a.map].name+(tiny?'':'  /  '+(camera!==0?views[camera]:this.blind?conciseHud?'盲飞':'盲飞 · Esc 猜机型':jetName(a.jet))):
      (watch?names[id]+'  /  ':tiny?'':arenas[a.map].name+'  /  ')+views[camera]
    if(layers.match)label(g,tiny&&control?control:detail,pad,Y+row,leftSize-1,pale,'left',false,true,cap)
    // One vertical stack. In particular, pair view puts speed/height here too.
    let infoLine=layers.match?2:0
    const ruling=layers.match&&s.court?courtCaption(s):''
    if(ruling)label(g,ruling,pad,Y+row*infoLine++,leftSize-1,amber,'left',false,true,cap)
    if(layers.match&&comparison){
      const u=layout.compact?1:ui,width=Math.min((this.turnTrace?292:216)*u,mid-pad-15)
      const lines=comparison.split('\n')
      if(width>0)for(const [i,line] of lines.entries()){
        const y=Y+row*infoLine++
        g.fillStyle='#071622b5';g.fillRect(pad,y-10*u,width,20*u)
        g.fillStyle=i?'#ffbb76':'#98e1f4';g.fillRect(pad,y-10*u,2*u,20*u)
        label(g,line,pad+8*u,y,13*u,i?'#ffe0bb':white,'left',false,false,Math.max(1,width-14*u))
      }
    }else if(layers.match&&handling&&!tiny){
      const cue=t<1?'平飞':t<1.5?'鼠标向右':t<5?'反向左拉':t<7?'微调':t<11.5?'右翻滚':
        t<12.5?'拉起':t<16?'回正':t<17.5?'鼠标向右':'鼠标下压'
      const deg=Math.round(-a.bank*toDeg)
      const course=Math.round(Math.atan2(a.vx,-a.vz)*toDeg+360)%360
      const bank=deg===0?'平翼':Math.abs(deg)===180?'倒飞 180°':(deg>0?'右倾 ':'左倾 ')+Math.abs(deg)+'°'
      text((gesture||cue)+'   /   '+bank+'   /   航迹 '+String(course).padStart(3,'0')+'°',pad,Y+row*infoLine++,13,blue,'left')
    }
    if(layers.match&&fps)text(fps+' FPS',pad,Y+row*infoLine++,12,blue,'left',true)
    const sight=camera===0||camera===3||camera===6
    if(layers.flight&&(!sight||seat&&view.glance)){
      const flight=Math.round(a.speed*3.6)+' km/h   /   '+Math.round(a.y)+' m'
      label(g,flight,pad,Y+row*infoLine++,leftSize,phosphor,'left',true,true,cap)
    }
    const outbound=layers.hit&&!s.free?stageText(s,id):''
    if(outbound&&!layout.dense){
      const y=Y+row*infoLine+6*ui
      const width=Math.min(cap,144*ui)
      const dim=!a.flight&&!a.salvo
      box(pad,y-10*ui,width,20*ui,'#071622ad')
      box(pad,y-10*ui,2*ui,20*ui,dim?'#9caeb6':'#f4bf81')
      label(g,outbound,pad+9*ui,y,leftSize-1,dim?pale:'#ffdbac','left',false,true,width-12)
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
    const showSight=sight&&(!view.glance||!watch&&view.pilotSight)
    const aimP=showSight?view.project(position(a).addScaledVector(ahead(a),2000)):{x:mid,y:h*.41,back:true}
    const pip=sightScale(layout)
    const target=s.free||masked?null:view.project(position(b))
    const crowdedSight=(isE7(a)||!!s.court)&&layers.aim&&target&&!target.back&&!aimP.back&&showSight&&
      Math.hypot(target.x-aimP.x,target.y-aimP.y)<22*pip
    const compass=seat?.glass||!layers.flight?layout.headingY:compassStrip(g,a,layout)
    const bar=this.upperBar
    const clockTop=ending?finalClock(g,layout,ending,elapsed,Math.max(compass,Y+16*(layout.compact?.84:ui)),bar?.left,(s.court?.end??LIMIT)>LIMIT):compass
    const top=bar&&bar.left<mid+101?Math.max(clockTop,bar.bottom):clockTop
    if((layers.flight||layers.aim)&&sight){
      const instruments=layers.flight&&!(seat&&view.glance)
      const x=aimP.x,y=aimP.y
      const {tapeOffset:u}=layout
      // Keep a clear horizontal lane through the nose. Anchor the tapes to
      // the nominal sight height so camera vibration cannot shake the text.
      const iy=(camera===0?.442:.486)*h
      if(instruments&&!view.glance&&!aimP.back&&x>0&&x<w&&y>0&&y<h){
        if(seat?.glass)combinerFlight(g,a,view,seat,x,y)
        else attitude(g,a,view,layout,x,y)
      }
      if(layers.aim&&!view.glance&&!s.free&&!masked&&a.missile==='relay'&&(a.channel>0||a.lock>0)){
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
      const crowded=[view.goal,target,...aimPoints]
      // The frozen flight module also supplies a low-speed coaching line.
      // Keep the speed tape's warning colour in both views without that text.
      const hint=watch||this.blind?'':handlingHint(a)
      const coach=this.energy&&!watch&&!this.blind&&!s.court&&!slow&&!hazard&&strain>=0
      const tip=hint.startsWith('低速')?'':coach?turnCostHint(a,hint):hint
      if(instruments)for(const sign of [-1,1]){
        if(seat?.glass){
          tapes.push(combinerReadout(g,a,seat,aimP,sign,slow,clearance,stressed,tip,crowded,strain))
          continue
        }
        const xx=mid+sign*u
        tapes.push({x:xx,y:iy})
        flightTape(g,a,layout,sign,xx,iy,slow,clearance,stressed,tip,strain)
      }
      const col=cue?(aimPoints.some(p=>Math.hypot(p.x-x,p.y-y)<9)?'#ffe089':ice):aim&&!s.free?warm:ice
      const noseVisible=layers.aim&&!aimP.back&&x>14&&x<w-14&&y>16&&y<h-16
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
          flightPathMark(g,p.x,p.y,gap<=26*pip)
        }
      }
      if(view.sky&&layers.aim&&!view.glance&&!a.manual&&!watch&&!touch&&!control)drawSky(g,view.sky,aimP,layout)
      else if(layers.aim&&!view.glance&&!a.manual&&!a.returnTurn&&!a.returnDive&&((!watch&&!touch&&(!control||this.pendingTurn))||(replay&&a.mouseAim&&view.goal))){
        const dest=view.goal??{x,y,back:false}
        const mx=dest.x,my=dest.y
        const range=Math.hypot(mx-x,my-y)
        if(range>46*pip&&noseVisible){
          const u=(mx-x)/range,v=(my-y)/range
          leader(x+u*24*pip,y+v*24*pip,mx-u*16*pip,my-v*16*pip,'#ebefff96',1.05,true)
        }
        steering(g,mx,my,layout)
        if(!watch&&view.goal?.turn!==undefined)turnHint(g,view.goal.turn,mx,my,layout)
      }
      if(layers.hit&&a.scoreAge<.35&&!s.free&&noseVisible){
        if(isE7(a))hitReticle(g,layout,s,id,x,y)
        else if(a.scoreAge<.18)for(const dx of [-1,1])for(const dy of [-1,1])
          line(x+dx*9*pip,y+dy*9*pip,x+dx*14*pip,y+dy*14*pip,warm,2)
      }
    }
    const hints=!conciseHud&&t<10&&!watch&&camera!==6&&!touch&&!small&&w>910
    const bounds=(x:number)=>{
      const lane=markerArea(layout,x,this.barHeight,this.upperBar,seat,top)
      const p=this.prompt
      if(!watch&&p&&x>p.left-46&&x<p.right+46)lane.bottom=Math.min(lane.bottom,p.top-38)
      if(hints)lane.bottom=Math.min(lane.bottom,h-46*ui-38)
      lane.bottom=Math.max(lane.top+17,lane.bottom)
      return lane
    }
    const avoidHit:CaptionObstacle[]|undefined=trial&&touch&&layout.dense&&s.strikes?.[id]?
      [{x:aimP.x,y:aimP.y,half:35,height:35},...tapes.map(p=>({...p,half:45,height:45}))]:undefined
    const marker=(j:number)=>{
      const unit=s.p[j],p=view.project(position(unit))
      let x=p.x,y=p.y
      const area=bounds(x)
      const visible=!p.back&&x>42&&x<w-42&&y>area.top&&y<area.bottom
      const col=j!==id&&relay&&sight?channelColor:j!==id&&locked&&camera!==2&&camera!==1?warm:j===0?blue:red
      const name=names[j]+(small?'':' · '+fleet[unit.jet].name),dist=r.range<1000?Math.round(r.range)+' m':(r.range/1000).toFixed(2)+' km'
      const showData=j!==id&&(layers.distance||layers.health)
      function readout(x:number,y:number,dir:number,span:number,font:number,edge=false){
        if(showData)rivalReadout(g,x,y,dir,span,font,layers.distance?dist:'',layers.health?unit.life:null,j===0?blue:red,edge)
      }
      if(!visible&&j!==id){
        if(!layers.edge)return
        let dx=x-mid,dy=y-h*.5
        if(p.back&&Math.abs(dx)<w*.13){dx=r.right>=0?w:-w;dy=-clamp(r.up)*h}
        const k=Math.min((mid-48)/Math.max(1,Math.abs(dx)),(h*.5-58)/Math.max(1,Math.abs(dy)))
        x=mid+dx*k
        const lane=bounds(x)
        y=edgeMarkerY(x,h*.5+dy*k,w,lane,warning)
        g.save();g.translate(x,y);g.rotate(Math.atan2(dy,dx));g.fillStyle=col
        g.beginPath();g.moveTo(16,0);g.lineTo(-7,10);g.lineTo(-3,0);g.lineTo(-7,-10);g.closePath()
        g.fill();stroke(g,'#0a1426b8',1.3);g.restore()
        readout(x,y+29,0,86,13,true)
      }else if(visible){
        const size=camera===2?32:clamp(10+2900/r.range,20,44)
        avoidHit?.push({x,y,half:size+9,height:size+9})
        g.save();g.translate(x,y)
        const merged=crowdedSight&&j!==id
        if(layers.frame){
          for(let k=0;k<4;k++){
            g.rotate(Math.PI/2);g.beginPath();g.moveTo(-size,-size*.49);g.lineTo(-size,-size);g.lineTo(-size*.49,-size)
            stroke(g,col,1.6,1.4)
          }
        }
        if(layers.frame&&j!==id&&relay&&sight&&a.channel>0){
          g.fillStyle='#0f192abf';g.fillRect(-size,-size-8,size*2,4)
          g.fillStyle=channelColor;g.fillRect(-size,-size-8,size*2*a.channel/LINK_TICKS,4)
        }
        if(layers.frame&&j!==id&&a.lock>0&&camera!==2&&camera!==1){
          g.lineWidth=locked?1.65:1.35;g.strokeStyle=locked?warm:'#ffffffe6'
          g.beginPath()
          if(merged){
            const radius=size+5
            for(const side of [0,Math.PI]){
              const sweep=.35*a.lock/m.lock
              g.arc(0,0,radius,side-sweep,side+sweep)
              stroke(g,locked?warm:ice,1.45,1.25)
              g.beginPath()
            }
          }else{g.arc(0,0,size+5,-Math.PI/2,-Math.PI/2+tau*a.lock/m.lock);g.stroke()}
        }
        g.restore()
        if(!layers.name&&!showData)return
        const title=!layers.alerts?name:j!==id&&relay&&sight?signal:locked&&j!==id&&camera!==2&&camera!==1?'目标已锁定':name
        // A distant observer can see the whole foreground jet under one
        // range badge. Move the readout aside, never the target frame.
        const avoid=camera===8?[view.project(position(a))]:layers.aim?[aimP,view.goal,...aimPoints]:[]
        const labels=callout(x,y,size,layout,tapes,avoid,area.bottom,warning,seat,top)
        const font=layout.dense?12:layout.compact?13:Math.round(14*ui)
        if(labels){
          const {x:tx,y:ty,dir,span,dy}=labels,align=dir>0?'left':'right'
          avoidHit?.push({x:tx+dir*span/2,y:ty,half:span/2+4,height:dy+13})
          const v=Math.atan2(ty-y,tx-x)
          if(!merged)leader(x+Math.cos(v)*(size+5),y+Math.sin(v)*(size+5),tx-dir*5,ty,col,1.35)
          if(layers.name)label(g,title,tx,ty-(showData?dy:0),font,col,align,false,true,span)
          readout(tx,ty+(layers.name?dy:0),dir,span,font)
        }else{
          avoidHit?.push({x,y,half:56,height:size+32})
          if(layers.name)text(title,x,y-size-20,font,col)
          readout(x,y+size+19,0,Math.min(106,2*x-10,2*(w-x)-10),font)
        }
      }
    }
    let alarm=''
    const threat=incoming&&layers.alerts?alert.threat:undefined
    if(incoming){
      const card=threat?.piece.card??b.missile
      const mixed=trial&&threat&&threat.count>1&&s.projectiles.some(p=>
        p.kind==='chaser'&&p.owner!==id&&!p.passed&&p.card!==card)
      alarm=missiles[card].name+(mixed?'等来袭':'来袭')+(threat&&threat.count>1?' ×'+threat.count:'')
    }
    else if(hazard)alarm='前方  ·  '+hazard.name
    else if(steep)alarm='下降过快'
    else if(a.returnTurn)alarm=(edge.outside?'越界  ·  ':a.returnDive?'超高  ·  ':'')+(a.returnTurn>0?'自动右转回场':'自动左转回场')
    else if(a.returnDive)alarm='超高  ·  自动压低航迹'
    else if(edge.outside&&!edge.inbound)alarm=conciseHud?'已越界':'已越界  ·  请回场'
    else if(edge.outside||a.y>CEILING)alarm=conciseHud?'已交还操控':'已交还操控  ·  请继续回场'
    else if(a.lowAssist)alarm=conciseHud?'低空辅助介入':'低空辅助  ·  拉起'
    else if(low)alarm='高度过低'
    else if(s.collision&&s.tick-s.collision.tick<1.15*HZ)
      alarm=partName[s.collision.parts[id]]+'碰撞'
    else if(slow&&a.stall>.32)alarm='失速'
    else if(slow&&a.realistic&&Math.abs(a.alpha)>.25)alarm='迎角过大'
    else if(a.y+3*a.vy>CEILING)alarm='接近高度上限  ·  '+CEILING+' m'
    else if(edge.urgent)alarm='即将越界'
    else if(a.drain)alarm='脉冲命中  ·  加力暂停'
    else if(a.hitAge<(a.realistic?1.55:.83)){
      if(a.realistic&&a[a.hitPart]>=damageNotice&&a.hitAge<1.15)alarm=statusLine(a,a.hitPart)
      else if(!a.realistic&&a[a.hitPart]>=.13)alarm=(a.hitPart==='engine'?'机身':partName[a.hitPart])+'受损'
    }
    // Keep terrain and flight warnings legible while the other pilot's
    // progress is building. Text also distinguishes the two amber states.
    const preparing=!alarm&&(alert.stage==='building'||alert.stage==='locked')
    if(preparing)alarm=alert.stage==='locked'?'本机已被锁定':'对方正在锁定本机'
    else if(!alarm&&a.overheat)alarm=guns[a.gun].name+'过热  ·  冷却中'
    if(!layers.alerts)alarm=''
    const ay=Math.max(Math.round(h*(small?.245:.196)),top+22)
    const warning=alarm?{y:ay,half:incoming?127:preparing?94:Math.min(165,18+alarm.length*(small?7:8*ui)),height:18}:undefined
    if(warning)avoidHit?.push({x:mid,...warning})
    if(threat&&camera!==15){
      drawIncoming(g,view,a,threat,aimP,sight,gamepad?'L3+R3':touch?'点按':this.keys.flare,watch||replay,s)
    }
    if(!s.free){
      if(!masked){
        g.save()
        if(sight||!watch)g.globalAlpha=.28+.72*s.clarity
        marker(1-id)
        g.restore()
      }
      if(camera===2)marker(id)
    }
    // Crossing the nose should never toggle the lead box or the pod dots.
    if(cue)drawLead(g,cue,small)
    if(layers.alerts&&masked&&!alarm){
      const terrain=last&&(watch||replay)&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<sightRange-200
      const status=a.clouded?'云中视距不足':terrain?'地形遮挡':last?'失去视野':'未发现对手'
      const y=top+(small?18:23)
      const age=last?'  ·  '+last.age.toFixed(1)+' 秒':''
      text(status+age,mid,y,small?12:14,'#ffd9a4')
      if(layers.health)text('对手机况  '+Math.round(b.life)+'%',mid,y+(small?16:20),small?11:13,ice)
    }
    if(alarm){
      if(preparing){
        const tint=alert.stage==='locked'?'#ff975a':warm
        box(mid-94,ay-15,188,31,'#291905d9')
        box(mid-94,ay+14,188,3,'#ffdc8c38')
        box(mid-94,ay+14,188*alert.amount,3,tint)
      }else if(incoming){
        const phase=threat&&warningBand(threat.time,threat.piece.card,a,s.tick-threat.piece.born)
        const tint=phase==='turn'||phase==='far'?warm:'#ff8261'
        const span=small?90:110
        box(mid-span,ay-15,span*2,30,'#121921d9')
        box(mid-span,ay+13,span*2,2,'#ffffff35')
        box(mid-span,ay+13,2*span*alert.amount,2,tint)
        text(alarm,mid-span+10,ay,small?12:15,tint,'left')
        const distance=threat?.range??b.nearest
        text(distance<0?'—':Math.round(distance)+' m',mid+span-10,ay,small?12:15,ice,'right',true)
      }
      if(preparing)text(alarm,mid,ay,small?13:16,warm)
      else if(!incoming)alertCaption(g,alarm,mid,ay,small?13:Math.round(16*ui),amber)
    }
    if(layers.hit&&!s.free)hitCaption(g,layout,s,id,{
      cockpit:!!seat,glass:seat?.glass,barHeight:bar?0:this.barHeight,barLeft:bar?.left,avoid:avoidHit,
      top:warning?warning.y+warning.height:masked&&layers.alerts?top+45:top
    })
    const usable=touch||watch&&w<740?layout.bottom:h
    const monitor=(which:'nav'|'systems')=>seat&&(
      visibleMonitor(which,view.cockpit.matrix,seat.focal,w,h,usable)??
      (w>=470&&h>=510&&!touch?view.cockpit.displays.repeat(g,which,layout):undefined))
    const nav=layers.radar?monitor('nav'):undefined,systems=layers.status?monitor('systems'):undefined
    if(layers.radar&&!nav){
      if(this.turnTrace&&s.free&&replay)drawTurnPlot(g,layout,this.turnTrace,s.tick)
      else this.radar.draw(g,s,id,history,layout,masked,view.relief)
    }
    const notice=layers.alerts&&boundaryLabel(edge)
    if(notice){
      const color=edge.urgent?'#ff925d':amber
      const y=nav?(nav.bottom+64*ui>layout.bottom?nav.top-52*ui:layout.bottom-18*ui):layout.ry-layout.radius-36
      const width=Math.min(w-2*pad,small?183:218)
      // In a short cockpit the old corner position overlaps the throttle.
      // Narrow portraits also need to clear the replay controls above it.
      let yy=y
      if(layout.dense&&(y<h*.63||tiny&&seat&&!view.glance)){
        const bar=this.upperBar
        yy=Math.max(Y+row*infoLine+10,bar&&bar.left<pad+width?bar.bottom+22:0)
      }
      box(pad,yy-14,width,28,'#081323df')
      box(pad,yy-14,3,28,color)
      label(g,notice,pad+width/2,yy,small?12:14,color,'center',false,false,width-12)
    }
    if(layers.status)conditionHud(g,this.blind?{...a,jet:'falcon'}:a,layout,s.free,masked?null:r.range,preview,systems,this.blind,watch||replay||touch?undefined:gamepad?{...this.keys,cycleStore:'X',swapPod:'←'}:this.keys)
    if(hints)keyHints(g,layout,t,s.free,this.keys,gamepad,a.manual,trial&&a.gun==='laser')
    if(this.mouseStick&&!watch&&!touch&&!gamepad&&layers.aim&&sight)
      stickGauge(g,this.mouseStick,this.keys.centerAim,layout,camera===6)
  }
}

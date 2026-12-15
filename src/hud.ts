import {fleet,jetName,type Airframe} from './fleet.ts'
import {EASE_LIMIT,handlingHint,liftLimit,lowSpeed} from './flight.ts'
import {iconPaths} from './planform.ts'
import {damageFocus,partName,statusLine,worstPart} from './damage.ts'
import {arenas,guns,missiles,channelWidth,rangeStatus,LINK_TICKS,CHARGE_TICKS} from './catalog.ts'
import {ahead,clamp,orientation,position,relative,inZone,toDeg,HZ,LIMIT,CEILING,type Match,type Slot} from './core.ts'
import {inSight,lastContact,memorySeconds} from './sight.ts'
import {cockpitIndicators,type CockpitIndicators} from './cockpitAlerts.ts'
import {type View,views} from './view.ts'
import {mapRadius,ValleyChart} from './contours.ts'
import {drawMap} from './mapHud.ts'
import {boundaryLabel,boundaryState,drawBoundaryChart} from './boundary.ts'
import {drawLead,leadCue} from './lead.ts'
import {decoySpan} from './projectiles.ts'
import type {Keymap} from './bindings.ts'
export function clock(t:number){
  const sec=Math.max(0,Math.floor(t/HZ))
  return Math.floor(sec/60).toString().padStart(2,'0')+':'+(sec%60).toString().padStart(2,'0')
}
const blue='#78e9ff',red='#ff805d',ice='#dcfbff',warm='#ffcf65',dark='#00172d99'
const tau=2*Math.PI
type Instrument={x:number,y:number}
// Keep the box on the aircraft. When either text row crosses a tape,
// group name and distance on the inboard side with one short leader.
export function markerLabel(x:number,y:number,size:number,width:number,tapes:Instrument[]){
  const dir=x<width/2?1:-1
  const tape=tapes.find(p=>Math.abs(x-p.x)<128&&Math.abs(y-p.y)<size+116)
  if(!tape)return
  const anchor=dir*Math.max(dir*x+size+18,dir*tape.x+80)
  return {x:anchor,y,dir}
}
const icons=new Map<Airframe,Path2D[]>()
function statusIcon(id:Airframe){
  if(!icons.has(id)){
    const {wing,fin,body}=iconPaths(id)
    icons.set(id,[wing,fin,body].map(d=>new Path2D(d)))
  }
  return icons.get(id)!
}
export class Hud {
  ctx:CanvasRenderingContext2D
  private valley?:ValleyChart
  keys:Keymap
  constructor(c:HTMLCanvasElement,keys:Keymap){this.ctx=c.getContext('2d')!;this.keys=keys}
  resize(){
    const d=Math.min(window.devicePixelRatio,1.5),c=this.ctx.canvas
    c.width=innerWidth*d;c.height=innerHeight*d;this.ctx.setTransform(d,0,0,d,0,0)
  }
  draw(s:Match,view:View,id:Slot,camera:number,names:string[],watch:boolean,replay:boolean,hidden:boolean,history:Match[],follow:boolean,fps:number,touch:boolean,control='',preview=s.p[id].gunAssist,flightPath=false,easing=false,handling=false,gesture='',indicators?:CockpitIndicators,gamepad=false){
    const g=this.ctx,w=view.width,h=view.height,mid=w/2,small=w<820||h<500,tiny=w<540
    g.clearRect(0,0,w,h)
    if(hidden)return
    const a=s.p[id],b=s.p[1-id],t=s.tick/HZ
    const ui=clamp(h/810,.75,1.35)
    function text(str:string,x:number,y:number,sz=14,c=ice,align:CanvasTextAlign='center',mono=false){
      g.fillStyle=c;g.font='bold '+sz+'px '+(mono?'Consolas,monospace':'"Microsoft YaHei UI",sans-serif')
      g.textAlign=align;g.textBaseline='middle';g.fillText(str,x,y)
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
    wash.addColorStop(0,'#00152a8a');wash.addColorStop(.15,'#00152a00');wash.addColorStop(.78,'#00152a00');wash.addColorStop(1,'#00152a66')
    g.fillStyle=wash;g.fillRect(0,0,w,h)
    if(camera===0&&!view.glance&&a.load>.75){
      const shade=g.createRadialGradient(mid,h*.44,h*.22,mid,h*.44,w*.615)
      shade.addColorStop(0,'#18232b00')
      shade.addColorStop(1,'rgba(7,16,26,'+clamp((a.load-.75)*.65,0,.32)+')')
      g.fillStyle=shade;g.fillRect(0,0,w,h)
    }
    g.shadowColor='#00162dbb';g.shadowOffsetY=1;g.shadowBlur=3
    const Y=small?26:42
    if(s.winner!==null&&s.p.some(q=>!q.life)){
      const won=s.winner===2?'同时坠毁':watch?(s.winner===0?'蓝方':'红方')+'获胜':s.winner===id?'目标击毁':a.crashed?'战机坠毁':'战机损毁'
      const c=s.winner===id?warm:ice
      text(won,mid,h*.218,Math.round(31*ui),c)
      line(mid-68,h*.218+26,mid+68,h*.218+26,c,2)
      text(clock(s.tick)+'   /   '+s.reason,mid,h*.218+47,13,ice)
      g.shadowBlur=0;g.shadowOffsetY=0
      return
    }
    if(view.map){
      drawMap(g,s,history,view.map,id,names,replay,clock(s.free?s.tick:LIMIT-s.tick+59),fps)
      g.shadowBlur=0;g.shadowOffsetY=0;return
    }
    const gun=guns[a.gun],m=missiles[a.missile]
    const masked=!s.free&&camera!==2&&!(view.rivalVisible??inSight(a,b))
    const last=masked?lastContact(s,id):null
    const point=masked?last:b
    const r=relative(a,point??a),aim=!masked&&inZone(a,b)
    const locked=!masked&&a.lock===m.lock
    const relay=a.missile==='relay'&&a.flight>0
    const signal=a.channel===LINK_TICKS?'续引中':a.channel?'返回蓝框':'失联直飞'
    const channelColor=!a.channel?red:a.channel<LINK_TICKS?warm:'#89eaff'
    const mod=a.gun==='stream'?(a.overheat?'过热 '+(a.overheat/HZ).toFixed(1)+'s':'热量 '+Math.round(a.heat)+'%'):
      a.gun==='heavy'?(a.charge===CHARGE_TICKS?'蓄满':'蓄能 '+Math.round(a.charge/CHARGE_TICKS*100)+'%'):
      a.gun==='burst'?'连中 '+a.chain+'/3':a.gun==='pod'?'双侧':''
    const {alert,incoming,clearance,hazard,steep,low,stressed}=indicators??cockpitIndicators(s,id)
    const valley=a.map==='pillars'
    const edge=boundaryState(a)
    const cue=preview&&!s.free&&!masked?leadCue(a,b,view,camera,watch):undefined
    const slow=lowSpeed(a)
    if(!s.free){
      for(let i=0;i<=1;i++){
        const c=i?red:blue,side=i?1:-1,tx=mid+side*(tiny?40:63)
        const align=i?'left':'right',dmg=100-s.p[i].life
        text(names[i],tx+side*10,Y,small?13:16,ice,align)
        line(tx,Y-8,tx,Y+8,c,3)
        if(w>720)text('机况 '+(100-dmg)+'%',tx+side*100,Y,12,dmg>=60?red:dmg?warm:c,align)
      }
      text(clock(LIMIT-s.tick+59),mid,Y-1,small?16:21,'#fff','center',true)
    }else if(watch&&!replay)text('自由飞行   /   '+clock(s.tick),mid,Y,16,ice)
    const tag=replay?'回放':watch?'观战':control||(a.manual?'专家操控':follow?'辅助跟随':'鼠标指向')
    const temporary=a.savedLever!=null
    const displayed=temporary?a.throttle:a.lever
    const power='油门 '+Math.round(50+50*displayed)+'%'
    if(w>620){
      const mode=watch||control||a.manual||follow?tag:s.free?'自由飞行':jetName(a.jet)
      text(mode+(handling?(a.realistic?'  /  拟真':'  /  经典'):''),24,Y-7,small?12:15,control?blue:ice,'left')
      if(watch||control||a.manual||follow||s.free||camera!==0){
        const detail=watch&&!s.free?names[id]+' · '+jetName(a.jet):s.free?jetName(a.jet)+' · '+arenas[a.map].name:views[camera]
        text(detail,24,Y+13,12,ice,'left')
      }
      if(handling){
        const cue=t<1?'平飞':t<1.5?'鼠标向右':t<5?'反向左拉':t<7?'微调':t<11.5?'右翻滚':
          t<12.5?'拉起':t<16?'回正':t<17.5?'鼠标向右':'鼠标下压'
        const deg=Math.round(-a.bank*toDeg)
        const course=Math.round(Math.atan2(a.vx,-a.vz)*toDeg+360)%360
        const bank=deg===0?'平翼':Math.abs(deg)===180?'倒飞 180°':(deg>0?'右倾 ':'左倾 ')+Math.abs(deg)+'°'
        text((gesture||cue)+'   /   '+bank+'   /   航迹 '+String(course).padStart(3,'0')+'°',24,Y+35,13,blue,'left')
      }
      if(fps)text(fps+' FPS',24,Y+(handling?55:34),13,blue,'left',true)
    }
    const sight=camera===0||camera===3||camera===6
    const tapes:Instrument[]=[]
    const aimP=view.glance||!sight?{x:mid,y:h*.41,back:true}:view.project(position(a).addScaledVector(ahead(a),2000))
    if(sight){
      const extraRow=(tiny||touch)&&small&&h>=600
      const compass=Y+(s.free?(small?9:13):extraRow?61:small?29:49),heading=(-a.yaw*toDeg+360)%360
      const n=small?6:10
      for(let i=Math.floor(heading/5)-n;i<Math.floor(heading/5)+n+1;i++){
        const x=mid+(5*i-heading)*(small?2.5:3.65)
        if(Math.abs(x-mid)<40)continue
        const val=(5*i+360)%360
        line(x,compass,x,compass+(i%3===0?8:4),'#d1f5ffd4',1)
        if(i%3===0)text(String(val).padStart(3,'0'),x,compass-9,11,ice,'center',true)
      }
      box(mid-25,compass-14,50,23)
      text(String(Math.round(heading)%360).padStart(3,'0')+'°',mid,compass-2,14,ice,'center',true)
      const x=aimP.x,y=aimP.y
      // Instruments stay fixed in the selected view. Only the aircraft
      // labels and the dotted pointer line yield space to the gauges.
      const offset=Math.min(312*ui,w*.326)
      const iy=(camera===0?.412:.5)*h+(small?Math.min(48,h*.13):70)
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
        g.strokeStyle=relay?'#67d5ffdb':'#74e2ff99';g.stroke();g.restore()
      }
      for(const sign of [-1,1]){
        const xx=mid+sign*offset
        tapes.push({x:xx,y:iy})
        const value=sign<0?a.speed*3.6:a.y
        const ink=sign<0&&slow?warm:ice
        if(a.realistic&&sign<0&&(Math.abs(a.normalG-1)>.95||a.sustained>.06||Math.abs(a.alpha)>.18)){
          const yy=iy+(small?23:59)
          const gValue=Math.round(a.normalG*10)/10
          const gText=(gValue>=0?'+':'')+gValue.toFixed(1)+' G'
          text(small||Math.abs(a.alpha)<.18?gText:gText+'   迎角 '+(Math.round(a.alpha*toDeg*10)/10).toFixed(1)+'°',xx,yy,12,stressed?warm:ice)
          if(a.sustained>.015){
            box(xx-37,yy+10,74,2,'#00172da1')
            box(xx-37,yy+10,74*a.sustained,2,stressed?warm:blue)
          }
        }
        if(sign<0&&!watch&&!a.lowAssist&&!a.returnTurn&&!a.returnDive){
          const warn=a.sustained>.36&&a.load>.72&&(a.speedRate< -3||a.speed<145)
          const advice=!warn?'':touch?'减小转向':(small?'':'急转耗速 · ')+this.keys.ease+' 缓转'
          const tip=easing?'缓转 ≤ '+Math.round(EASE_LIMIT*100)+'%':handlingHint(a)||advice
          if(tip)text(tip,xx,iy+(small?(a.realistic?46:19):a.realistic?86:75),12,easing?blue:warm)
        }
        if(small){
          text((sign<0?'速度 ':'高度 ')+Math.round(value),xx,iy,12,ink)
          if(sign<0)text(power,xx,iy-20,12,a.boosting?warm:ice)
          continue
        }
        for(let i=-4;i<=5;i++){
          const yy=iy+(i+(value%10)*.1)*13
          if(Math.abs(yy-iy)<14)continue
          line(xx-27*sign,yy,xx-sign*((i+Math.floor(value/10))%5?33:39),yy,'#def7ffe6',1.1)
        }
        box(xx-30,iy-13,60,26,'#03283c83')
        line(xx+sign*30,iy-13,xx-sign*30,iy-13,ice,1)
        line(xx+sign*30,iy+13,xx-sign*30,iy+13,ice,1)
        text(''+Math.round(value),xx,iy+1,18,ink,'center',true)
        text(sign<0?'km/h':'m',xx,iy+27,13,ice,'center',true)
        if(sign<0){
          text(power,xx,iy-31,12,a.boosting?warm:ice)
          box(xx-30,iy-22,60,2,'#062031a8')
          box(xx-30,iy-22,30+30*displayed,2,a.boosting?warm:blue)
          if(a.savedLever!=null&&Math.abs(a.savedLever-a.lever)>.001){
            text('预设 '+Math.round(50+50*a.savedLever)+'%',xx,iy-49,11,blue)
          }
          // The arrow shows half a second of speed change on the tape.
          // Keep it outside the scale so it cannot cover the steering cue.
          const trend=clamp(-a.speedRate*3.6*.5*1.3,-55,55)
          if(Math.abs(trend)>6){
            const end=iy+trend,tail=end-Math.sign(trend)*5
            const c=slow?warm:trend<0?blue:ice
            line(xx-39,iy,xx-39,end,c,2)
            line(xx-43,tail,xx-39,end,c,2);line(xx-35,tail,xx-39,end,c,2)
          }
          const limit=iy+(value-liftLimit(a)*3.6)*1.3
          if(Math.abs(limit-iy)<61)line(xx+30,limit,xx+43,limit,warm,3)
        }
        else if(clearance<280)text('离地 '+Math.max(0,Math.round(clearance))+' m',xx,iy-29,12,clearance<35?warm:ice)
      }
      const col=cue?((cue.pair??[cue.mark]).some(p=>Math.hypot(p.x-x,p.y-y)<9)?'#86ffd3':ice):aim&&!s.free?warm:ice
      const noseVisible=!aimP.back&&x>14&&x<w-14&&y>16&&y<h-16
      if(noseVisible){
      circle(x,y,8,'#08223b96',3.1)
      line(x-25,y,x-5,y,'#08223b85',3.15);line(x+5,y,x+25,y,'#08223b85',3.15)
      circle(x,y,8,col,1.45);circle(x,y,1.45,col,1,col)
      line(x-25,y,x-5,y,col,1.65);line(x+5,y,x+25,y,col,1.65);line(x,y+5,x,y+15,col,1.6)
      }
      if(flightPath&&noseVisible&&(a.vx||a.vy||a.vz)){
        const v=position(a).set(a.vx,a.vy,a.vz).normalize()
        const p=view.project(position(a).addScaledVector(v,2000))
        // Merge with the cross when the velocity and nose agree.
        const gap=Math.hypot(p.x-x,p.y-y)
        const pedal=a.realistic&&Math.abs(a.pedal)>.08
        if(!p.back&&p.x>20&&p.x<w-20&&p.y>compass+18&&p.y<h-66&&(gap>18||pedal&&gap>10)){
          const c='#78fff2'
          if(gap<=18)circle(p.x,p.y,3,'#123340',1.4,c)
          else{
            circle(p.x,p.y,6,c,1.7)
            line(p.x-15,p.y,p.x-6,p.y,c,1.7);line(p.x+6,p.y,p.x+15,p.y,c,1.7)
            line(p.x,p.y-6,p.x,p.y-12,c,1.7)
          }
        }
      }
      if(!view.glance&&!a.manual&&!a.returnTurn&&!a.returnDive&&((!watch&&!touch&&!follow&&!control)||(replay&&a.mouseAim&&view.goal))){
        const dest=view.goal??{x,y,back:false}
        const mx=dest.x,my=dest.y
        const range=Math.hypot(mx-x,my-y)
        if(range>43&&noseVisible){
          const u=(mx-x)/range,v=(my-y)/range
          // Cut the leader behind both scales. The circle itself always
          // appears at the true mouse destination, even over a number.
          g.save()
          g.beginPath();g.rect(0,0,w,h)
          for(const tape of tapes){
            const left=tape.x<mid
            const top=small?(left?30:10):48
            const bottom=small?(left?56:10):left?96:39
            g.rect(tape.x-46,tape.y-top,92,top+bottom)
          }
          g.clip('evenodd')
          g.setLineDash([3,6]);line(x+u*24,y+v*24,mx-u*19,my-v*19,'#e2f8ff9e',1.4)
          g.restore()
        }
        circle(mx,my,range<9?19:15,'#132e476f',range<9?2:3.6)
        circle(mx,my,range<9?19:15,range<9?'#eeffff95':'#fff',range<9?1:2)
        if(range>13)circle(mx,my,1.8,'#fff',1,'white')
      }
      if(a.scoreAge<.13&&!s.free&&noseVisible){
        for(const dx of [-1,1])for(const dy of [-1,1])line(x+dx*13,y+dy*13,x+dx*18,y+dy*18,warm,2.3)
      }
    }
    function marker(j:number){
      const unit=s.p[j],p=view.project(position(unit))
      let x=p.x,y=p.y
      const bottom=watch?(replay?Math.max(h*.59,h-165):h-112):h-86
      const visible=!p.back&&x>42&&x<w-42&&y>85&&y<bottom
      const col=j!==id&&relay&&sight?channelColor:j!==id&&locked&&camera!==2&&camera!==1?warm:j===0?blue:red
      const name=names[j]+(small?'':' · '+fleet[unit.jet].name),dist=r.range<1000?Math.round(r.range)+' m':(r.range/1000).toFixed(2)+' km'
      if(!visible&&j!==id){
        let dx=x-mid,dy=y-h*.5
        if(p.back&&Math.abs(dx)<w*.13){dx=r.right>=0?w:-w;dy=-clamp(r.up)*h}
        const vertical=dy>0?bottom-h*.5-15:h*.5-110
        const k=Math.min((mid-62)/Math.max(1,Math.abs(dx)),Math.max(30,vertical)/Math.max(1,Math.abs(dy)))
        x=mid+dx*k;y=h*.5+dy*k
        g.save();g.translate(x,y);g.rotate(Math.atan2(dy,dx));g.fillStyle=col
        g.beginPath();g.moveTo(18,0);g.lineTo(-8,11);g.lineTo(-3,0);g.lineTo(-8,-11);g.closePath();g.fill();g.restore()
        text(dist,x,y+29,13,ice,'center',true)
      }else if(visible){
        const size=camera===2?32:clamp(10+2900/r.range,20,44)
        g.save();g.translate(x,y)
        g.strokeStyle=col;g.lineWidth=2
        for(let k=0;k<4;k++){
          g.rotate(Math.PI/2);g.beginPath();g.moveTo(-size,-size*.49);g.lineTo(-size,-size);g.lineTo(-size*.49,-size);g.stroke()
        }
        if(j!==id&&relay&&sight&&a.channel>0){
          g.fillStyle='#06283bbf';g.fillRect(-size,-size-8,size*2,4)
          g.fillStyle=channelColor;g.fillRect(-size,-size-8,size*2*a.channel/LINK_TICKS,4)
        }
        if(j!==id&&a.lock>0&&camera!==2&&camera!==1){
          g.lineWidth=locked?2.25:2;g.strokeStyle=locked?warm:'#ffffffe6'
          g.beginPath();g.arc(0,0,size+7,-Math.PI/2,-Math.PI/2+tau*a.lock/m.lock);g.stroke()
        }
        g.restore()
        const label=j!==id&&relay&&sight?signal:locked&&j!==id&&camera!==2&&camera!==1?'目标已锁定':name
        const beside=markerLabel(x,y,size,w,tapes)
        if(beside){
          const {x:tx,dir}=beside,align=dir>0?'left':'right'
          const crowded=[aimP,view.goal,cue?.mark].some(p=>p&&!p.back&&Math.abs(p.x-tx-dir*48)<78&&Math.abs(p.y-y)<42)
          const ty=crowded?(y<h*.5?y+64:y-64):y
          line(x+dir*(size+6),y,tx-dir*6,ty,col,1.3)
          text(label,tx,ty-11,14,col,align)
          if(j!==id)text(dist,tx,ty+10,14,ice,align,true)
          return
        }
        const labelY=y-size-20,rangeY=y+size+21
        // Avoid drawing labels on top of either sight, especially when
        // the current and preview markers move through one another.
        const obstructed=(ty:number,half:number)=>[aimP,view.goal,cue?.mark].some(
          v=>v&&!v.back&&Math.abs(v.x-x)<half+24&&Math.abs(v.y-ty)<23)
        const dir=x>mid?-1:1,offset=x+dir*(size+19)
        const align=dir>0?'left':'right'
        const moveName=obstructed(labelY,56)||labelY<65
        const moveDist=obstructed(rangeY,34)||rangeY>bottom
        if(moveName)text(label,offset,y-12,14,col,align)
        else text(label,x,labelY,14,col)
        if(j!==id){
          if(moveDist)text(dist,offset,y+12,14,ice,align,true)
          else text(dist,x,rangeY,14,ice,'center',true)
        }
      }
    }
    if(!s.free){
      if(masked){
        text(last?'失去视野  ·  '+last.age.toFixed(1)+' 秒前':'未发现对手',mid,Y+(small?52:watch?80:69),small?12:14,'#ffd9a4')
      }else marker(1-id)
      if(camera===2)marker(id)
    }
    if(cue)drawLead(g,cue,small)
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
    else if(a.touchAge<1.15)alarm='双机擦碰  ·  减速'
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
    if(alarm){
      const ay=h*(small?.28:.246)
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
      text(alarm,mid,ay,small?13:16,incoming?'#fff':preparing?warm:a.evadeAge<1.14?blue:warm)
    }
    if(!s.free&&a.diverted&&a.recycle>0&&s.tick-a.exitFrame<HZ&&a.scoreAge>.55&&!tiny){
      text('未命中',mid,h*.755,15,ice)
    }
    if(!s.free&&a.scoreAge<.5&&!tiny){
      const combo=a.missile==='twin'&&a.waveHits===2&&a.scoreKind>=2
      const msg=combo?'双中 · 冷却 −1.5s':a.splashAge<=a.scoreAge?'近炸命中':a.scoreKind===3?'重创':a.scoreKind===2?'导弹命中':'命中'
      const ay=h*.755
      g.globalAlpha=clamp(2-a.scoreAge*4,0,1)
      text(msg,mid,ay,a.scoreKind>1?21:16,warm)
      const edge=combo?94:msg.length>2?50:31
      line(mid-edge-16,ay,mid-edge,ay,warm);line(mid+edge,ay,mid+edge+16,ay,warm)
      g.globalAlpha=1
    }
    const radius=small?44:68*ui,cx=radius+w*.04,cy=h-radius-h*.058
    const edgeColor=edge.urgent?'#ff925d':'#ffd276',notice=boundaryLabel(edge)
    if(notice){
      // Reserve a fixed slot above the chart or below the view name.
      // A short cockpit window needs the full height for its speed tape.
      const centered=tiny||touch&&w<620,upper=touch||h<620||w<1100&&h<760
      const top=Y+(handling?fps?80:60:fps?58:small?52:72)
      const y=centered?h*.19:upper?top:cy-radius-34
      const size=small?12:14
      g.font='bold '+size+'px "Microsoft YaHei UI",sans-serif'
      const width=Math.ceil(g.measureText(notice).width)+24,left=centered?mid-width*.5:w*.04
      box(left,y-14,width,28,'#081b2adb')
      box(left,y-14,3,28,edgeColor)
      text(notice,left+width*.5,y,size,edgeColor)
    }
    if(!tiny&&!touch){
      const range=valley?mapRadius:3300
      if(!s.free||valley||edge.clearance<range||edge.approaching){
        circle(cx,cy,radius,'#a8e5ffad',1.6,valley?'#021a2dea':'#031d32a0')
        if(valley&&view.relief){
          this.valley??=new ValleyChart()
          this.valley.draw(g,a,cx,cy,radius,view.relief)
          if(!small)text('1.8 km  ·  橙色高地',cx,cy+radius+20,11,'#ffe0b3')
        }
        circle(cx,cy,radius*(valley?.5:.55),'#a8e5ff64',1)
        line(cx-radius,cy,cx+radius,cy,'#c2f2ff66',1);line(cx,cy-radius,cx,cy+radius,'#c2f2ff66',1)
        for(let i=0;i<24;i++){
          const x=Math.cos(i*tau/24),y=Math.sin(i*tau/24)
          line(cx+x*radius,cy+y*radius,cx+x*(radius-4),cy+y*(radius-4),'#a5eaffae')
        }
        if(edge.clearance<range||edge.approaching)drawBoundaryChart(g,a,edge,cx,cy,radius,range,edgeColor)
        g.save();g.translate(cx,cy)
        g.rotate(a.yaw);text('N',0,-radius-10,11);g.restore()
        text('▲',cx,cy,14,id===0?blue:red)
        if(!s.free&&point){
          const rr=radius*clamp(Math.hypot(point.x-a.x,point.z-a.z)/range,.12,.93)
          const x=cx+Math.sin(r.right)*rr,y=cy-Math.cos(r.right)*rr
          if(last){
            g.save()
            g.globalAlpha=1-.8*last.age/memorySeconds
            g.setLineDash([3,2])
            circle(x,y,6,'#ffce89',1.8)
            g.restore()
          }else circle(x,y,4.4,'#fff',1.1,id===0?red:blue)
        }
      }
      if(!small||!watch){
        const width=clamp(w*.171,148,208*ui),x=w-w*.035-width,base=h-h*.079
        const right=w-w*.035
        const metric=(label:string,value:string,y:number,c=ice)=>{
          text(label,x,y,small?12:14,ice,'left');text(value,right,y,small?13:16,c,'right',true)
        }
        const spacing=small?21:27
        const cooldown=(n:number)=>n?(n/HZ).toFixed(1)+'s':''
        const showAmmo=!s.free||a.heat>0||a.reload>0||a.ammo<gun.clip
        const boost=(!s.free||a.boosting||a.boost<99.9)&&!(a.realistic&&a.engine>=1)
        const washY=base-spacing*(s.free?Number(showAmmo&&boost):3)-21
        const backing=g.createLinearGradient(x-23,0,right+26,0)
        backing.addColorStop(0,'#07132400');backing.addColorStop(.2,'#07132469');backing.addColorStop(.9,'#07132466');backing.addColorStop(1,'#07132400')
        if(showAmmo||boost){g.fillStyle=backing;g.fillRect(x-23,washY,width+49,base-washY+18)}
        if(!s.free){
          const pulse=a.flareAge<decoySpan
          metric('诱饵',(pulse?'释放中':!a.flares?'用尽':cooldown(a.flareCD))+'  × '+a.flares,base,pulse?warm:a.flares?ice:red)
          const distance=masked?0:rangeStatus(a.missile,r.range)
          const status=relay?signal:a.flight>0&&!a.diverted?'飞行中':a.recycle?cooldown(a.recycle):locked?'已锁定':!a.rockets?'':distance<0?'过近':distance>0?'过远':''
          metric(m.name+(small?'':'导弹'),(status?status+'  ':'')+'× '+(a.rockets/m.cost)+(m.cost>1?'组':''),base-spacing,relay?channelColor:locked?warm:a.rockets?ice:red)
        }
        const row=s.free?base:base-2*spacing
        if(showAmmo)metric(gun.name+(mod?' · '+mod:preview?' · 预瞄':' · 手动'),a.reload?'装填 '+cooldown(a.reload):mod&&width<193?String(a.ammo):a.ammo+' / '+gun.clip,row,a.overheat||a.heat>=75||a.reload||a.ammo<gun.clip*.2?warm:cue?'#87ffda':ice)
        const yy=showAmmo?row-spacing:base
        if(h>=470){
          if(boost){
            metric(a.drain?'加力暂停':a.boosting?'加力中':'加力',Math.round(a.boost)+'%',yy,a.boosting?warm:blue)
            box(x,yy+11,width,2.5);box(x,yy+11,width*a.boost/100,2.5,blue)
          }
          if(a.life<100&&a.life>0){
            const dmg=100-a.life,parts=a.realistic?damageFocus(a):[]
            const colour=(d:number)=>d>=.6?red:d>0?warm:'#b6d8e6'
            const rows=parts.slice(0,small?1:2)
            const jx=right-22,jy=yy-(boost?44:0)-rows.length*20
            box(x-10,jy-24,width+20,48+rows.length*20,'#061b2acd')
            box(x-10,jy-24,2,48+rows.length*20,colour(Math.max(dmg/100,...rows.map(p=>a[p]))))
            rows.forEach((key,i)=>{
              text(statusLine(a,key),x,jy+27+i*20,width<183?11:13,colour(a[key]),'left')
            })
            g.save();g.translate(jx,jy)
            const [wing,fin,body]=statusIcon(a.jet)
            g.scale(1.82,1.82)
            for(const side of [-1,1]){
              g.save();g.beginPath();g.rect(side<0?-14:0,-16,14,32);g.clip()
              g.fillStyle=colour(side<0?a.port:a.starboard);g.fill(wing)
              g.restore()
            }
            for(const [path,level] of [[fin,a.tail],[body,a.realistic?a.hull:a.engine]] as const){
              g.fillStyle=colour(level)
              g.fill(path)
            }
            if(a.realistic){
              g.beginPath();g.rect(-4,2.7,8,12);g.clip()
              g.fillStyle=colour(a.engine);g.fill(body)
            }
            g.restore()
            text('机况  '+a.life+'%',x,jy-3,14,colour(dmg/100),'left')
            box(x,jy+10,width-55,2,'#587380')
            box(x,jy+10,(width-55)*a.life/100,2,colour(dmg/100))
          }
        }
      }
    }else if(!s.free){
      text(gun.name+(mod?' '+mod+' ':preview?'预瞄 ':' ')+a.ammo+'    '+m.name+(relay?' '+signal:'')+' '+(a.rockets/m.cost)+(m.cost>1?'组':'')+'    诱饵 '+a.flares,mid,small?51:74,12,ice)
    }
    if(a.realistic&&a.life<100&&a.life>0&&(tiny||touch||small&&watch||h<470)){
      const lineY=tiny?h*.245:Math.min(h*.32,143),right=w-14
      box(right-162,lineY-12,162,24,'#061b2ad9')
      text(statusLine(a,worstPart(a)),right-81,lineY,11,warm)
    }
    if(t<10&&!watch&&camera!==6&&!touch&&!small&&w>910){
      const k=this.keys
      const hint=gamepad?
        '左摇杆  '+(a.manual?'滚转':'转向')+'与俯仰    LB / RB  偏航    LT / RT  调速    '+(s.free?'':'长按 Y  观察    ')+k.level+'  回正    Esc  暂停':
        s.free?
        k.dive+'  俯冲    '+k.pull+'  拉起    '+k.bankLeft+' / '+k.bankRight+'  滚转    '+k.yawLeft+' / '+k.yawRight+'  偏航    '+k.powerUp+' / '+k.powerDown+'  油门    '+k.look+'  环视    Esc  暂停':
        k.fire+'  机炮     '+k.zoom+'  放大     '+k.missile+'  导弹     '+k.flare+'  诱饵     '+k.follow+'  跟随     '+k.targetView+'  观察     Esc  暂停'
      g.save()
      g.globalAlpha=clamp(10-t,0,1)
      text(hint,mid,h-31,13,'#f4fcff')
      g.restore()
    }
    g.shadowBlur=0;g.shadowOffsetY=0
  }
}

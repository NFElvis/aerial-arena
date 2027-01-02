import {sharedTrack} from './sharedTrack15b.ts'
import {drawWing14,unit14} from './tactics14.ts'
import {drawContacts14} from './contacts14.ts'
import {conciseHud} from '../hudCanvas.ts'
import {ribbon,tideAlert} from './ribbon.ts'
import {tag,wingSlot} from './formation.ts'
import {since} from './rules.ts'
import {Vector3,type PerspectiveCamera} from 'three'
import {ahead,position,clamp,skyDist} from '../core.ts'
import {fleet} from '../fleet.ts'
import {activeCount} from '../payload.ts'
import {guns,missiles} from '../e8/weapons.ts'
import {maxLife} from './ace.ts'
import {steeringCue} from '../steering.ts'
import {inSight} from '../sight.ts'
import {previewFrame} from '../lead.ts'
import type {Raid,RaidCamera,RaidEvent,Order} from './types.ts'
import type {Human} from './human.ts'
import {profiles,duelPhase,relicPhase,emberPhase} from './mission.ts'
import {transmission,tacticalRelay,type TacticalRelay} from './theater.ts'
import {moveCue} from './counterHud.ts'
import {EmberTheater,drawEndStamp,drawPhaseFlash,type TheaterMode} from './emberTheater.ts'
import {duelPanel,type HitFeedback} from './duelPanel.ts'
import {Spectator15,subject15} from './spectator15.ts'

declare const R15_EDITION:boolean
const observe15=typeof R15_EDITION!=='undefined'&&R15_EDITION

const blue='#91efff',red='#ff8770',gold='#ffda86',white='#f5fbff'
export const orders:Record<Order,string>={attack:'自由攻击',cover:'掩护长机',split:'分进合击'}
export const clock=(tick:number)=>String(Math.floor(tick/3600)).padStart(2,'0')+':'+String(Math.floor(tick/60)%60).padStart(2,'0')
export const nameOf=(s:Raid,i:number)=>s.network?tag(s,i)+' '+((s.sides![i]?s.config.roster:s.config.redRoster)?.[wingSlot(s.config,i)-1]?.name??fleet[s.p[i].jet].name):i===0?s.config.boss==='spar'?'逆翎':since(s.config.rules,6)?'余烬':'折锋':since(s.config.rules,10)&&s.config.roster?.[i-1]?.name?s.config.roster[i-1].name:fleet[s.p[i].jet].name
export const role=(i:number)=>i===0?'目标':i===1?'长机':i===2?'僚机':'三号机'
export const caption=(s:Raid,e:RaidEvent)=>{
  const who=nameOf(s,e.actor),by=nameOf(s,e.target)
  switch(e.type){
    case 'command':return unit14(s,e.actor)+' 接任长机'
    case 'request':return unit14(s,e.actor)+(e.detail==='help'?' 请求支援':' 请求集火 '+unit14(s,e.target))
    case 'order':return (s.requests?unit14(s,e.actor)+' 下令 · ':'僚机收到 · ')+orders[e.detail as Order]
    case 'radio':return who+' 电台 · '+(e.detail??'')
    case 'burst':return (e.detail??'鹞击短扫')+' → '+by
    case 'warning':return (e.detail??'霜刃锁定')+' → '+by
    case 'phase':return '战术转换 · '+e.detail+(e.reason?'（'+e.reason+'）':'')
    case 'module':return who+' · '+e.detail
    case 'maneuver':return who+' · '+e.detail
    case 'kill':return who+' 击落 '+by
    case 'launch':return who+' 发射 '+e.detail+' → '+by
    case 'crash':return who+' · '+e.detail
    case 'switch':return who+' 转向 '+by
    case 'end':return s.reason
    case 'flare':return who+' 释放诱饵'
    case 'flank':return who+' 侧翼破防'+(e.detail?' · '+e.detail:'')
    case 'hit':return ((s.network?s.sides![e.actor]===s.sides![e.target]:e.actor&&e.target)?'误击 ':'')+who+' → '+by+' · '+e.detail
  }
}
export function classifyHitFeedback(s:Raid,viewerId:number):{tier:0|1|2|3|4,tag:string}{
  if(s.network){
    if(s.events.some(e=>e.type==='kill'&&e.actor===viewerId&&s.sides![e.target]!==s.sides![viewerId]))return {tier:4,tag:'击落'}
    const hit=s.events.find(e=>e.type==='hit'&&e.actor===viewerId&&s.sides![e.target]!==s.sides![viewerId])
    return hit?{tier:(hit.value??0)>=6?2:1,tag:'命中'}:{tier:0,tag:''}
  }
  for(const e of s.events)if(e.type==='kill'&&e.target===0)return {tier:4,tag:'目标击落'}
  for(const e of s.events){
    if(e.type==='module'&&e.target===0)return {tier:3,tag:conciseHud?'余烬 · '+(e.detail??'部件损毁'):'模块摧毁 · '+(e.detail??'')}
    if(e.type==='burst'&&e.weapon==='interrupt')return {tier:3,tag:e.detail??'协同强断'}
  }
  for(const e of s.events)if(e.type==='flank'&&e.actor===viewerId)
    return {tier:2,tag:'侧翼压制'+(e.detail?' '+e.detail:'')}
  for(const e of s.events)if(e.type==='hit'&&e.actor===viewerId&&e.target===0&&
    (s.p[0].vent&&(e.detail==='发动机'||e.detail==='机身')||(e.value??0)>=6))
    return {tier:2,tag:s.p[0].vent?'散热核心直击':'重火力命中'}
  for(const e of s.events)if(e.type==='hit'&&e.actor===viewerId&&e.target===0)return {tier:1,tag:''}
  return {tier:0,tag:''}
}
export class Instruments{
  private observer=observe15?new Spectator15():undefined
  layers={score:true,labels:true,events:true,radar:true,radio:true}
  private c:CanvasRenderingContext2D
  private message=''
  private confirmed=false
  private until=0
  private hit=-60
  private hurt=-60
  private hitTier:0|1|2|3|4=0
  private hitTag=''
  private hitMarkTick=-120
  private relayMsg:TacticalRelay|null=null
  private relayUntil=0
  readonly theater=new EmberTheater()
  constructor(private canvas:HTMLCanvasElement){this.c=canvas.getContext('2d')!;this.resize()}
  get theaterMode():TheaterMode{return this.theater.mode}
  setTheaterMode(m:TheaterMode){this.theater.mode=m}
  resize(){
    const r=Math.min(2,devicePixelRatio||1)
    this.canvas.width=innerWidth*r;this.canvas.height=innerHeight*r
    this.c.setTransform(r,0,0,r,0,0)
  }
  clear(){this.c.clearRect(0,0,innerWidth,innerHeight)}
  reset(){
    this.observer?.reset()
    this.message='';this.until=0;this.hit=this.hurt=-60
    this.hitTier=0;this.hitTag='';this.hitMarkTick=-120
    this.relayMsg=null;this.relayUntil=0
    this.theater.reset()
    this.clear()
  }
  events(s:Raid,id:number){
    this.observer?.sample(s)
    this.theater.step(s)
    const fb=classifyHitFeedback(s,id)
    if(fb.tier>0){
      const span=this.hitTier>=3?96:this.hitTier===2?39:18
      const liveTier=s.tick-this.hitMarkTick<=span?this.hitTier:0
      if(fb.tier>=liveTier){
        this.hitTier=fb.tier;this.hitTag=fb.tag;this.hitMarkTick=s.tick
      }
    }
    const relay=tacticalRelay(s,id)
    if(relay){this.relayMsg=relay;this.relayUntil=s.tick+180}
    for(const e of s.events){
      if(e.type==='hit'){
        if(e.actor===id)this.hit=e.tick
        if(e.target===id)this.hurt=e.tick
        if(!e.actor||!e.target)continue
      }
      if(s.requests&&(e.type==='order'||e.type==='request'||e.type==='command'))continue
      if(s.network&&e.type==='order'&&s.sides![id]!==s.sides![e.actor])continue
      if(e.type==='flare'||e.type==='switch'||e.type==='end'||e.type==='phase'||e.type==='radio')continue
      if(since(s.config.rules,7)&&e.type==='maneuver'&&e.actor===0&&id>0&&
        !inSight(s.p[id],{...s.p[0],clouded:s.p[id].clouded}))continue
      // The pilot already gets confirmation of these events at the sight.
      // Retain the complete log for spectators and all other crew events.
      this.confirmed=conciseHud&&!s.network&&(e.type==='module'&&e.target===0||e.type==='kill'&&e.target===0||
        e.type==='burst'&&e.weapon==='interrupt'||e.type==='flank'&&e.actor===id)
      this.message=caption(s,e);this.until=s.tick+(e.type==='kill'?165:92)
    }
  }
  drawOutroOverlay(s:Raid,outroSec:number){
    const snap=this.theater.state(s,outroSec)
    if(!snap.active)return false
    transmission(this.c,s,innerHeight*.84,true,undefined,snap)
    drawEndStamp(this.c,s,outroSec,snap)
    return true
  }
  draw(s:Raid,cam:RaidCamera,camera:PerspectiveCamera,ctrl:Human,human:boolean,replay:boolean,relief?:Float32Array){
    this.clear()
    const observer=!human&&s.network?this.observer:undefined
    const subject=observer?subject15(s,cam):undefined
    const hud=observer?.layout(this.canvas,this.layers.radar,this.layers.labels,replay)
    const c=this.c,w=innerWidth,h=innerHeight,small=w<790,compact=h<520,id=subject?.id??cam.focus,a=s.p[id]
    const tactical=!!s.requests
    const relay=s.tick<this.relayUntil?this.relayMsg:null
    const theaterSnap=this.theater.state(s,cam.outro??0)
    if(human&&a.life&&since(s.config.rules,3)){
      const hitFx:HitFeedback={tier:this.hitTier,tag:this.hitTag,tick:this.hitMarkTick,confirmed:this.confirmed}
      const message=s.tick<this.until?this.message:''
      duelPanel(c,s,cam,camera,ctrl,this.hurt,this.hit,message,relief,hitFx,relay,theaterSnap)
      return
    }
    const text=(str:string,x:number,y:number,color=white,size=13,align:CanvasTextAlign='center',bold=false)=>{
      c.textAlign=align;c.font=(bold?'bold ':'')+size+'px "Microsoft YaHei",system-ui'
      c.lineWidth=3;c.strokeStyle='#03101dd4';c.strokeText(str,x,y);c.fillStyle=color;c.fillText(str,x,y)
    }
    const line=(x:number,y:number,u:number,v:number,color:string,width=1.4)=>{
      c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
    }
    const ring=(x:number,y:number,r:number,color:string)=>{
      c.strokeStyle=color;c.lineWidth=1.45;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke()
    }
    const project=(v:Vector3)=>{
      const u=v.clone().project(camera)
      return {x:(1+u.x)*w/2,y:(1-u.y)*h/2,back:u.z>1||u.z< -1}
    }
    const occupied:number[][]=[[w/2,29,Math.min(180,w*.21),33],[84,52,80,54]]
    if(hud)for(const b of hud.boxes)occupied.push([b.x,b.y,b.w/2,b.h/2])
    // Keep nearby aircraft and labels distinct through the merge. A line
    // connects a displaced callsign to the actual aircraft, not its wingman.
    const label=(name:string,x:number,y:number,clr:string,anchorY:number)=>{
      const width=compact||small?101:Math.min(188,Math.max(120,c.measureText(name).width+10))
      const oldX=x,oldY=y,lower=h-(human?56:compact?118:replay?174:145)
      const places=[[0,0],[0,-24],[0,anchorY-y+34],[-width*.68,-12],[width*.68,-12],[0,-48],[-width*.72,anchorY-y+36],[width*.72,anchorY-y+36],[0,-72]]
      if(s.network)for(const x of [-1,1])for(const y of [0,28,-28,58,-58])places.push([x*(width+11),y])
      let fits=false
      for(const [dx,dy] of places){
        x=clamp(oldX+dx,width/2+4,w-width/2-4);y=clamp(oldY+dy,19,Math.max(42,lower))
        if(!occupied.some(([u,v,p,q])=>Math.abs(x-u)<p+width/2+3&&Math.abs(y-5-v)<q+11)){fits=true;break}
      }
      if(s.network&&!fits)return
      occupied.push([x,y-5,width/2,10])
      if(Math.abs(x-oldX)>4||Math.abs(y-oldY)>4)line(oldX,anchorY,x,y-6,clr+'af',1)
      c.fillStyle='#081825ba';c.fillRect(x-width/2,y-15,width,20)
      text(name,x,y,clr,compact||small?11:12)
    }
    const bg=c.createLinearGradient(0,0,0,h)
    bg.addColorStop(0,'#03152790');bg.addColorStop(.19,'#07142100');bg.addColorStop(.7,'#04101a00');bg.addColorStop(1,'#03152587')
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    if(s.tick-this.hurt<20){c.strokeStyle='rgba(255,91,56,'+(.65*(1-(s.tick-this.hurt)/20))+')';c.lineWidth=15;c.strokeRect(0,0,w,h)}
    if(since(s.config.rules,11)){
      if(this.layers.score)ribbon(c,s,id,false,theaterSnap,cam.outro??0,this.layers.radio)
      else if(tactical&&this.layers.radio)drawWing14(c,s,id,false,false,true)
      const warning=!s.network&&id>0&&s.p[id].life&&tideAlert(c,s,id)
      const move=!warning&&theaterSnap.active&&moveCue(c,s,id,false,Math.max(103,h*.154))
      const loss=observer?.loss(s.tick)
      if(this.layers.events&&loss)text(loss,w/2,compact?94:92,gold,small?12:14,'center',true)
      else if(this.layers.events&&!warning&&!move&&!compact&&s.tick<this.until)text(this.message,w/2,92,gold,14)
      else if(!warning&&!move&&theaterSnap.active)drawPhaseFlash(c,s,theaterSnap)
      occupied[0]=[w/2,49,Math.min(290,w*.25),58]
    }else{
    const showCrew=!(small&&w<480)
    const hp=(i:number)=>clamp(s.p[i].life/maxLife(s.config,i),0,1)
    if(showCrew)for(let j=1;j<s.p.length;j++){
      const y=25+(j-1)*32
      text(role(j)+'  '+nameOf(s,j),18,y,j===id?gold:blue,12,'left',true)
      text(hp(j)?String(Math.ceil(s.p[j].life)):'出局',147,y,white,12,'right')
      line(18,y+8,147,y+8,'#091b2ae6',4)
      if(hp(j))line(18,y+8,18+129*hp(j),y+8,j===id?gold:blue,3)
    }
    const len=Math.min(315,w*.31)
    text((s.config.boss==='elite'?'极限 · ':'')+nameOf(s,0)+'   '+Math.ceil(s.p[0].life)+'   /   '+clock(Math.max(0,s.config.limit-s.tick)),w/2,25,white,14,'center',true)
    line((w-len)/2,37,(w+len)/2,37,'#06131bda',6)
    if(hp(0))line((w-len)/2,37,(w-len)/2+len*hp(0),37,red,4)
    const stage=s.phase
    if(stage){
      const boss=s.p[0],flash=s.tick-stage.since
      const warn=!!boss.frostWindup&&boss.frostTarget===id&&human
      const color=['#ffe1a3','#a2ebff','#ff957a'][stage.index]
      for(let j=0;j<3;j++)line(w/2-21+15*j,46,w/2-9+15*j,46,j<=stage.index?color:'#14243494',2)
      const stageName=since(s.config.rules,6)?emberPhase[stage.index]:boss.relic?relicPhase[stage.index]:boss.duel?duelPhase[stage.index]:profiles[stage.index].name
      text(['Ⅰ','Ⅱ','Ⅲ'][stage.index]+'  '+stageName,w/2,64,color,12,'center',true)
      if(warn)text(conciseHud?'霜刃锁定':'霜刃锁定　·　脱离航线',w/2,87,red,16,'center',true)
      else if(!compact&&s.tick<this.until)text(this.message,w/2,84,gold,13)
      if(!boss.duel&&stage.index&&flash>=0&&flash<138&&!compact&&!warn){
        c.save();c.globalAlpha=Math.min(1,flash/13,(138-flash)/32)
        const hint=stage.index===1?(boss.modules?.radar.disabled?'雷达已毁　/　霜刃失效':'霜刃待发　/　双弹交叉追踪'):conciseHud?'近距短扫':'近距短扫　/　小心反咬'
        text(hint,w/2,Math.max(109,h*.17),color,16,'center',true)
        c.restore()
      }
      occupied[0]=[w/2,49,Math.min(175,w*.21),51]
    }else if(s.tick<this.until)text(this.message,w/2,59,gold,13)
    }
    if(tactical){
      if(this.layers.labels)drawContacts14(c,s,id===cam.focus?cam:{...cam,focus:id},camera,replay,undefined,hud)
    }else{
    const liveView=cam.mode==='chase'||cam.mode==='track'||cam.mode==='portrait'
    for(let i=0;i<s.p.length;i++){
      const b=s.p[i]
      if(!this.layers.labels||!b.life||i===id&&liveView||human&&i===0&&!inSight(a,b))continue
      const pt=project(position(b))
      if(!pt.back)occupied.push([pt.x,pt.y,10,10])
    }
    for(let i=0;i<s.p.length;i++){
      const b=s.p[i]
      if(!this.layers.labels||!b.life||i===id&&liveView||human&&i===0&&!inSight(a,b))continue
      const pt=project(position(b)),d=skyDist(a,b),color=s.network?(s.sides![i]?blue:red):i===0?(human&&a.lock>=36?gold:red):i===2?'#82ffca':i===3?'#dacbff':blue
      const marker=(i&&!s.network?role(i)+' ':'')+(s.network&&(compact||small||nameOf(s,i).length>12)?tag(s,i)+' '+fleet[b.jet].name:nameOf(s,i))+(i===id?'':d>=1000?'  '+(d/1000).toFixed(1)+' km':'  '+Math.round(d)+' m')
      if(!pt.back&&pt.x>=26&&pt.x<w-26&&pt.y>=28&&pt.y<h-26){
        const r=cam.mode==='wide'?9:clamp(14*h/Math.max(d,50),11,38)
        const x=pt.x,y=pt.y
        c.shadowColor='#09151e';c.shadowBlur=2
        for(const sx of [-1,1])for(const sy of [-1,1]){
          line(x+sx*r,y+sy*r,x+sx*r,y+sy*(r-6),color,2)
          line(x+sx*r,y+sy*r,x+sx*(r-6),y+sy*r,color,2)
        }
        c.shadowBlur=0
        label(marker,x,y-r-9,color,y)
        if(human&&!i){
          const cue=(pos:Vector3|undefined,pod=false)=>{
            if(!pos)return
            const p=project(pos);if(p.back)return
            if(pod){ring(p.x,p.y,2.6,gold);return}
            c.strokeStyle='#25170195';c.lineWidth=3;c.strokeRect(p.x-5,p.y-5,10,10)
            c.strokeStyle=gold;c.lineWidth=1.5;c.strokeRect(p.x-5,p.y-5,10,10)
          }
          if(a.gun!=='laser')cue(previewFrame(a,b))
          if(a.podLinked&&a.spareAmmo)for(const lane of [-1,-2])cue(previewFrame(a,b,lane,'pod'),true)
        }
      }else if(i===s.target[id]&&liveView){
        const dir=position(b).sub(position(a)).applyQuaternion(camera.quaternion.clone().invert())
        const th=Math.atan2(-dir.y,dir.x),x=w*(.5+.36*Math.cos(th)),y=h*(.5+.31*Math.sin(th))
        c.save();c.translate(x,y);c.rotate(th);c.beginPath();c.moveTo(12,0);c.lineTo(-7,-6);c.lineTo(-4,0);c.lineTo(-7,6);c.closePath()
        c.fillStyle=color;c.fill();c.strokeStyle='#18202a';c.lineWidth=1;c.stroke();c.restore()
        text(marker,x,y+23,color,12)
      }
    }
    }
    if(human&&a.life){
      const nose=project(position(a).addScaledVector(ahead(a),2000)),x=nose.x,y=nose.y
      if(!nose.back){
        const hit=s.tick-this.hit<11,ink=hit?gold:white
        c.shadowBlur=2;c.shadowColor='#001324'
        for(const dir of [-1,1])line(x+dir*5,y,x+dir*13,y,ink,1.8)
        line(x,y-12,x,y-6,ink);ring(x,y,1.3,ink)
        if(hit)for(const sx of [-1,1])for(const sy of [-1,1])line(x+sx*6,y+sy*6,x+sx*11,y+sy*11,gold,2)
        const cursor=ctrl.pilot.displayCursor(a)
        if(cursor.active&&!ctrl.expert){
          const p=steeringCue(a,w,h,0,false,nose,cursor)
          ring(clamp(p.x,14,w-14),clamp(p.y,14,h-14),10,'#f7ffffed')
        }
        c.shadowBlur=0
      }
      const danger=s.projectiles.filter(q=>q.kind==='chaser'&&q.target===id&&!q.passed).sort((x,y)=>skyDist(x,a)-skyDist(y,a))[0]
      if(danger){
        const eta=skyDist(danger,a)/Math.max(1,danger.pace*60)
        text((danger.special==='frost'?'霜刃  ':'来弹  ')+Math.round(skyDist(danger,a))+' m   '+(conciseHud?(eta<1.3?'逼近':''):eta<1.3&&a.flares&&!a.flareCD?'G 诱饵':'转向规避'),w/2,h*.28,red,17,'center',true)
      }
      const state=a.stalled?(conciseHud?'失速':'失速 · 压低机头'):a.lowAssist?(conciseHud?'低空辅助介入':'低空保护'):a.returnTurn||a.returnDive?'边界返航':a.engine>=1?'动力失效':''
      if(state)text(state,w/2,h*.68,gold,16)
      const off=matchMedia('(pointer:coarse)').matches?166:32
      const y0=h-off
      const cool=(a as typeof a&{boostWait?:number}).boostWait
      text(Math.round(a.speed*3.6)+' km/h   '+Math.round(a.y)+' m   '+a.normalG.toFixed(1)+' G',20,y0-25,white,small?12:16,'left',true)
      text('油门 '+Math.round((a.throttle+1)*50)+'%   '+(a.boosting?'加力中':cool?'回充 '+(cool/60).toFixed(1)+'s':'加力 '+Math.round(a.boost)+'%')+(a.flaps?'   襟翼':'')+(ctrl.expert?'   专家':''),20,y0,blue,12,'left')
      const qty=activeCount(a.stock??'',a.missile)
      const lockLabel=a.lock>0&&sharedTrack(s,id)>0?'协同锁定':'锁定'
      const missile=a.rockets?missiles[a.missile].name+' ×'+qty+(a.missile==='twin'?'组':'')+'  '+(a.recycle?'恢复 '+(a.recycle/60).toFixed(1)+'s':a.lock>=36?lockLabel:lockLabel+' '+Math.floor(100*a.lock/36)+'%'):'导弹耗尽'
      text(missile,w-20,y0-25,a.lock>=36?gold:white,14,'right',true)
      const status=a.overheat?'过热':a.reload?'装填':a.gun==='laser'?'热量 '+Math.round(a.heat):String(a.ammo)
      text(guns[a.gun].name+' '+status+(a.podLinked?' · 双岚':'')+'   诱饵 '+a.flares+(a.flareCD?'  '+(a.flareCD/60).toFixed(1)+'s':''),w-20,y0,white,13,'right')
      if(!conciseHud&&!compact&&s.tick<430&&!small)text('左键 机炮    空格 导弹    G 诱饵    Tab 换弹    P 暂停',w/2,h-68,white,12)
    }else if(!replay&&!s.network)text('观战  /  '+nameOf(s,id)+(conciseHud?'':'　　Tab 换机　 C 镜头　 T 接管　 P 暂停'),w/2,h-24,white,small?11:14)
    if(!compact&&this.layers.radio&&(!s.network||!tactical&&s.tick>180))transmission(c,tactical?{...s,comms:undefined}:s,h-(human?105:replay?188:159),false,relay,theaterSnap,id)
    if(observer&&subject&&hud)observer.draw(c,s,subject,hud,this.layers.labels,relief)
    else if(this.layers.radar&&!small&&!compact&&cam.mode!=='wide'){
      const x=w-89,y=h-(replay?207:161),r=61
      c.fillStyle='#0517258c';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
      ring(x,y,r,'#b5effc77');ring(x,y,r*.5,'#b5effc40')
      line(x-r,y,x+r,y,'#b5effc4d');line(x,y-r,x,y+r,'#b5effc4d')
      for(let j=0;j<s.p.length;j++){
        const b=s.p[j]
        if(!b.life||human&&j===0&&!inSight(a,b))continue
        const dx=b.x-a.x,dz=b.z-a.z,cs=Math.cos(a.yaw),sn=Math.sin(a.yaw)
        const k=r/Math.max(3000,Math.hypot(dx,dz)*1.15)
        c.save();c.translate(x+(dx*cs-dz*sn)*k,y+(dz*cs+dx*sn)*k);c.rotate(a.yaw-b.yaw)
        c.fillStyle=j===id?white:s.sides?.[j]?blue:red;c.beginPath();c.moveTo(0,-7);c.lineTo(4,4);c.lineTo(0,2);c.lineTo(-4,4);c.fill();c.restore()
      }
    }
  }
}

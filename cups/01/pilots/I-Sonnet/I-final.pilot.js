/* @aerial-pilot
id: yanhui.i.v20
callsign: 燕回
author: 参赛席I
jet: falcon
gun: stream
pack: PPSSSSFF
first: swift
engine: 0.35.5
rules: arena-1v1-r7
*/
var C={kp:0.52,kd:0.52,tau:0.15,gunR:800,fireD:7,vFight:150,offFar:7,jinkR:700,flareT:0.45,close:1100,collide:30,offNova:25,fireR:850,srch:22,atc:0.3,apush:0.5,mslHead:3200,mslTail:900,mslAny:550}
var CEIL={coast:1100,canyon:1700,fjord:3200,city:700,caldera:1200,pillars:2100}
var FL={coast:600,canyon:1150,fjord:1800,city:640,caldera:900,pillars:1450}
var M={inc:0,launch:2000,E:null,sol:null,lastInc:0,jink:1,jt:0,off:0}
function clamp(v,a,b){return v<a?a:v>b?b:v}
function wrap(v){return Math.atan2(Math.sin(v),Math.cos(v))}
function V(x,y,z){return{x:x,y:y,z:z}}
function len(a){return Math.sqrt(a.x*a.x+a.y*a.y+a.z*a.z)}
function nrm(a){var l=len(a)||1;return V(a.x/l,a.y/l,a.z/l)}
function add(a,b,k){return V(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k)}
function sub(a,b){return V(a.x-b.x,a.y-b.y,a.z-b.z)}
function dot(a,b){return a.x*b.x+a.y*b.y+a.z*b.z}
function ang(a,b){return Math.acos(clamp(dot(a,b)/((len(a)*len(b))||1),-1,1))}
function safePath(me,vh,d1){
  var d=vh,px=me.x,py=me.y,pz=me.z,t=0,T=[0.6,1.3,2.2,3.3]
  for(var i=0;i<4;i++){
    var dt=T[i]-t,turn=0.34*Math.max(0,T[i]-0.35-Math.max(0,t-0.35))
    var a=ang(d,d1)
    if(a>0.01)d=nrm(add(d,sub(d1,d),Math.min(1,turn/a)))
    px+=d.x*me.speed*dt;py+=d.y*me.speed*dt;pz+=d.z*me.speed*dt
    t=T[i]
    var r=AA.terrain(px,pz)
    if(r&&py<r.surface+35+12*t)return false
  }
  return true
}
function track(view,now){
  var o=view.other
  if(view.visible){
    var v=V(o.vx,o.vy,o.vz),a=V(0,0,0)
    var P=M.E
    if(P&&now-P.t<0.25&&now>P.t){
      var k=1/(now-P.t),r=sub(v,P.v)
      a=V(P.a.x*0.35+r.x*k*0.65,P.a.y*0.35+r.y*k*0.65,P.a.z*0.35+r.z*k*0.65)
      var al=len(a);if(al>110)a=V(a.x*110/al,a.y*110/al,a.z*110/al)
    }
    M.E={t:now,p:V(o.x,o.y,o.z),v:v,a:a,yaw:o.yaw,pitch:o.pitch,bank:o.bank}
    return {p:M.E.p,v:v,a:a,f:AA.forward(o),vis:true,age:0,pack:o.pack,rk:o.rockets}
  }
  if(!M.E)return null
  var age=now-M.E.t
  if(age>20)return null
  var k2=Math.min(age,4)
  var p=add(M.E.p,M.E.v,k2)
  var R=Math.sqrt(p.x*p.x+p.z*p.z)
  if(R>7600){p.x*=7600/R;p.z*=7600/R}
  if(p.y<200)p.y=200
  return {p:p,v:M.E.v,a:V(0,0,0),f:nrm(M.E.v),vis:false,age:age}
}
function pilot(view){
  var me=view.self,now=view.time,o=view.other
  var act={thrust:1}
  var mp=V(me.x,me.y,me.z),mv=V(me.vx,me.vy,me.vz)
  var speed=me.speed
  var vh=nrm(mv)
  var f=AA.forward(me)
  var E=track(view,now)
  var threat=view.incomingCount>0
  var lead=me.life-o.life
  var left=view.round?view.round.remaining+(view.round.phase==='regular'?0:0):150-now
  if(view.incomingCount>M.inc){M.launch=E?len(sub(E.p,mp)):2000}
  M.inc=view.incomingCount
  var launch=M.launch
  var des=null,range=99999,L=null,aspect=1.57,ata=3.14,hata=3.14,aimD=1e9,solT=0
  var mode='search'
  if(E){
    var d=sub(E.p,mp)
    range=len(d)||1
    L=V(d.x/range,d.y/range,d.z/range)
    aspect=ang(E.v,L)
    ata=ang(f,L)
    hata=ang(E.f,V(-L.x,-L.y,-L.z))
  }
  var sol=null
  if(E&&E.vis&&range<1400){
    var m=AA.bodyToWorld(me,V(-1.13,0.02,-3.1))
    var muz=add(mp,m,1)
    var t=range/1560,q
    for(var k=0;k<3;k++){
      q=V(E.p.x+E.v.x*t+0.5*E.a.x*t*t,E.p.y+E.v.y*t+0.5*E.a.y*t*t,E.p.z+E.v.z*t+0.5*E.a.z*t*t)
      t=len(sub(q,muz))/1560
    }
    var s=sub(q,muz),sl=len(s)
    sol=V(s.x/sl,s.y/sl,s.z/sl)
    aimD=ang(f,sol)*sl;solT=t
  }
  // ---- steering ----
  if(!E){
    mode='search'
    var c=V(-me.x,0,-me.z)
    if(M.h0===undefined){var hl0=Math.sqrt(vh.x*vh.x+vh.z*vh.z)||1;M.h0={x:vh.x/hl0,z:vh.z/hl0}}
    if(now<C.srch&&me.x*M.h0.x+me.z*M.h0.z<2500)des=V(M.h0.x,clamp((1100-me.y)/1500,-0.1,0.3),M.h0.z)
    else{
      des=nrm(c);des.y=clamp((1300-me.y)/2500,-0.15,0.35)
    }
  }else if(threat&&!(launch<C.close&&ata<0.7)){
    mode='defend'
    var lx=L.x,ly=L.y,lz=L.z
    var side=vh.x*(-lz)+vh.z*lx
    if(M.off===0)M.off=side>=0?1:-1
    var X=(launch>C.close?(view.incomingType==='nova'?C.offNova:C.offFar):90)*Math.PI/180
    var yl=Math.atan2(-lx,-lz)-M.off*X
    var hor=Math.cos(clamp(ly,-0.5,0.5))
    des=V(-Math.sin(yl)*hor,clamp(ly,-0.35,0.35),-Math.cos(yl)*hor)
    if(view.clearance<250)des.y=Math.max(des.y,0.3)
  }else{
    mode='attack'
    M.off=0
    if(sol&&range<C.gunR*1.25&&ata<0.9){
      var prev=M.sol
      var dv=V(0,0,0)
      if(prev&&now-prev.t<0.15){dv=sub(sol,prev.s);var dl=len(dv);if(dl>0.25)dv=V(0,0,0)}
      var er=sub(sol,f)
      var der=V(0,0,0)
      if(M.ie&&now-M.ie.t<0.15){der=sub(er,M.ie.v)}
      M.ie={t:now,v:er}
      des=add(add(add(sol,dv,C.tau/0.1),er,C.kp),der,C.kd)
      mode='gun'
    }else{
      var tl=clamp(range/1000,0,1.6)
      var pp=add(E.p,E.v,tl*0.7)
      des=nrm(sub(pp,mp))
    }
  }
  if(threat&&view.incomingTime!==null&&view.incomingTime<=C.flareT&&me.flares>0&&me.flareCD===0)act.flare=true
  if(sol)M.sol={t:now,s:sol};else M.sol=null
  // gun threat: break across their line of sight, changing the lift plane
  if(E&&E.vis&&range<C.jinkR&&hata<0.25&&ata>0.6&&mode!=='defend'){
    mode='jink'
    if(now-M.jt>0.8+0.5*Math.random()){M.jt=now;M.jink=-M.jink;M.jroll=Math.random()}
    var p1=nrm(V(-L.z,0,L.x))
    var p2=nrm(V(-L.y*L.x,1-L.y*L.y,-L.y*L.z))
    var th=(M.jroll-0.5)*2.2
    des=nrm(add(add(V(L.x*0.45,L.y*0.45,L.z*0.45),p1,M.jink*Math.cos(th)),p2,Math.sin(th)))
    if(me.y<view.terrainAhead+350&&des.y<0.15)des.y=0.15
  }
  // lead protection near the end
  if(E&&!threat&&lead>10&&o.life>0&&((left<25&&range<2500)||(lead>30&&left<60&&range<1500))&&!(mode==='gun'&&range<500)){
    mode='run'
    var away=V(-L.x,0,-L.z)
    var yr=Math.atan2(-away.x,-away.z)
    des=V(-Math.sin(yr),clamp((1300-me.y)/1800,-0.25,0.35),-Math.cos(yr))
  }
  // ---- altitude floor ----
  var fl=-999
  if(me.y<fl+80&&!(mode==='gun'&&range<600&&me.y>view.terrainAhead+250)&&mode!=='defend'){
    var want=clamp((fl+80-me.y)/350,0,0.6)
    var h=Math.sqrt(des.x*des.x+des.z*des.z)||1
    if(des.y/h<want)des=V(des.x/h,want,des.z/h)
  }
  // ---- safety ----
  if(E&&E.vis&&range<700){
    var rel=sub(E.p,mp),rv=sub(E.v,mv)
    var rr=dot(rv,rv)
    var tc=rr?clamp(-dot(rel,rv)/rr,0,1.6):0
    var mm=add(rel,rv,tc)
    var miss=len(mm)
    if(miss<C.collide&&tc<C.atc&&tc>0){
      var ml=miss||1
      var push=V(-mm.x/ml,-mm.y/ml+0.3,-mm.z/ml)
      des=nrm(add(nrm(des),push,C.apush))
      mode='avoid'
    }
  }
  var radius=Math.sqrt(me.x*me.x+me.z*me.z)
  var outward=(me.vx*me.x+me.vz*me.z)/((radius||1)*speed)
  if(radius>6500&&outward>-0.2){
    var k2=clamp((radius-6500)/900,0,1),cl=radius||1
    des=V(des.x*(1-k2)-me.x/cl*k2*1.5,des.y,des.z*(1-k2)-me.z/cl*k2*1.5)
  }
  if(me.y>3600)des.y=Math.min(des.y,-0.15)
  var floor=view.terrainAhead
  var lift=0
  var fight=E&&E.vis&&range<1800&&view.clearance>110
  var need=floor+160-me.y
  if(need>0&&!fight&&view.map!=='pillars')lift=clamp(need/250+0.2,0,1)
  if(fight&&view.clearance<200&&floor+40>me.y)lift=clamp((floor+40-me.y)/250+0.2,0,1)
  if(view.clearance<160)lift=Math.max(lift,clamp((160-view.clearance)/120+0.2,0,1))
  if(view.obstacleAhead&&view.obstacleAhead.seconds<3.5)lift=Math.max(lift,0.7)
  var fan=view.terrainFan
  if(fan&&fan.center.eta!==null&&fan.center.eta<3.5)lift=Math.max(lift,0.8)
  if(lift>0){
    var hl=Math.sqrt(des.x*des.x+des.z*des.z)||1
    des=V(des.x/hl,Math.max(des.y/hl,lift*1.2),des.z/hl)
  }
  var dn=nrm(des)
  if(me.y<CEIL[view.map]){
    if(!safePath(me,vh,dn)){
      var up=nrm(V(dn.x,Math.max(dn.y,0)+0.7,dn.z))
      if(safePath(me,vh,up))des=up
      else{des=nrm(V(vh.x,1.3,vh.z))}
      M.safe=now
    }
  }
  var dl2=len(des)||1
  var yawT=Math.atan2(-des.x,-des.z),pitchT=Math.asin(clamp(des.y/dl2,-1,1))
  act.pointer={right:clamp(wrap(me.yaw-yawT),-1,1),up:clamp(pitchT-me.pitch,-1,1)}
  // ---- energy ----
  var turnErr=ang(f,des)
  var vT=330
  if(mode==='gun'||mode==='attack'||mode==='jink'||mode==='avoid'){
    if(range<1400){
      vT=C.vFight
      if(range<700&&aspect<1.2){
        var ev=len(E.v)
        vT=clamp(ev+(range-300)*0.15,140,260)
      }
    }else if(range<2400&&turnErr>0.7)vT=190
  }else if(mode==='defend'){vT=230}
  if(me.y<floor+300&&mode!=='run')vT=Math.max(vT,200)
  if(speed>vT+25)act.thrust=-1
  else if(speed>vT)act.thrust=0
  if(speed<vT-35&&speed<300&&range>3000)act.boost=true
  if(speed<160)act.boost=true
  if(speed<135){act.thrust=1}
  if(turnErr>0.4&&speed<228&&speed>138&&vT<250&&mode!=='search')act.flaps=true
  // ---- weapons ----
  if(sol&&E.vis&&solT*1560<C.fireR&&aimD<C.fireD&&me.ammo>0)act.fire=true
  if(view.locked&&E){
    var good=(aspect>2.5&&range<C.mslHead)||(aspect<0.7&&range<C.mslTail)||range<C.mslAny
    if(good)act.missile=true
  }
  var rem=view.loadout.remaining
  if(E&&rem){
    var pref=range<1000?['swift','standard','nova','twin','comet','horizon']:['comet','horizon','standard','twin','nova','swift']
    for(var i=0;i<6;i++){
      var w=pref[i]
      if(rem[w]>0&&!(w==='horizon'&&range<1700)){
        if(view.loadout.selected!==w)act.select=w
        break
      }
    }
  }
  M.mode=mode;M.des=des
  return act
}

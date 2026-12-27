/* @aerial-pilot
id: meridian
callsign: 霜弧
author: 空痕
jet: wisp
gun: stream
pack: NNSPPFFS
first: nova
engine: 0.35.5
rules: arena-1v1-r7
*/
const {sin,cos,atan2,sqrt,abs,min,max,hypot}=Math
function clamp(x,l=-1,h=1){return max(l,min(h,x))}
function add(a,b,k){return {x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k}}
let feintAt=-20,avoidSide=0,avoidUntil=-1,origin=null, incomingAt=-5, prev=null, breakDir=null, rud=0
function pilot(v){
  let s=v.self,o=v.other,t=v.time,V=s.speed
  let {unit,norm,dot,sub,velocity,mul,axes}=AA
  let {forward:f,up:u,right:r}=axes(s),vs=velocity(s)
  let aim={x:-s.x,y:1500-s.y,z:-s.z},rate={x:0,y:0,z:0},shoot=false,launch=false
  let D=v.target.range, tti=v.incomingTime||0,kind=v.incomingType
  let flare=v.incoming&&tti<=(kind==='horizon'?.39:kind==='swift'?.47:kind==='twin'?.39:.56)
  let threat=kind==='nova'||kind==='twin'||!s.flares||s.flareCD>40&&s.flareAge>.85
  if(!v.incoming){origin=null;breakDir=null}
  if(v.visible){
    let d=sub(o,s),vo=velocity(o),dv=sub(vo,vs)
    let ac=prev&&t-prev.t<.15?mul(sub(vo,prev.vo),10):{x:0,y:0,z:0}
    prev={vo,t}
    let lead=D/1560
    lead=norm(add(d,vo,lead))/1560
    lead=(norm(add(d,vo,lead))-3)/1560
    let shot=add(add(add(d,vo,lead),ac,.47*lead*lead),r,.74)
    let line=unit(d),closing=-dot(dv,line)
    let off=norm(sub(shot,mul(f,dot(shot,f))))
    shoot=dot(shot,f)>0&&norm(shot)<890&&off<max(7,D*.017)
    launch=D>230&&dot(line,f)>.948
    aim=D<1470?shot:add(d,vo,min(2.3,D/1300))
    let proj=add(vo,ac,min(lead,.9)*.94)
    rate=add(add(dv,ac,min(lead,.9)*.94),proj,dot(unit(shot),sub(proj,vs))/(1560-dot(unit(shot),proj)))
    if(D<195&&closing>132&&dot(line,f)>.2){
      aim=add(d,vo,1.48)
      rate=add(vo,vs,-1)
    }
    if(D>2100&&!v.incoming){
      let fl=clamp((D-2100)/1250,0,1)
      aim=add(aim,unit({x:-line.z,y:0,z:line.x}),fl*D*.17)
    }
    if(D>1550){
      aim.y+=clamp(1260-s.y,0,D*.25)*clamp((D-1550)/1500,0,1)
    }
    if(v.incoming){
      if(!origin){origin={x:o.x,y:o.y,z:o.z};incomingAt=t}
      let axis=unit(sub(origin,s))
      let side=add(vs,axis,-dot(vs,axis))
      let big=kind==='nova'
      let goal=big?72:kind==='horizon'?76:threat?56:37
      let urgent=D<(kind==='twin'?940:1090)&&dot(line,f)>.91
      if(tti<2.05&&D>390&&(!urgent||tti<1.29&&kind==='comet')){
        if(!breakDir){
          breakDir=unit(add(side,u,norm(side)>36?9:26))
        }
        let speed=dot(side,breakDir)
        let gain=clamp((goal-speed)*.003+goal/max(105,V),.18,.64)
        if(tti>.24||speed<goal*.63&&tti>.11){
          aim=add(d,breakDir,D*gain)
          rate={x:0,y:0,z:0}
        }
      }
    }
  }else if(prev&&t-prev.t<5&&v.lastSeen){
    aim=add(sub(v.lastSeen,s),prev.vo,t-prev.t+.6)
    aim.y=max(aim.y,920-s.y)
  }else{
    let len=hypot(s.x,s.z)
    if(len<1200){aim.x=vs.x*6;aim.z=vs.z*6}
    aim.y=clamp(1500-s.y,-len*.12,len*.26)
  }
  if(v.map==='pillars' && (!v.visible||D>1500)&&!v.incoming){
    let desired=(2120-s.y)
    let length=max(30,hypot(aim.x,aim.z))
    aim.y=max(aim.y,length*clamp(desired/1320,-.45,.78))
  }
  let {left,center:fan,right}=v.terrainFan
  let down=max(0,-s.vy), horiz=hypot(s.vx,s.vz)
  let slope=max(fan.near,.92*fan.crest-90)
  let rise=max(fan.crest-.86*s.y,0)
  let sides=max(left.near,right.near)
  let hill=max(s.y-v.clearance,fan.near,sides-60,slope)
  let room=s.y-hill-down*1.18-down*down/max(50,.007*V*V)
  let danger=room<179||!!v.obstacleAhead
  let wall=fan.crest>s.y+max(88,s.vy*2.9+52)&&horiz>52
  if(wall&&t>avoidUntil){
    let score=(q)=>q.crest+q.near-(q.eta||6)*98
    let pref=score(left)-score(right)
    avoidSide=abs(pref)>50?Math.sign(pref):Math.sign(-s.bank)||1
    avoidUntil=t+1.65
  }
  if(t<avoidUntil&&horiz>55)danger=true
  if(danger){
    let evade=t<avoidUntil&&horiz>55?avoidSide:0
    let lateral=evade*(wall?1.44:.88)
    let vz=vs.z,vx=vs.x
    aim={x:vx-vz*lateral,z:vz+vx*lateral,y:max(90,V*.69+min(170,rise*.35))}
    rate={x:0,y:0,z:0}
  }
  let q=unit(aim),L=max(80,norm(aim))
  let w=mul(add(rate,q,-dot(rate,q)),1/L)
  let h=dot(q,f),x=dot(q,r),y=dot(q,u)
  let X=x-dot(vs,r)/max(55,V)+dot(w,r)*.45
  let Y=y-dot(vs,u)/max(55,V)+dot(w,u)*.45+.04*u.y
  let ang=atan2(X,Y)
  if(h<-.6&&hypot(X,Y)<.42)ang=atan2(X,.55+Y)
  let roll=clamp((ang-.13*s.rollVelocity)*2.55)
  if(h>.98)roll*=clamp(hypot(X,Y)*7,0,1)
  let envelope=AA.envelope()||{limit:8,negative:-3}
  let pressure=.003214*V*V*(1-s.y*.00002256)**4.25588*(1-.31*s.wing)
  let base=Math.cos(s.bank)*Math.cos(s.pitch)
  let G=s.normalG
  let gain=clamp(pressure/37,.32,1)
  let p=clamp(y*4.6+dot(w,u)-.26*s.pitchVelocity,-.88,1.1)
  if(h<.7)p=Y>-.08?1.1:clamp(y*2,-.5,1)
  let demand=(p/gain-(G-u.y)*9.81/max(60,V)-s.rollVelocity*s.beta)/7.4+s.alpha
  let cmd=pressure*(.12+.12*s.flapPosition+(4.85+.6*s.flapPosition)*clamp(demand,-.21,.267))/9.81
  let up=clamp((cmd-base)/max(.5,cmd>base?envelope.limit-base:base-envelope.negative))
  let yaw=dot(w,r)+4.1*x-.55*s.yawVelocity
  let rudder=clamp((yaw-6.2*s.beta-s.rollVelocity*s.alpha-r.y*(-9.81/max(V,60)))/.48-.36*rud)
  if(h<.7)rudder=clamp(x*4)
  if(h>.951&&v.visible&&D<1320&&!danger){
    let pitch=s.pitchVelocity,yvel=s.yawVelocity
    let rollV=s.rollVelocity
    let fp=dot(w,u),fy=dot(w,r)
    let lateral=(-1.9*pressure*s.beta-9.81*r.y)/max(60,V)
    let path=(G-u.y)*9.81/max(60,V)
    let bdot=lateral-yvel+rollV*s.alpha
    let adot=pitch-path-rollV*s.beta
    let tau=.095
    let yawCmd=fy+5.2*x+.64*(fy-yvel)-.13*rollV*fp
    let yaw0=(yawCmd/max(.5,gain*(1-.25*s.tail))-lateral-rollV*(s.alpha+adot*tau)-6.2*(s.beta+bdot*tau)+.04*rollV*pitch)/.48
    rudder=clamp(yaw0+.51*(yaw0-rud))
    let pc=fp+6.3*y+.47*(fp-pitch)+.09*rollV*fy
    let incidence=(pc/max(.5,gain*(1-.23*s.tail))-path-rollV*s.beta-.05*rollV*yvel)/7.44+s.alpha+.056*adot
    let g=pressure*(.12+.12*s.flapPosition+(4.85+.6*s.flapPosition)*clamp(incidence,-.23,.263))/9.81
    up=clamp((g-base)/max(.5,g>base?envelope.limit-base:base-envelope.negative))
    roll*=.72
  }
  if(v.visible&&D<950&&D>340&&h>.945&&!danger&&t-feintAt>5){
    let facing=AA.forward({yaw:o.yaw,pitch:o.pitch,bank:o.bank,spin:0})
    let toward=unit(sub(s,o))
    if(dot(facing,toward)>.991&&dot(sub(velocity(o),vs),toward)>176)feintAt=t
  }
  if(t-feintAt<.19&&!danger){
    up=1
    roll=0
    rudder=0
    shoot=false
  }
  rud=.237*rud+.763*rudder
  return {manual:true,right:roll,up,rudder,thrust:clamp(((D>2600?174:D>1100?152:121)-V)*.17+.76),boost:V<116||danger&&V<149,
    flaps:V<175&&D<2300,fire:shoot,missile:launch,flare,pod:true,reload:!shoot&&s.ammo<7&&h<.3}
}
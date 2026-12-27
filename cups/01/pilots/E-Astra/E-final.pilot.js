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
const {sin,cos,atan2,abs,min,max,hypot}=Math
function clamp(x,l=-1,h=1){return max(l,min(h,x))}
function add(a,b,k){return {x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k}}
let scannedAt=-3,relief=-2000
let feintAt=-20,avoidSide=0,avoidUntil=-1,origin=null,prev=null, breakDir=null, rud=0,rapid=false,light=false,duelAt=-10,passDir=null,passUntil=-1
function pilot(v){
  let s=v.self,o=v.other,t=v.time,V=s.speed
  let {unit,norm,dot,sub,velocity,mul,axes}=AA
  let {forward:f,up:u,right:r}=axes(s),vs=velocity(s)
  let direct=null,acc=null,aim={x:-s.x,y:1500-s.y,z:-s.z},rate={x:0,y:0,z:0},shoot=false,launch=false
  let D=v.target.range, tti=v.incomingTime||0,kind=v.incomingType
  let flare=v.incoming&&tti<=(kind==='horizon'?.39:kind==='swift'?.47:kind==='twin'?.39:.56)
  let threat=kind==='nova'||kind==='twin'||!s.flares||s.flareCD>40&&s.flareAge>.85
  if(!v.incoming){origin=null;breakDir=null}
  if(v.visible){
    let d=sub(o,s),vo=velocity(o),dv=sub(vo,vs)
    let ac=prev&&t-prev.t<.15?mul(sub(vo,prev.vo),10):{x:0,y:0,z:0}
    let body=axes({yaw:o.yaw,pitch:o.pitch,bank:o.bank,spin:0})
    let raw=ac
    if(prev&&t-prev.t<.15&&D<1250){
      let ay=add(ac,{x:0,y:9.81,z:0},1)
      let mag=norm(ay)
      let frac=clamp((mag-15)/24,0,1)
      let lead=clamp(D/470+.34,.75,2.3)
      let du=sub(body.up,prev.u)
      let spin=dot(du,body.right)
      let ortho=add(body.right,body.up,-.5*spin*lead)
      let turn=dot(ay,body.up)*spin*lead
      ac=add(ac,ortho,turn*frac*.88)
      let ch=dot(sub(raw,prev.raw),body.up)
      let corr=clamp(ch*lead*.53,-15,15)
      if(dot(ay,body.up)>70)corr=min(1,corr)
      ac=add(ac,body.up,corr*frac)
      ac=add(ac,unit(vo),-lead*dot(ay,body.up)**2*.075/max(70,o.speed))
    }
    prev={vo,t,u:body.up,raw}
    // Adapt the first missile and the break to the observed closing pass.
    if(D>1770&&-dot(dv,unit(d))>165){
      rapid=o.missile==='swift'&&o.speed>186
      light=rapid||o.missile==='standard'
    }
    if(v.incoming&&kind==='swift'&&D>1150&&o.speed>186)rapid=light=true
    let lead=D/1560
    lead=norm(add(d,vo,lead))/1560
    lead=(norm(add(d,vo,lead))-3)/1560
    let shot=add(add(add(d,vo,lead),ac,.47*lead*lead),r,.74)
    direct=shot;acc=ac;let line=unit(d),closing=-dot(dv,line)
    let off=norm(sub(shot,mul(f,dot(shot,f))))
    shoot=dot(shot,f)>0&&norm(shot)<890&&off<max(7,D*.017)
    launch=(!rapid||D<1450||closing<145)&&D>230&&dot(line,f)>.948
    aim=D<1470?shot:add(d,vo,min(2.3,D/1300))
    let proj=add(vo,ac,min(lead,.9)*.94)
    rate=add(add(dv,ac,min(lead,.9)*.94),proj,dot(unit(shot),sub(proj,vs))/(1560-dot(unit(shot),proj)))
    // Clear a closing pass early when we can afford to interrupt the burst.
    if((o.gun!=='stream'||!(o.pack||'').includes('P'))&&D<505&&closing>150&&D<closing*1.13&&t>passUntil+.8){
      let c=AA.closest(s,o,1.2)
      if(c.distance<22&&c.time>.47){
        let away=mul(add(d,dv,c.time),-1)
        passDir=unit(add(away,u,7))
        if(dot(passDir,u)<-.46)passDir=mul(u,-1)
        passUntil=t+min(.88,c.time+.07)
      }
    }
    if(D<195&&closing>132&&dot(line,f)>.2){
      aim=add(d,vo,1.48)
      rate=add(vo,vs,-1)
    }
    if(D>140&&D<1300&&t-duelAt<15&&!v.incoming&&dot(line,f)<.64){
      let turn=clamp((.64-dot(line,f))*1.7,0,1)
      let len=clamp(.004*D,1.15,3.1)
      let fwd=unit(vo)
      let lateral=add(ac,fwd,-dot(ac,fwd))
      let curve=add(add(d,vo,len*.85),lateral,len*len*.4)
      aim=add(aim,sub(curve,aim),turn*.75)
      if(V<116&&s.y>1000)aim.y-=max(0,aim.y)*clamp((116-V)*.024,0,.46)
    }
    if(D>2100&&!v.incoming){
      let fl=clamp((D-2100)/1250,0,1)
      aim=add(aim,unit({x:-line.z,y:0,z:line.x}),fl*D*.17)
    }
    if(D>1550){
      aim.y+=clamp(1260-s.y,0,D*.25)*clamp((D-1550)/1500,0,1)
    }
    if(D>1900&&t<21&&v.map!=='pillars'&&!v.incoming&&closing>180){
      if(t-scannedAt>.39){
        let portion=clamp(V/(V+o.speed),.35,.57)
        let m=0
        for(let i=-3;i<=3;i++){
          let k=clamp(portion+i*220/D,.13,.72)
          let q=AA.terrain(s.x+d.x*k,s.z+d.z*k)
          if(q)m=max(m,q.surface)
        }
        scannedAt=t
        relief=max(m+.0,relief-24)
      }
      if(relief>s.y-360&&relief>290){
        aim.y=max(aim.y,min(D*.41,1.8*(relief+360-s.y)))
      }
    }
    if(v.incoming){
      if(!origin){origin={x:o.x,y:o.y,z:o.z}}
      let axis=unit(sub(origin,s))
      let side=add(vs,axis,-dot(vs,axis))
      let big=kind==='nova'
      let goal=kind==='comet'?93:big?72:kind==='horizon'?76:threat?56:37
      let urgent=D<(kind==='twin'?940:1090)&&dot(line,f)>.91
      if(tti<(kind==='comet'?2.36:2.05)&&D>390&&(!urgent||tti<1.29&&kind==='comet')){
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
    if(t<passUntil){
      aim=add(vs,passDir,V*1.35)
      rate={x:0,y:0,z:0}
      shoot=false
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
  let peaks=v.map==='pillars'
  let hill=max(s.y-v.clearance,fan.near,sides-60,slope)
  // A steep dive can hide the recovery path beyond the velocity fan.
  if(peaks){
    let floor=s.y>1820?1530:1420
    if(t>12&&s.y<2350&&(down>41||fan.crest>s.y-30)){
      let ground=max(fan.crest,left.crest,right.crest)
      hill=max(hill, min(1740,ground-125),floor+min(140,down*1.7)-440)
      if(down>66||horiz<.66*V){
        let k=1/max(1,horiz)
        for(let i=1;i<=5;i++){
          let dist=86*i
          let q=AA.terrain(s.x+s.vx*k*dist,s.z+s.vz*k*dist)
          if(q)hill=max(hill,q.ground-16*i)
        }
      }
    }
  }
  let room=s.y-hill-down*1.18-down*down/max(50,.007*V*V)
  if(down>44)room-=min(112,(down-44)*(peaks?1.8:1.3))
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
  let envelope=AA.envelope()||{limit:8,negative:-3,maxRoll:2.3}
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
  if(v.visible&&D<950&&D>(rapid&&acc&&norm(acc)>35?820:340)&&h>.945&&!danger&&t>passUntil&&t-feintAt>5){
    let facing=AA.forward({yaw:o.yaw,pitch:o.pitch,bank:o.bank,spin:0})
    let toward=unit(sub(s,o))
    if(dot(facing,toward)>.991&&dot(sub(velocity(o),vs),toward)>176)feintAt=t
  }
  if(t-feintAt<(light?.09:.19)&&!danger){
    up=1
    roll=0
    rudder=0
    shoot=false
  }
  if(v.visible&&D<1400&&h>.986&&aim===direct&&V>94&&t-feintAt>=.19){
    let aRate=dot(w,r)
    let d=sub(o,s),vo=velocity(o)
    if(!rapid||D<780&&norm(acc)>26){
      roll=clamp((ang-.071*s.rollVelocity)*2.2)*clamp(hypot(X,Y)*16,0,1)
    }else if(.022+abs(s.beta)+abs(aRate)*.32<=.055)roll=0
    let rot=s.rollVelocity,rTarget=envelope.maxRoll*roll*gain
    let dt=1/120
    let lift0=.12+.12*s.flapPosition*(1-.64*s.wing)
    let slope0=4.85+.6*s.flapPosition*(1-.64*s.wing)
    let kp=min(1,.0000822*V*V*(1-s.y*.00002256)**4.25588)
    let kp1=kp*18.19*(1-.52*s.tail),kp2=kp*17.05*(1-.62*s.tail)
    let py=gain*(1-.23*s.tail),pw=gain*(1-.25*s.tail)
    let lift0g=pressure*lift0/9.81,liftag=pressure*slope0/9.81
    let thrust=9.98*((s.throttle+1)*.5)**2.46+9.02*s.surge
    // Integrate the short body response and include terminal rate error.
    // Aim along the projected bolt path after the aircraft has moved.
    function residual(g,rd){
      let alpha=s.alpha,beta=s.beta,rv=rot,pv=s.pitchVelocity,yv=s.yawVelocity,ri=rud
      let angle=0,dy=0,dx=0,ax=0,ay=0
      for(let j=0;j<12;j++){
        if(!(j%2))ri+=.2135*(rd-ri)
        let mrv=rv+.5*dt*16.1*kp*(rTarget-rv)
        let gz=base+r.y*angle,gx=r.y-base*angle
        let ag=(g+gz-base-lift0g)/liftag
        let ny=pressure*(lift0+slope0*alpha)-9.81*gz
        let nx=-1.9*pressure*beta-9.81*gx
        let pa=(ny+thrust*alpha)/V,ya=(nx+thrust*beta)/V
        let tp=clamp(pa+7.437*(ag-alpha)+rv*beta,-.95,1.15)*py
        let ty=(ya+rv*alpha+6.2*beta+.48*ri)*pw
        let dp=(kp1*(tp-pv)+.88*mrv*yv)*dt
        let dz=(kp2*(ty-yv)-.553*mrv*pv)*dt
        let pt=pv+.5*dp,yt=yv+.5*dz
        let mid=angle+dt*.5*mrv
        let cc=1-mid*mid*.5
        dx+=dt*(cc*yt+mid*pt)
        dy+=dt*(cc*pt-mid*yt)
        ax+=cc*nx+mid*ny
        ay+=cc*ny-mid*nx
        angle+=dt*mrv
        alpha+=dt*(pt-pa-mrv*beta)
        beta+=dt*(ya-yt+mrv*alpha)
        rv=2*mrv-rv;pv+=dp;yv+=dz
      }
      let px=dx+.086*(yv+ri*.029-rd*.029)*cos(angle)+.054*pv*sin(angle)
      let pu=dy+.054*pv*cos(angle)-.086*(yv+ri*.029-rd*.029)*sin(angle)
      let dx0=0,dy0=0
      for(let k=0;k<2;k++){
        let tau=k?.154:.186
        let shift=add(add(d,vs,-tau),add(mul(r,ax),u,ay),-.5*tau*tau/12)
        let lead=L/1560
        for(let i=0;i<2;i++)lead=(norm(add(shift,vo,tau+lead))-3)/1560
        let z=tau+lead
        let rel=add(add(add(shift,vo,z),acc,.46*z*z),add(mul(r,cos(angle)),u,-sin(angle)),.75)
        if(k)dy0=dot(rel,u)/max(50,norm(rel))
        else dx0=dot(rel,r)/max(50,norm(rel))
      }
      return {x:px-dx0,y:pu-dy0}
    }
    let g0=clamp(lift0g+liftag*s.alpha,-3,7)
    // Solve the coupled elevator and pedal corrections from two perturbations.
    let q0=residual(g0,rud),q1=residual(g0+1,rud),q2=residual(g0,rud+.25)
    let a=q1.x-q0.x,b=q2.x-q0.x,c=q1.y-q0.y,e=q2.y-q0.y,det=a*e-b*c
    if(abs(det)>1e-8){
      let gc=g0+clamp((b*q0.y-e*q0.x)/det,-10,10)
      let dr=rud+.25*(c*q0.x-a*q0.y)/det
      up=clamp((gc-base)/max(.5,gc>base?envelope.limit-base:base-envelope.negative))
      rudder=clamp(dr)
      if(roll&&abs(rudder)<.0101)rudder=.0101
    }
  }
  // Conserve speed through the reversal and let depleted boost recharge.
  if(v.visible&&D<540)duelAt=t
  let dog=t-duelAt<16&&(!v.visible||D<1440)
  let tight=dog&&(h<.86||abs(G)>4.5)
  rud=.237*rud+.763*rudder
  return {manual:true,right:roll,up,rudder,thrust:clamp(((peaks&&!v.visible?137:dog?(tight?136:128):D>2600?174:D>1100?152:121)-V)*.17+.76),boost:(V<(tight?(s.boost>35?133:119):116)||danger&&V<149)&&(s.boost>=2.5||s.boosting&&s.boost>.1),
    flaps:V<175&&(D<2300||peaks),fire:shoot,missile:launch,flare,pod:true,reload:!shoot&&s.ammo<7&&h<.3}
}

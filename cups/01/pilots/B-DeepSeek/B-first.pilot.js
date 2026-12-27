/* @aerial-pilot
id: pilot.skyfire.B
callsign: 苍穹赤隼
author: 赤隼工作室
jet: volt
gun: laser
pack: MMMMLLFF
first: standard
engine: 0.35.5
rules: arena-1v1-r7
*/
var hot=false;
var memT=-99,memX=0,memY=0,memZ=0,memVX=0,memVY=0,memVZ=0;
function wrapA(a){while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a}
function pilot(view){
  if(view.time<0.11){memT=-99;}
  var s=view.self, o=view.other, tgt=view.target;
  var out={thrust:0.6,flaps:false};
  var aimR=0, aimU=0, haveAim=false;
  var visible=view.visible && o && o.x!==null && o.x!==undefined && isFinite(o.x);
  var gunRange=1050;
  var fire=false, missile=false, select=null;
  var range=99999, err=9;
  var takeLevel=false;
  var corrR=0, corrU=0;
  var incomingFast = view.incoming && view.incomingTime!==null && view.incomingTime<1.0;
  if(visible){
    memT=view.time;memX=o.x;memY=o.y;memZ=o.z;memVX=o.vx||0;memVY=o.vy||0;memVZ=o.vz||0;
    var ex=o.x, ey=o.y, ez=o.z;
    var vx=o.vx||0, vy=o.vy||0, vz=o.vz||0;
    var dx0=ex-s.x, dy0=ey-s.y, dz0=ez-s.z;
    range=Math.sqrt(dx0*dx0+dy0*dy0+dz0*dz0);
    var tt=range/10800 + 0.36;
    var lx=ex+vx*tt, ly=ey+vy*tt, lz=ez+vz*tt;
    var dx=lx-s.x, dy=ly-s.y, dz=lz-s.z;
    var desiredYaw=Math.atan2(-dx,-dz);
    var desiredPitch=Math.atan2(dy,Math.sqrt(dx*dx+dz*dz));
    var right=wrapA(s.yaw-desiredYaw);
    var up=desiredPitch-s.pitch;
    aimR=right; aimU=up; haveAim=true;
    err=Math.sqrt(right*right+up*up);
    if(s.heat>72) hot=true;
    if(s.heat<34) hot=false;
    if(range<gunRange && s.cd===0 && s.reload===0 && s.ammo>0 && !s.overheat && !hot && !incomingFast){
      var shot=null;
      if(typeof AA!=='undefined' && AA && AA.projectile){
        try{
          var pose={jet:o.jet,x:o.x,y:o.y,z:o.z,vx:o.vx,vy:o.vy,vz:o.vz,yaw:o.yaw,pitch:o.pitch,bank:o.bank};
          shot=AA.projectile('laser',pose,10);
        }catch(e){shot=null;}
      }
      if(shot){
        var c=shot.contact;
        if(c && c.surface!=='ground' && c.surface!=='water' && c.surface!=='building') fire=true;
        if(!fire && tgt && Math.abs(tgt.right)<0.028 && Math.abs(tgt.up)<0.008) fire=true;
      }else if(err<Math.max(0.005,3/range)){
        fire=true;
      }
    }
    if(view.locked && s.life>0 && s.rockets>0) missile=true;
    var l=view.loadout;
    if(l && !s.flight && !s.salvo){
      if(l.selected==='horizon' && range<1560 && l.remaining.standard>0) select='standard';
      else if(l.remaining.standard<=0 && l.remaining.horizon>0 && l.selected!=='horizon' && l.horizonWait<=0) select='horizon';
      else if(range>3120 && l.remaining.horizon>0 && l.horizonWait<=0 && l.selected!=='horizon') select='horizon';
      else if(l.selected==='horizon' && l.horizonWait>0 && l.remaining.standard>0) select='standard';
    }
    // Energy: stay near corner speed so the merge does not overshoot.
    var targetSpeed=range<3200?178:195;
    out.thrust=Math.max(-1,Math.min(1,(targetSpeed-s.speed)/30 - 0.15));
    if(s.speed<165) out.thrust=1;
  }else{
    var getTarget=false, px=0, py=0, pz=0;
    if(view.lastSeen && isFinite(view.lastSeen.x)){
      var ls=view.lastSeen;
      var ag=Math.min(2,ls.age||0);
      px=ls.x+(ls.vx||0)*ag; py=ls.y+(ls.vy||0)*ag; pz=ls.z+(ls.vz||0)*ag; getTarget=true;
    }else if(memT>=0 && view.time-memT<16){
      var ag2=Math.min(3,view.time-memT);
      px=memX+memVX*ag2; py=memY+memVY*ag2; pz=memZ+memVZ*ag2; getTarget=true;
    }
    if(getTarget){
      var dxs=px-s.x, dys=py-s.y, dzs=pz-s.z;
      var dT=Math.sqrt(dxs*dxs+dys*dys+dzs*dzs);
      if(dT<450 && view.time-memT>1.2){
        var sd=(Math.floor(view.time/2.4)%2===0)?1:-1;
        aimR=sd*0.8; aimU=0.02; haveAim=true;
      }else{
        aimR=wrapA(s.yaw-Math.atan2(-dxs,-dzs));
        aimU=Math.atan2(dys,Math.sqrt(dxs*dxs+dzs*dzs))-s.pitch; haveAim=true;
      }
    }else{
      aimR=0; aimU=-s.pitch*0.5; haveAim=true;
    }
    var cruise=198;
    out.thrust=Math.max(-1,Math.min(1,(cruise-s.speed)/30 - 0.1));
    if(s.speed<170) out.thrust=1;
    if(s.speed<175 && !incomingFast) out.boost=true;
  }
  // Stall/low energy recovery: level out briefly to regain energy.
  var recovering=(s.stalled || s.speed<145) && !incomingFast;
  if(recovering){
    fire=false; out.flaps=false; out.thrust=1; out.boost=true;
    out.level=true; takeLevel=true;
  }
  // Missile evasion: hard break, flare late enough to lure.
  if(incomingFast){
    var dir = (tgt && tgt.right>=0) ? -1 : 1;
    aimR=dir; aimU=0.02; haveAim=true;
    fire=false;
    out.thrust=s.speed>190?-0.5:0.4;
    out.flaps=false;
    out.boost=false;
    if(view.incomingTime<=0.38 && s.flares>0 && s.flareCD===0) out.flare=true;
  }
  // Terrain fan avoidance: steer to the safer side when the current lane is blocked.
  var tf=view.terrainFan;
  if(tf && tf.center){
    var danger = tf.center.eta!==null || tf.center.crest > s.y - 90;
    if(danger){
      var laneScore=function(l){
        if(!l) return -1e9;
        var e=l.eta, c=l.crest||0;
        return (e===null?1000000:e*1000) - c;
      };
      var sl=laneScore(tf.left), sr=laneScore(tf.right);
      var turnDir = sl>=sr ? -1 : 1;
      aimR=turnDir*0.55; haveAim=true; fire=false;
      var laneC=tf.center;
      if(laneC.eta!==null && laneC.eta<2.5){
        var cp=0.30+(2.5-laneC.eta)*0.12;
        if(s.pitch+aimU<cp) aimU=cp-s.pitch;
      }
    }
  }
  if(view.edge<700){
    aimR=wrapA(s.yaw-Math.atan2(s.x,s.z));
    if(s.pitch+aimU<0.05) aimU=0.05-s.pitch;
    haveAim=true; fire=false;
    if(view.edge<350) out.thrust=1;
  }
  // Terrain / ceiling absolute pitch limits.
  var minPitch=-1.15, maxPitch=1.2;
  if(view.clearance<160) minPitch=0.28;
  else if(view.clearance<300 && s.vy<-10) minPitch=0.05;
  if(view.clearance + s.vy*1.2 < 110) minPitch=Math.max(minPitch,0.4);
  if(view.terrainAhead>s.y-40){
    var tp=Math.atan2(view.terrainAhead+50-s.y, Math.max(80,s.speed*1.2));
    if(tp>minPitch)minPitch=Math.min(0.6,tp+0.03);
  }
  if(view.obstacleAhead){
    var op=0.4;
    if(view.obstacleAhead.seconds!=null) op=Math.atan2(90, Math.max(40,s.speed*Math.max(0.15,view.obstacleAhead.seconds)));
    if(op>minPitch)minPitch=Math.max(0.3,Math.min(0.75,op));
  }
  if(s.y>4100) maxPitch=-0.22;
  if(haveAim){
    var absPitch=s.pitch+aimU;
    if(absPitch<minPitch){aimU=minPitch-s.pitch;}
    if(absPitch>maxPitch && minPitch<maxPitch){aimU=maxPitch-s.pitch;}
  }
  if(haveAim && !takeLevel){
    if(aimR>1)aimR=1; if(aimR<-1)aimR=-1;
    if(aimU>1)aimU=1; if(aimU<-1)aimU=-1;
    var pg=1.0;
    var pr=aimR*pg, pu=aimU*pg;
    if(pr>1)pr=1; if(pr<-1)pr=-1;
    if(pu>1)pu=1; if(pu<-1)pu=-1;
    out.pointer={right:pr, up:pu};
  }
  if(view.incoming && view.incomingTime!==null && view.incomingTime<=0.38 && s.flares>0 && s.flareCD===0) out.flare=true;
  out.fire=fire;
  if(missile)out.missile=true;
  if(select)out.select=select;
  return out;
}



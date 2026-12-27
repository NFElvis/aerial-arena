/* @aerial-pilot
id: pilot.skyfire.B
callsign: 苍穹赤隼
author: 赤隼工作室
jet: wisp
gun: stream
pack: PPSSNNFF
first: nova
engine: 0.35.5
rules: arena-1v1-r7
*/
var memT=-99,memX=0,memY=0,memZ=0,memVX=0,memVY=0,memVZ=0;
var biasR=0,biasU=0;
function wrapA(a){while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a}
function pilot(view){
  if(view.time<0.11){memT=-99;biasR=0;biasU=0;}
  var s=view.self, o=view.other, tgt=view.target;
  var out={thrust:0.6,flaps:false};
  var aimR=0, aimU=0, haveAim=false;
  var visible=view.visible && o && o.x!==null && o.x!==undefined && isFinite(o.x);
  var fire=false, missile=false, select=null;
  var range=99999;
  var takeLevel=false;
  var aimMode='search';
  var incomingFast = view.incoming && view.incomingTime!==null && view.incomingTime<0.52;
  var closing=0;
  if(visible){
    memT=view.time;memX=o.x;memY=o.y;memZ=o.z;memVX=o.vx||0;memVY=o.vy||0;memVZ=o.vz||0;
    var ex=o.x, ey=o.y, ez=o.z;
    var vx=o.vx||0, vy=o.vy||0, vz=o.vz||0;
    var dx0=ex-s.x, dy0=ey-s.y, dz0=ez-s.z;
    range=Math.sqrt(dx0*dx0+dy0*dy0+dz0*dz0);
    // Lead for a 1560 m/s straight projectile. Iterate intercept time.
    var tt=range/1560;
    for(var it=0;it<3;it++){
      var qx=ex+vx*tt-s.x, qy=ey+vy*tt-s.y, qz=ez+vz*tt-s.z;
      tt=Math.sqrt(qx*qx+qy*qy+qz*qz)/1560;
    }
    var lx=ex+vx*tt, ly=ey+vy*tt, lz=ez+vz*tt;
    // Compensate the primary muzzle offset (left 1.13 m, up 0.02 m).
    var cp=Math.cos(s.pitch),sp=Math.sin(s.pitch),cy=Math.cos(s.yaw),sy=Math.sin(s.yaw);
    var cb=Math.cos(s.bank),sb=Math.sin(s.bank);
    var rx=cy*cb+sy*sp*sb, ry=cp*sb, rz=-sy*cb+cy*sp*sb;
    var ux=-cy*sb+sy*sp*cb, uy=cp*cb, uz=sy*sb+cy*sp*cb;
    lx+=rx*1.13-ux*0.02; ly+=ry*1.13-uy*0.02; lz+=rz*1.13-uz*0.02;
    var dx=lx-s.x, dy=ly-s.y, dz=lz-s.z;
    var desiredYaw=Math.atan2(-dx,-dz);
    var desiredPitch=Math.atan2(dy,Math.sqrt(dx*dx+dz*dz));
    var right=wrapA(s.yaw-desiredYaw);
    var up=desiredPitch-s.pitch;
    aimR=right; aimU=up; haveAim=true;
    aimMode='target';
    closing = -(dx0*(vx-s.vx)+dy0*(vy-s.vy)+dz0*(vz-s.vz))/Math.max(1,range);
    var off=Math.sqrt(right*right*Math.cos(s.pitch)*Math.cos(s.pitch)+up*up);
    // Fire with stream/pod when close and roughly on the intercept point.
    if(range<856 && off<0.12){
      var predictedHit=false;
      if(typeof AA!=='undefined' && AA && AA.projectile){
        try{
          var pose={jet:o.jet,x:o.x,y:o.y,z:o.z,vx:o.vx,vy:o.vy,vz:o.vz,yaw:o.yaw,pitch:o.pitch,bank:o.bank};
          var shot=AA.projectile('stream',pose,34);
          if(shot && shot.contact){
            var c=shot.contact;
            if(c.surface!=='ground'&&c.surface!=='water'&&c.surface!=='building') predictedHit=true;
          }
        }catch(e){}
      }
      if(predictedHit || off < Math.max(0.015, 6.5/Math.max(60,range))) fire=true;
      // Keep pod firing while the primary is hot or reloading.
      if(s.overheat>0 && off<0.08) fire=true;
    }
    if(view.locked && s.life>0 && s.rockets>0 && range<1800) missile=true;
    var ld=view.loadout;
    if(ld && !s.flight && !s.salvo && ld.remaining){
      var cur=ld.selected;
      if(cur && ld.remaining[cur]<=0){
        if(cur!=='swift' && ld.remaining.swift>0) select='swift';
        else if(cur!=='nova' && ld.remaining.nova>0) select='nova';
        else if(cur!=='standard' && ld.remaining.standard>0) select='standard';
      }
    }
    // Energy: keep a good turning speed.
    var targetSpeed=range<3000?182:205;
    out.thrust=Math.max(-1,Math.min(1,(targetSpeed-s.speed)/30 - 0.12));
    if(s.speed<168) out.thrust=1;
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
      if(dT<380 && view.time-memT>1.2){
        var sd=(Math.floor(view.time/2.4)%2===0)?1:-1;
        aimR=sd*0.85; aimU=0.02; haveAim=true;
      }else{
        aimR=wrapA(s.yaw-Math.atan2(-dxs,-dzs));
        aimU=Math.atan2(dys,Math.sqrt(dxs*dxs+dzs*dzs))-s.pitch; haveAim=true;
      }
    }else{
      aimR=0; aimU=-s.pitch*0.5; haveAim=true;
    }
    var cruise=205;
    out.thrust=Math.max(-1,Math.min(1,(cruise-s.speed)/30 - 0.1));
    if(s.speed<170) out.thrust=1;
    if(s.speed<178 && !incomingFast) out.boost=true;
  }
  // Low energy recovery.
  var recovering=(s.stalled || s.speed<140) && !incomingFast;
  if(recovering){
    fire=false; out.flaps=false; out.thrust=1; out.boost=true;
    out.level=true; takeLevel=true; aimMode='recover';
  }
  // Missile evasion: keep guns on target while a flare can still decoy.
  if(incomingFast){
    var engaged = visible && range<2300;
    var hardBreak = !engaged;
    if(hardBreak){
      var dir = (tgt && tgt.right>=0) ? -1 : 1;
      aimR=dir; aimU=0.04; haveAim=true;
      fire=false;
      out.thrust=s.speed>195?-0.5:0.4;
      out.flaps=false;
      out.boost=false;
      aimMode='evade';
    }
    if(view.incomingTime<=0.42 && s.flares>0 && s.flareCD===0) out.flare=true;
  }
  // Close-pass break to avoid collisions and overshoot.
  if(visible && !incomingFast && range<145 && closing>40){
    aimR=0.15; aimU=0.75; haveAim=true; fire=false; aimMode='break';
  }
  // Terrain fan avoidance.
  var tf=view.terrainFan;
  if(tf && tf.center){
    var danger = tf.center.eta!==null || tf.center.crest > s.y - 45;
    if(danger){
      var laneScore=function(l){
        if(!l) return -1e9;
        var e=l.eta, c=l.crest||0;
        return (e===null?1000000:e*1000) - c;
      };
      var sl=laneScore(tf.left), sr=laneScore(tf.right);
      var turnDir = sl>=sr ? -1 : 1;
      aimR=turnDir*0.55; haveAim=true; fire=false;
      aimMode='terrain';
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
    haveAim=true; fire=false; aimMode='edge';
    if(view.edge<350) out.thrust=1;
  }
  // Terrain / ceiling pitch limits.
  var minPitch=-1.15, maxPitch=1.2;
  var vyNow=s.vy||0;
  if(view.clearance<75) minPitch=0.26;
  else if(view.clearance<150 && (vyNow<-8 || view.clearance+vyNow*1.5<75)) minPitch=0.16;
  if(view.clearance + vyNow*1.5 < 60) minPitch=Math.max(minPitch,0.42);
  if(view.terrainAhead>s.y-15){
    var tp=Math.atan2(view.terrainAhead+35-s.y, Math.max(80,s.speed*1.2));
    if(tp>minPitch)minPitch=Math.min(0.6,tp+0.03);
  }
  if(view.obstacleAhead){
    var sec=view.obstacleAhead.seconds;
    if(sec===null||sec===undefined||sec<1.6){
      var op=0.4;
      if(sec!=null) op=Math.atan2(80, Math.max(40,s.speed*Math.max(0.15,sec)));
      if(op>minPitch)minPitch=Math.max(0.28,Math.min(0.7,op));
    }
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
    var pg=1.25;
    if(aimMode==='target'){
      biasR+=aimR*0.2; biasU+=aimU*0.2;
      if(biasR>0.06)biasR=0.06; if(biasR<-0.06)biasR=-0.06;
      if(biasU>0.06)biasU=0.06; if(biasU<-0.06)biasU=-0.06;
    }
    var pr=aimR*pg+biasR, pu=aimU*pg+biasU;
    if(pr>1)pr=1; if(pr<-1)pr=-1;
    if(pu>1)pu=1; if(pu<-1)pu=-1;
    out.pointer={right:pr, up:pu};
  }
  out.fire=fire;
  if(missile)out.missile=true;
  if(select)out.select=select;
  return out;
}

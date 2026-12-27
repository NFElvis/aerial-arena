/* @aerial-pilot
id: pilot.seatA.falcon02
callsign: 赤隼A2
author: 参赛席A
jet: falcon
gun: classic
pack: MMMMSSFB
first: standard
engine: 0.35.5
rules: arena-1v1-r7
*/
// 赤隼A2：武器/机动解耦；近距诱饵+破转；尾部被咬住时俯冲加力脱离；导弹收紧发射包线。
var AA_MEM = null;
function aaWrap(a){
  while(a>Math.PI)a-=2*Math.PI;
  while(a<-Math.PI)a+=2*Math.PI;
  return a;
}
function aaClamp(v,a,b){ return v<a?a:(v>b?b:v); }

function pilot(view){
  var s=view.self, lo=view.loadout||{};
  if(!AA_MEM || view.time < AA_MEM.t-1){
    AA_MEM={t:0, side:1, breakLock:0, selHold:0, extUntil:0, flareAt:-99};
  }
  var m=AA_MEM;
  m.t=view.time;

  var act={thrust:1, flaps:false, boost:false, fire:false, missile:false, flare:false, reload:false};

  // ---------- 目标 ----------
  var o=null, age=0;
  if(view.visible && view.other && isFinite(view.other.x)){ o=view.other; age=0; }
  else if(view.lastSeen && isFinite(view.lastSeen.x)){ o=view.lastSeen; age=view.lastSeen.age||0; }
  var hasT=!!o;
  var tx=0,ty=0,tz=0, r=16400, pr=0, pu=0, br=0, bu=0;
  var tvx=0,tvy=0,tvz=0, hasVel=false, closing=0;
  if(hasT){
    hasVel=isFinite(o.vx)&&isFinite(o.vy)&&isFinite(o.vz);
    var ax=o.x, ay=o.y, az=o.z;
    if(hasVel){ ax+=o.vx*age; ay+=o.vy*age; az+=o.vz*age; tvx=o.vx; tvy=o.vy; tvz=o.vz; }
    var dx=ax-s.x, dy=ay-s.y, dz=az-s.z;
    r=Math.sqrt(dx*dx+dy*dy+dz*dz);
    var ps=1560, tf=r/ps;
    if(hasVel){
      tx=ax+tvx*tf; ty=ay+tvy*tf; tz=az+tvz*tf;
      dx=tx-s.x; dy=ty-s.y; dz=tz-s.z;
      r=Math.sqrt(dx*dx+dy*dy+dz*dz); tf=r/ps;
      tx=ax+tvx*tf; ty=ay+tvy*tf; tz=az+tvz*tf;
      dx=tx-s.x; dy=ty-s.y; dz=tz-s.z; r=Math.sqrt(dx*dx+dy*dy+dz*dz);
    }else{ tx=ax; ty=ay; tz=az; }
    var hy=Math.sqrt(dx*dx+dz*dz);
    pr=aaWrap(s.yaw-Math.atan2(-dx,-dz));
    pu=Math.atan2(dy,hy)-s.pitch;
    var bh=Math.sqrt((o.x-s.x)*(o.x-s.x)+(o.z-s.z)*(o.z-s.z));
    br=aaWrap(s.yaw-Math.atan2(-(o.x-s.x),-(o.z-s.z)));
    bu=Math.atan2(o.y-s.y,bh)-s.pitch;
    if(hasVel){
      var ux=dx/(r||1),uy=dy/(r||1),uz=dz/(r||1);
      closing=-(ux*(tvx-s.vx)+uy*(tvy-s.vy)+uz*(tvz-s.vz));
    }
  }

  // ---------- 威胁判定 ----------
  var inT=(view.incoming===true && view.incomingTime!=null)?view.incomingTime:null;
  var missileDanger = inT!=null && inT<=2.2;
  var flareNow=false;
  if(inT!=null && s.flares>0 && (s.flareCD||0)<=0 && view.time-m.flareAt>4){
    if((inT<=1.9 && inT>=0.05) || ((view.incomingCount||0)>=2 && inT<=2.8)){
      flareNow=true; m.flareAt=view.time;
    }
  }
  if(missileDanger){
    if(!m.breakLock){
      m.breakLock=1;
      m.side = (hasT && br>=0)?1:-1;
    }
  }else m.breakLock=0;

  // 尾部被炮/激光咬住：俯冲加速脱离，避免劣势盘旋
  var tailHit = hasT && age<1.0 && s.hitAge>=0 && s.hitAge<1.4 && r<1250 && Math.abs(pr)>1.7;
  if(tailHit) m.extUntil=view.time+2.6;
  var extending = view.time<m.extUntil && hasT && r<1500 && Math.abs(pr)>0.9;
  if(!hasT || r>1600 || Math.abs(pr)<0.6) m.extUntil=0;

  // 相撞规避
  var ram = hasT && r<150 && closing>260;

  // ---------- 地形/边界 ----------
  var danger=false, dSide=1;
  if(isFinite(view.clearance) && view.clearance<380) danger=true;
  if(view.terrainAhead>0 && isFinite(view.terrainAhead) && s.y-view.terrainAhead<420) danger=true;
  var fan=view.terrainFan;
  if(fan && fan.center && fan.center.eta!=null && fan.center.eta<4.0) danger=true;
  if(danger && fan && fan.left && fan.right){
    if((fan.left.crest||0)<(fan.right.crest||0)-30) dSide=-1; else dSide=1;
  }
  var edgeDanger=isFinite(view.edge) && view.edge<900;

  // ---------- 飞行控制（优先级：地形 > 边界 > 撞机 > 导弹 > 脱离 > 攻击/巡航）----------
  if(danger){
    act.pointer={right:aaClamp(0.7*dSide,-1,1), up:1};
    if(s.speed<175 && s.boost>10) act.boost=true;
    act.flaps=s.speed<205;
  }else if(edgeDanger){
    var er=aaWrap(s.yaw-Math.atan2(s.x,s.z)); // 指向原点
    act.pointer={right:aaClamp(er,-1,1), up:aaClamp(0.08-s.pitch,-0.6,0.6)};
    act.flaps=s.speed<205;
  }else if(ram){
    act.pointer={right:-m.side, up:0.4};
    act.boost=s.boost>10;
  }else if(missileDanger){
    act.pointer={right:aaClamp(1.1*m.side,-1,1), up:aaClamp(-0.35,-0.7,0.5)};
    act.boost=s.boost>12;
    act.flaps=false;
  }else if(extending){
    // 高速脱离：净空充足才小幅俯冲加速，低空保持爬升，避免撞地
    var canDive=(view.clearance||0)>750 && s.y>950 &&
      !(view.terrainAhead>0 && s.y-view.terrainAhead<550);
    var eu=canDive ? aaClamp(-0.3-s.pitch*0.35,-0.8,0.2) : 0.3;
    act.pointer={right:0, up:eu};
    act.boost=s.boost>8;
    act.flaps=false;
  }else if(hasT && age<4.2){
    act.pointer={right:aaClamp(pr,-1,1), up:aaClamp(pu,-1,1)};
    act.flaps=s.speed<205;
    if(s.speed<158 && s.boost>25) act.boost=true;
  }else{
    var up0=s.y<1000?0.16:aaClamp(-s.pitch*1.1,-0.4,0.4);
    act.pointer={right:0, up:aaClamp(up0,-1,1)};
    act.flaps=s.speed<205;
    if(s.speed<145 && s.boost>20) act.boost=true;
  }

  // ---------- 武器（与机动解耦，满足条件就打）----------
  if(hasT && age<1.2 && r<900){
    var aimErr=Math.sqrt(pr*pr+pu*pu);
    if(aimErr<0.04 && s.ammo>0 && !s.overheat && view.inRange!==false) act.fire=true;
  }
  if(s.ammo<=0) act.reload=true;

  // 导弹：中距用青隼；近距优先雨燕（锁定快、离轴宽，首轮实测命中更高）；带距离迟滞
  var rem=lo.remaining||{};
  if(!m.missPref) m.missPref='standard';
  if(hasT && r<900 && (rem.swift||0)>0) m.missPref='swift';
  else if(!hasT || r>1250 || (rem.swift||0)<=0) m.missPref='standard';
  var want=(m.missPref==='swift' && (rem.swift||0)>0) ? 'swift'
          : ((rem.standard||0)>0 ? 'standard' : 'swift');
  if(m.selHold>0) m.selHold--;
  if(want!==lo.selected && m.selHold<=0 && lo.queued==null && (!lo.pending||lo.pending<=0) && (rem[want]||0)>0){
    act.select=want; m.selHold=20;
  }
  var recycleOk=!s.recycle||s.recycle<=0;
  var pendingOk=!lo.pending||lo.pending<=0;
  var selOk=lo.selected===want || !!act.select;
  var hi=(lo.maxRange||3000)*0.82, mn=lo.minRange||0;
  if(hasT && age<2.0 && view.locked===true && r>mn+60 && r<hi && recycleOk && pendingOk && selOk){
    act.missile=true;
  }
  if(flareNow) act.flare=true;

  return act;
}

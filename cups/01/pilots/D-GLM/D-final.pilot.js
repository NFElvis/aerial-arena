/* @aerial-pilot
id: pilot.local.D
callsign: 苍隼-07
author: 参赛席
jet: raven
gun: stream
pack: MMSLFFBB
first: standard
engine: 0.35.5
rules: arena-1v1-r7
*/
// 呼号 苍隼-07 · 逆翎 + 流光机炮 + 青隼/雨燕/长空 + 诱饵 + 加力 · 终版：直接指向 + 稳定射击门
const TAU=Math.PI*2;
function wrap(a){a=a%TAU;if(a>Math.PI)a-=TAU;if(a<-Math.PI)a+=TAU;return a}
function clamp(v,a,b){return v<a?a:v>b?b:v}

var mem={lastFlare:-99,evadeSide:1,evadeUntil:-1};

function pilot(view){
  const s=view.self,t=view.target,o=view.other,now=view.time;
  const act={thrust:1,flaps:false,boost:false,fire:false,missile:false,flare:false,reload:false};
  let pr=0,pu=0;
  const sp=s.speed;
  const vx=s.vx,vy=s.vy,vz=s.vz;

  // ---- 1. 安全优先：地形 / 边界 / 高度 ----
  let safety=false,climb=0;
  if(s.y>4050){pu=-0.5;pr=0;safety=true}
  const fan=view.terrainFan;
  if(fan&&fan.center){
    const eta=fan.center.eta;
    if(eta!==null&&eta<6){
      const L=fan.left?fan.left.crest:0,C=fan.center.crest,R=fan.right?fan.right.crest:0;
      // 选最低列
      pr=L<=R&&L<=C?-0.8:(R<=C?0.8:0);
      if(eta<3.5)pr=0; // 很近：只拉起，不转向未知地形
      climb=eta<3.5?0.9:(eta<5?0.5:0.2);
      safety=true;
    }
  }
  if(view.clearance<300+Math.max(0,-vy)*2.5){climb=0.9;pr*=0.3;safety=true}
  if(view.edge<800){
    const hd=wrap(s.yaw-Math.atan2(s.x,s.z));
    pr=clamp(hd*1.2,-1,1);if(climb<0.3)climb=0.1;safety=true;
  }
  if(safety){
    act.flaps=sp<160;
    act.boost=climb>0.5&&sp<220&&s.boost>15;
    act.pointer={right:clamp(pr,-1,1),up:clamp(climb,-1,1)};
    return act;
  }

  // ---- 2. 来弹规避 ----
  const incoming=view.incoming&&view.incomingTime!==null;
  if(incoming&&view.incomingTime<3.2){
    const it=view.incomingTime;
    if(now>mem.evadeUntil){mem.evadeSide=-mem.evadeSide;mem.evadeUntil=now+2.2}
    const tk=view.target||{right:0,up:0};
    act.pointer={right:clamp(tk.right+mem.evadeSide*(it<1.2?0.45:0.25),-1,1),up:clamp(tk.up-0.15,-1,1)};
    act.thrust=sp>190?-1:1;
    act.flaps=true;
    if(s.flares>0&&s.flareCD<=0&&it<1.0&&now-mem.lastFlare>1.2){act.flare=true;mem.lastFlare=now}
    if(view.visible&&view.target&&view.target.range<820&&Math.abs(view.target.right)<0.12&&Math.abs(view.target.up)<0.08&&s.ammo>0)act.fire=true;
    return act;
  }
  const flareNow=incoming&&s.flares>0&&s.flareCD<=0&&view.incomingTime<1.0&&now-mem.lastFlare>1.2;

  // ---- 3. 追踪 ----
  let right=t.right,up=t.up,range=t.range;
  let closing=0;
  if(view.visible&&o&&AA.valid(o)){
    closing=-((o.x-s.x)*(o.vx-vx)+(o.y-s.y)*(o.vy-vy)+(o.z-s.z)*(o.vz-vz))/Math.max(1,range);
    let tt=range/1560,dx=0,dy=0,dz=0;
    for(let i=0;i<2;i++){dx=o.x+o.vx*tt-s.x;dy=o.y+o.vy*tt-s.y;dz=o.z+o.vz*tt-s.z;tt=Math.hypot(dx,dy,dz)/1560}
    right=wrap(s.yaw-Math.atan2(-dx,-dz));
    up=Math.atan2(dy,Math.hypot(dx,dz))-s.pitch;
  }
  pr=clamp(right,-1,1);pu=clamp(up,-1,1);
  if(Math.abs(right)>1.2){pr=Math.sign(right);pu=clamp(up,-0.4,0.4)} // 目标在后方：水平满舵转向

  if(view.visible){
    if(range<160){pr=-Math.sign(right||1)*0.7;pu=0.1}
    else if(range<260&&closing>250&&Math.abs(right)<0.35){const hi=Math.sign(s.y-o.y||s.x-o.x||1);pu=0.6*hi;pr*=0.3} // 极近才规避相撞
    const gate=Math.max(0.03,0.02+16/Math.max(150,range));
    const err=Math.hypot(right*Math.cos(s.pitch),up);
    if(s.ammo>0&&range<840&&(err<gate||view.inRange))act.fire=true;
    if(s.ammo<=0)act.reload=true;
    const lo=view.loadout;
    const rem=lo&&lo.remaining?(lo.remaining[lo.selected]||0):0;
    if(view.locked&&rem>0&&range<2900&&range>500&&Math.abs(right)<0.3)act.missile=true;
    // 速度管理：格斗减速到 165-190，用襟翼缩小转弯半径
    const want=Math.abs(right)>0.5?165:(range<1300?185:200);
    act.thrust=sp<want-8?1:(sp>want+12?-1:0.5);
    act.boost=sp<140&&s.boost>10;
  }else if(view.lastSeen&&AA.valid(view.lastSeen)){
    const ls=view.lastSeen;
    const dx=ls.x+ls.vx*ls.age*0.5-s.x,dz=ls.z+ls.vz*ls.age*0.5-s.z;
    pr=clamp(wrap(s.yaw-Math.atan2(-dx,-dz)),-1,1);
    pu=clamp(Math.atan2(ls.y-s.y,Math.hypot(dx,dz))-s.pitch,-1,1);
    act.thrust=sp<230?1:0;
  }else{
    // 无信息：巡航等待，保持高度 1500-2500
    if(s.y<1200)pu=0.4;else if(s.y>2800)pu=-0.3;
    act.thrust=sp<230?1:0;
  }
  act.flaps=!act.boost&&(view.visible?Math.abs(t.right)>0.25||sp<170:true);
  act.pointer={right:clamp(pr,-1,1),up:clamp(pu,-1,1)};
  if(flareNow){act.flare=true;mem.lastFlare=now}
  return act;
}

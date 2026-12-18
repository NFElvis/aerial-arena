// 王牌挑战 · 每次开局只创建本席的记忆，挂载和飞行教官与真人相同。
// role 由 src/challengers.ts 写入。独立运行请在名册里导出飞行员文件。
const clip=(n,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,n))
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
const sign=x=>x<0?-1:1

// 入场偏角、俯仰、巡航、弯速、跟飞距离、二次发射等待距离、脱离最长秒数。
// 速度是意向值。飞机是否做得到，还取决于过载、挂载、损伤和高度。
const plan={
  gull:   {lane:.12,  pitch:.025, run:194, corner:151, gap:480, gate:980,  leave:3.5},
  wick:   {lane:0,    pitch:0,    run:196, corner:119, gap:282, gate:0,    leave:1.9},
  post:   {lane:-.13, pitch:.185, run:205, corner:160, gap:610, gate:1040, leave:13.2},
  bell:   {lane:-.09, pitch:.035, run:176, corner:154, gap:625, gate:1000, leave:4.7},
  shear:  {lane:-.17, pitch:-.03, run:201, corner:144, gap:305, gate:0,    leave:2.6},
  needle: {lane:.055, pitch:.225, run:175, corner:156, gap:830, gate:1030, leave:4.7},
  echo:   {lane:0,    pitch:0,    run:196, corner:123, gap:538, gate:0,    leave:2.2},
  forge:  {lane:.095, pitch:-.05, run:189, corner:147, gap:430, gate:0,    leave:3.0}
}[role]
const post=role==='post', wide=role==='bell'||role==='needle'
const slash=role==='shear'||role==='forge', light=role==='wick'||role==='echo'
const station=wide || post
let tempo, prev, seen=-50, cliffUntil=-1, channel=0, returnSide=0
let meeting=-1, split=-1, gap=1, bend=1, lastShot=-50, breakAt=-50, breakSide=1, breakUp=1, breakHold=0
let leg='join', started=-50, duration=0, nextTurn=-1, rise=1, side=1
let pressure=0, repeat=0, lost=0

// 不用被遮住的飞机坐标。先沿最后一眼的航向搜，再回场心交叉搜索。
function seek(v, flare) {
  const {self:a, time:t, lastSeen:p} = v
  const home = wrap(a.yaw - Math.atan2(a.x, a.z))
  prev = null
  let x = 0, h = a.map === 'pillars' ? 1830 : 1270
  if (p) {
    const dt = Math.min(2.8, p.age + .55)
    x = wrap(a.yaw - Math.atan2(a.x-p.x-p.vx*dt, a.z-p.z-p.vz*dt))
    h = clip(p.y + p.vy*dt + 90, 600, 3220)
  } else if (v.edge < 1750 || t-seen > 6 && (seen > 0 || t > 11)) {
    // 失去目视后越过场心再回转。两机都在山后时不要在各自的谷里同向盘旋。
    const high = a.map==='pillars' || a.map==='fjord'
    h = high ? 2420 + 230*tempo : 1420
    const slow = a.speed<127
    const turn = v.edge<1750 || v.edge<6430 && !slow
    x = turn ? clip(home,-.53,.53) : 0
    if (slow && v.edge>1750) h=Math.min(h,a.y+90)
    return {right:clip(x*1.3),up:clip((h-a.y)/1050-2*a.pitch,-.74,.72),thrust:1,
      boost:a.speed<172 && a.boost>1,flare,reload:a.gun!=='laser' && a.ammo<.38*v.loadout.clip}
  }
  const y = (h-a.y)/1000 - 2*a.pitch
  return {right:clip(3*x),up:clip(y),thrust:.7,boost:a.speed<146,flare,
    reload:a.gun!=='laser' && a.ammo < .38*v.loadout.clip}
}

// 枪口随飞机转，弹丸飞出去后不会继承本机速度。
// 先估计弹丸抵达时的交点，再用两次可见的瞄准线求角速度，补偿机头响应。
function line(v, dx, dy, dz) {
  const {self:a, other:b, time:t, target:r}=v
  const k=prev && Math.abs(t-prev.t-.1)<.01?10:0
  const ax=k?clip((b.vx-prev.vx)*k,-95,95):0
  const ay=k?clip((b.vy-prev.vy)*k,-95,95):0
  const az=k?clip((b.vz-prev.vz)*k,-95,95):0
  const laser=a.gun==='laser', heavy=a.gun==='heavy'
  const muzzle=heavy?1140:laser?10800:1560
  let dt=Math.min(1.35,r.range/muzzle),p,q,h
  for(let j=0;j<3;j++){
    const c=dt*dt*.46
    p=dx+b.vx*dt+ax*c
    q=dz+b.vz*dt+az*c
    h=dy+b.vy*dt+ay*c
    dt=clip((Math.hypot(p,q,h)-3.1)/muzzle,0,1.36)
  }
  const bias=v.loadout.pod?.4:1
  const yaw=Math.atan2(-p,-q), pitch=Math.atan2(h,Math.hypot(p,q))
  const m=Math.max(.25,Math.cos(a.pitch)), scale=bias*1.13/Math.max(100,r.range)
  const x=wrap(a.yaw-yaw)+scale*Math.cos(a.bank)/m
  const y=pitch-a.pitch+scale*Math.sin(a.bank)
  const driftX=k?clip(wrap(x-prev.x)*k,-1.7,1.7):0
  const driftY=k?clip((y-prev.y)*k,-1.7,1.7):0
  const wx=k?clip(wrap(prev.yaw-yaw)*k,-.84,.84):0
  const wy=k?clip((pitch-prev.pitch)*k,-.79,.79):0
  const error=Math.hypot(x*m,y)
  const tau=clip(-(m*m*x*driftX+y*driftY)/(.00001+(m*driftX)**2+driftY**2),0,.114)
  const cross=Math.hypot((x+tau*driftX)*m,y+tau*driftY)
  prev={t,x,y,pitch,yaw,vx:b.vx,vy:b.vy,vz:b.vz}
  const lag=(a.jet==='falcon'||a.jet==='raven'?.233:.276)*clip(1.21-error,.2,1)
  const gain=laser?1.72:heavy?1.38:1.32
  const right=x*gain+wx*lag,up=y*gain+wy*lag
  return {right,up,error,cross,driftX,driftY,dt}
}

// 双发离架、补射资格和正在积累的锁定都属于原有的武器系统。
function weapon(v,off,closing) {
  const {self:a,other:b,loadout:l,target:{range:d},time:t}=v
  if (!a.rockets || a.flight || a.salvo) return
  const n=l.remaining || {}
  const soon=d-Math.max(0,closing)
  const long=n.horizon && l.horizonWait<9 && soon>1780 && d<4940
  if (l.retry && n.swift && d<2360) return 'swift'
  if (a.lock && !(a.missile==='horizon' && soon<1570)) return a.missile
  if (role==='echo' && n.twin && !a.departure) return 'twin'
  if (n.nova && d<2520 && b.life<=16) return 'nova'
  if (long && (d>2990 || post && d>2300)) return 'horizon'
  const elapsed=t-lastShot
  if (n.comet) {
    if (d<2300 && d>800 && elapsed<5) return 'comet'
    if (d<3420 && off<.26 && (elapsed<6 && d>780 || d>670 && d<1650 || b.life<=56 && d>930))return 'comet'
  }
  if (role==='echo') {
    if (n.twin && d<2710 && off<.31 && (elapsed<7 || d<1240 || !n.standard)) return 'twin'
    if (n.nova && d<2560 && (b.life<=32 || d<1180 && off<.19)) return 'nova'
  }
  if (plan.gate && n.swift && !n.comet && b.life>(post?50:72) && d<2160 && elapsed<5) return 'swift'
  if (n.swift && (d<1470 || off>.28 && d<2200 || !n.standard && d<2400)) return 'swift'
  if (n.standard && d<3170) return 'standard'
  if (n.twin && d<2800) return 'twin'
  if (n.nova && d<2640) return 'nova'
  if (long) return 'horizon'
  if (n.comet && d<2680) return 'comet'
  if (n.swift) return 'swift'
}

function trigger(v, sight, closing, off) {
  const {self:a,other:b,target:{range:d}} = v
  if (a.departure && a.departure/60>lastShot) {
    lastShot = a.departure/60
  }
  const select = weapon(v, off, closing)
  const margin = Math.min(.07,6/Math.max(d,1))
  // 雷鸣不能只看下一瞬会不会掠过准线。横摆尚未收住时，再等一个决策步。
  const lead = a.gun==='heavy'?sight.cross+.08*Math.max(0,sight.error-sight.cross):sight.cross
  const heavy = a.gun==='heavy', laser = a.gun==='laser', rotary = a.gun==='stream'
  const limit = heavy?1390:laser?1050:rotary?860:1160
  const pod = !!v.loadout.pod && d<=880 && lead<.053+margin
  let fire = lead<.085+margin
  if (laser) fire = lead<(a.heat>68?.008:.029)+margin
  if (heavy) fire = (a.charge>=44 || b.life<=6) && lead<.0018+margin*.69
    && (sight.error<.003+margin*.6 || sight.error<lead+.004)
  if (rotary) fire = lead<(a.heat>70?.036:.096)+margin
  const reload = !laser && (d>limit+475 || off>1.8 && closing<0)
    && a.ammo<v.loadout.clip*.4
  // 如果上一轮没压低对手机况，留住已经攒好的锁定。斜切目标和近身补射立即放行。
  const wait=plan.gate && select!=='horizon' && select!=='twin' && d>plan.gate && d<2350 &&
    closing>(post?184:216) && off<(post?.32:.51) && b.life>58 && a.life>45 && a.departure && v.time-lastShot<6.1
  const ready=!!select && !wait && d>95 && off<(select==='swift'?.52:select==='comet'?.26:.343)
  const inRange=heavy?sight.dt*1140<=limit:d<=limit
  return {select,missile:ready,pod,fire:pod || inRange && !a.overheat && !a.reload && fire,reload}
}

// 航向和速度并不总是重合。计算追赶速度、对方机头朝向和预计交会间距。
function geometry(a,b,d,r) {
  const x=b.x-a.x, y=b.y-a.y, z=b.z-a.z
  const vx=b.vx-a.vx, vy=b.vy-a.vy, vz=b.vz-a.vz
  const closing=-(x*vx+y*vy+z*vz)/d
  const facing=-(x*b.vx+y*b.vy+z*b.vz)/(d*Math.max(1,b.speed))
  const nose=clip((Math.cos(b.pitch)*(x*Math.sin(b.yaw)+z*Math.cos(b.yaw))-Math.sin(b.pitch)*y)/d)
  const off=Math.hypot(r.right*Math.cos(a.pitch),r.up)
  const cpa=clip(closing*d/Math.max(1,vx*vx+vy*vy+vz*vz),0,2.1)
  const miss=Math.hypot(x+cpa*vx,y+cpa*vy,z+cpa*vz)
  return {x,y,z,vx,vy,vz,closing,facing,off,nose,cpa,miss}
}

// 先根据速度差决定追赶或减速，再给招牌机动与紧急动作让位。
function track(v,g,sight) {
  const {self:a,other:b,target:r}=v
  const {off,facing,closing}=g, d=r.range, s=a.speed
  const near=role==='forge'||role==='bell'?161:157
  let x=sight.right, y=sight.up, speed=d>1900?(post?196:plan.run):near
  let boost=s<129, flaps=false
  if (off>.30 && d<2950) {
    speed=plan.corner+14
    flaps=s>plan.corner-(a.flaps?19:6)
    boost=s<plan.corner
    if(Math.abs(x)>1.03) y=clip(g.y/790,-.27,.26)-a.pitch
    // 保持现有压坡穿过机尾的 ±180° 接缝，不要来回翻翼。
    if(Math.abs(r.right)>2.42 && Math.abs(a.bank)>.65) x=-sign(a.bank)
  } else if (d<1450 && facing<-.23) {
    speed=clip(b.speed+.26*(d-plan.gap),light?102:111,293)
    flaps=s>speed+10
    boost=d>plan.gap+180 && closing<15 && s<speed-10 || s<108
  } else if (d>=1350 && facing<-.33) {
    speed=clip(b.speed+58,191,310)
    boost=s<speed-9 && (a.boost>18 || a.boosting && s<130)
  }
  if (post && closing>170 && d<2760 && d>425 && off<.64) {
    speed=279
    boost=s<262 && a.boost>33
  }
  if (d<176 && facing<-.18 && closing>3 && closing<86 && off<1.37 && v.clearance>310) {
    speed=96
    flaps=s>105
    boost=false
  }
  if(!light && closing>155 && off<.84 && g.nose>.57 && v.edge>1350 && a.y>485) {
    if (wide && d>3850) {
      // 侧进场，朝下一段的提前点重新收敛。有遮挡时不靠猜测继续绕行。
      const spread=clip((d-3850)/1440,0,1)
      x=r.right+sign(plan.lane)*(.52+.16*tempo)*spread
      y=r.up+plan.pitch*spread
    } else if(!wide && !a.departure && d>3750 && !v.incoming){
      const u=clip((d-3750)/1360,0,1)
      x=r.right+plan.lane*u
      y=r.up+(plan.pitch-a.pitch-r.up)*u
      speed=plan.run
    } else if (wide && d<2850 && d>1360 && a.departure && !v.incoming){
      x=r.right+sign(plan.lane)*.27*clip((d-1360)/1190,0,1)
      y=r.up+plan.pitch*.31
    }
  }
  // 剪霞在港区入口沿净空下降。前方高楼、来弹或视线丢失会立即中断。
  if (role==='shear' && a.map==='city' && !a.departure && !v.incoming && closing>130 && d>3570 &&
      v.terrainAhead<120 && v.clearance>275 && !v.obstacleAhead) {
    x=clip(r.right,-.12,.12)
    y=clip((v.terrainAhead+212-a.y)/890,-.25,.11)-a.pitch
  }
  return {x,y,speed,boost,flaps}
}

// 四种意图：跟进、加速拉开、抢先压坡、反向剪切。每次决策都重查距离与安全余量。
function maneuver(v,g,p,floor,eta) {
  const {self:a,other:b,time:t,target:r}=v
  const {off,facing,closing,nose}=g
  const d=r.range, s=a.speed, quiet=Math.min(a.hitAge,b.hitAge,t)
  const rear=nose>.65 && off>1.72 && d<920
  pressure=rear?Math.min(8,pressure+.1):Math.max(0,pressure-.21)
  lost=off<.44 || d>2070 || quiet<.15?0:lost+.1
  if(t>=started+duration || floor<260 || v.edge<945 || leg==='run' && d>3020 ||
    leg==='turn' && t>started+.83 && off<.43 || leg==='cut' && (off<1 || d>1060))leg='join'

  // 两机确实打不出战果才破圈。刚取得后位时不为了定时动作扔掉准线。
  const slow=quiet>6.8+tempo*4 && (v.closeTime>5.5 || Math.abs(a.turnArc)>4.5 || quiet>16)
  const stuck=slow && off>.48 && d<1580 && lost>3.2
  const fastPass=post && d<460 && closing>164 && s>167 && v.edge>3000
  const force=rear && (d<412 && closing>12 && pressure>1.04 || pressure>4.2 && d<660)
  const finish=s<=b.speed+80 && b.life<=(a.gun==='heavy'?22:26) && off<.22 && d>256
  const lead=light?1.36:role==='forge'||role==='needle'?1.56:1.13
  const offer=!finish && d<755 && closing>199 && facing>.57 && d<Math.max(302,closing*lead)
  const open=leg==='join' && t>nextTurn && floor>305 && v.edge>1450 && s>102 &&
    !a.salvo && !(off<.37 && facing<-.38)
  if (open && (fastPass || offer || force || stuck)) {
    started=t
    side=sign(Math.abs(a.bank)>.54?-a.bank:r.right)
    rise=floor>690 && a.y>b.y+35?-1:1
    if (fastPass || stuck && !force && !light && (station||repeat%2)) {
      leg='run'
      duration=clip((v.edge-1280)/310,1.8,plan.leave)+tempo
      if(a.y>2540 || stuck && floor>760)rise=-1
      else if(post)rise=1
    } else if(force || stuck && repeat%2) {
      leg='cut'
      duration=slash?1.36:light?1.45:1.8
      rise=floor>584 && a.vy>0?-1:1
    } else {
      leg='turn'
      duration=offer?2.08:1.2
      if(!offer)side*=-1
    }
    repeat++
    nextTurn=t+duration+(force?5.7:7.24+tempo*2)
  }
  if(leg==='run' && (off>.66 || d<730)) {
    // 脱离时如果身后仍有威胁，改变航向，不把直线送给下一发。
    p.x=eta<1.45?side*.51:.014*side
    p.y=(eta<1.16 && floor>553?-.29:rise<0 && floor>620?-.14:.17)-a.pitch
    p.speed=post?344:289
    p.flaps=false
    p.boost=a.boost>9 && s<p.speed-7
  } else if (leg==='turn') {
    p.x=side
    p.y=wide || role==='forge'?(rise>0?.22:-.27)-a.pitch:clip(g.y/820,-.22,.28)-a.pitch
    p.speed=plan.corner+12
    p.flaps=s>plan.corner-15
    p.boost=s<plan.corner
  } else if (leg==='cut') {
    p.x=-side*.87
    p.y=(rise<0 && floor>495?-.49:.44)-a.pitch
    p.flaps=s>107
    p.speed=closing>14?99:plan.corner
    p.boost=s<111
  }
}

// 普通对局沿用原有节奏。比赛只使用本席的随机序列，和双方出生点独立。
function pilot(v) {
  tempo ??= v.self.style ?? Math.random()
  const cmd=fly(v), a=v.self
  // 按住已经用尽的加力不会回充。正在使用时不打断，重新点火前先留一段储备。
  if (cmd.boost && (a.boost<=0 || a.engine>=1 || a.drain>0 || !a.boosting && a.boost<13))cmd.boost=false
  return cmd
}

function fly(v) {
  const {self:a, other:b, time:t, target:r} = v
  const floor=Math.min(v.clearance,a.y-v.terrainAhead)
  const down=Math.max(0,-a.vy)
  const rocks=a.map==='pillars'||a.map==='fjord'
  // 慢机绕开山脊需要更多余量。群岛高速大弯会把盲侧的山头迅速带到机头前。
  const ridge=a.map==='fjord' && a.speed<132 && (a.boost<18 || a.engine>.45)
  const island=a.map==='coast' && v.terrainAhead>150 && a.speed>155 && Math.abs(a.bank)>.48
  const pad=ridge?390:island?245:a.map==='fjord'?355:rocks?306:a.map==='canyon'||a.map==='city'?245:189
  const low=floor<pad+down*(1.52+down/85)+
    (rocks?Math.max(0,a.speed-150)*1.12+a.wing*204:0) || !!v.obstacleAhead
  const threat=v.incoming && v.incomingRange!==null ? v.incomingRange : Infinity
  const eta=v.incomingTime??Infinity
  const heavy=v.incomingType==='nova'||v.incomingType==='horizon'
  const release=v.incomingCount>1?.46:heavy?(light||slash?.71:.47):role==='echo'||role==='shear'?.5:role==='bell'?.66:.58
  const flare=(eta<Infinity?eta<=release:threat<570) && !a.flareCD && a.flares>0
  const crossing=v.visible && r.range<240 && !v.obstacleAhead && floor>105+down*1.6 && v.clearance>290
  if ((low && !crossing) || t<cliffUntil) {
    prev=null
    leg='join'
    // 峡湾的外侧山脊高度会超过受损机的爬升能力，爬不动就往谷心转。
    const home=wrap(a.yaw-Math.atan2(a.x,a.z))
    const slow=a.speed<118 && a.vy>=0
    const climb=slow?clip((.2-a.pitch)*2.6,-.32,.83):1
    // 尖峰正挡路时，朝较低的翼侧偏转并保持一段时间，避免逐帧改向。
    const hills=v.terrainLanes
    if (a.map==='pillars' && hills && t>cliffUntil && floor<130 &&
        Math.abs(hills.left-hills.right)>90 && hills.center>Math.min(hills.left,hills.right)+30) {
      channel=hills.left>hills.right?1:-1
      cliffUntil=t+2.1
    }
    const steer=t<cliffUntil?channel:a.map==='fjord' && (a.speed<150 || floor<0) && Math.abs(home)>.4 ? clip(home*1.85)*.82:0
    return {right:steer,up:climb,thrust:1,
      flaps:a.speed>70 && a.speed<153,boost:a.speed<174,flare,
      missile:v.visible && r.range>125 && Math.abs(r.right)<.32 && Math.abs(r.up)<.32}
  }
  // 低速爬到对手上方后先卸载。保持大坡度时，即使给下压也可能继续爬升。
  const hanging=a.speed<111 && a.pitch>.46 && a.vy>12 && floor>360
  if ((a.speed<83 || hanging) && v.clearance>246 && (!v.visible || r.range>96)){
    prev=null
    return {right:0,up:clip((-.1-a.pitch)*2),thrust:1,boost:true,flare}
  }
  if (!v.visible) {
    pressure=lost=0
    leg='join'
    return seek(v,flare)
  }
  seen=t
  const d=Math.max(.1,r.range)
  const g=geometry(a,b,d,r)
  const {x:dx,y:dy,z:dz,vx:ux,vy:uy,vz:uz,closing,facing,off,cpa,miss}=g
  const sight=line(v,dx,dy,dz)
  const weapons=trigger(v,sight,closing,off)
  const p=track(v,g,sight)
  maneuver(v,g,p,floor,eta)
  let {x,y,speed,boost,flaps}=p, stick=false
  const head=wrap(a.yaw-Math.atan2(a.x,a.z))
  const dry=!a.flares || a.flareCD>12 && a.flareAge>.68
  const long=v.incomingType==='horizon'
  const steady=g.nose>.91 && Math.abs(b.bank)<.41
  // 正要进入重炮射程时，若对方仍直飞、已有优势，孤针会押一次先手。
  const trade=role==='needle' && dry && v.incomingType==='swift' && a.life>52 &&
    b.life<=62 && steady && closing>178 && d<2460 && sight.error<.14 && !a.reload
  const early=trade?0:post?(dry?1.54:heavy?1.29:1.08):dry?1.42:heavy?1.17:1.04
  if (eta<early && eta>.23 && !a.salvo && t>breakAt+1.65 && floor>255 &&
      off<(station?.84:.61) && d>(station?572:740)) {
    breakAt=t
    breakSide=sign(Math.abs(a.bank)>.3?-a.bank:x)
    breakUp=floor>685 && a.pitch<-.11?-1:1
    breakHold=post?(dry?1.12:long?1.07:.85):wide?(dry?.72:long?.84:.85):role==='gull'?.58:role==='forge'?.63:.72
  }
  if (t<breakAt+breakHold && d>(station?455:630) && (station || off<.71)) {
    x=breakSide*(post?.72:wide?.42:role==='gull'?.475:role==='forge'?.43:.39)
    y=(breakUp<0 && floor>490?(station?-.42:-.19):(station?.51:.32))-a.pitch
    boost=a.speed<157
    flaps=a.speed>155
  }

  // 接近预估交叉点时锁住上下分离方向，交错前不来回换边。
  // 苍鲸滚转较慢。双方都提早判断，采用同一时间尺度推算哪一方在上。
  // 大仰角爬升中，先要卸掉上升速度才拉得开上下间隔，提前开始分离。
  const steep=a.pitch>1.02 && a.vy>85 || b.pitch>1.02 && b.vy>85
  // 先由两架飞机都看得见的相对运动决定让路方向，再按本机的响应安排拉杆。
  // 各自到拉杆时才预测，微小的高度差可能在两次判断之间翻转。
  const reaction=steep?1.82:a.jet==='orca'||b.jet==='orca'?1.51:role==='needle'||role==='forge'?1.34:1.23
  if (closing>8 && miss<66 && cpa>0 && (cpa<(steep?1.82:1.52) || d<128)) {
    if (t>meeting) {
      const future=dy+uy*cpa*.86
      gap=(Math.abs(future)>1?future<0:dx>0 || dx===0 && dz>0)?1:-1
      bend=sign((dx+ux*cpa)*Math.cos(a.yaw)-(dz+uz*cpa)*Math.sin(a.yaw))
    }
    meeting=t+.35
    if(cpa<reaction || d<128)split=t+.35
  }
  if (t<split && closing>-22) {
    const high=gap>0 || floor<155+down*1.6
    y=(high?.53:-.43)-a.pitch*.45
    x=leg==='turn'?side*(role==='needle'||role==='forge'?.34:.73):-bend*.045
    flaps=leg!=='run' && a.speed>133
    stick=false
  }
  // 慢速尾追时相对速度很小。双方保持爬升会把两架机叠在同一条线上。
  if (d<97 && facing>.58 && off>1.7 && (closing>2 || d<44) && floor>310) {
    x=0
    y=-.47-a.pitch
    flaps=false
    boost=true
    speed=184
    stick=true
  }
  if ((a.y>3550 && a.vy>0) || a.y>3900) y=Math.min(y,-.39)
  if (d>130 && v.edge<(a.speed*4+245) && Math.abs(head)>1.35 && (off>.35 || d>1100)) {
    if (!returnSide) returnSide=sign(head)
    x=returnSide
    flaps=a.speed>141
    speed=139
    boost=false
    stick=true
  } else returnSide=0
  const fine=Math.abs(x)<.26 && Math.abs(y)<.24
  return {
    ...weapons, pointer:!stick || fine ? {right:clip(x),up:clip(y)} : undefined,
    right:clip(x*3.2),up:clip(y*3),
    thrust:clip(.19+.04*(speed-a.speed)+.46*a.load-.021*a.speedRate),
    boost,flaps,flare
  }
}

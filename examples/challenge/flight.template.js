// 王牌挑战 · 与玩家共用飞行教官和八个挂点。每局只有本机记忆。
// role 由 src/challengers.ts 写入。想单独运行时，用名册导出的完整文件。
const clip = (n, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, n))
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))
const sign = x => x < 0 ? -1 : 1
// 进场先拉出侧向或高度差，留出压回锁定区的距离。山谷或丢失目视时随时中止。
// 俯仰、偏角、目标速度、归队距离。界鸥先稳住准线，驰笺留加力到交会才用。
const ingress={
  wick:[.074,.10,173,4000],
  bell:[.05,-.16,180,3900],
  needle:[.23,.07,201,3810],
  echo:[.13,.18,195,3390],
  forge:[-.055,.16,187,4020]
}[role]
let sprint=0, cliffUntil=-1, channel=0
let prev, start = -50, side = 1, reset = -50, rise = 1, hold = 0
let split = -1, gap = 1, bend = 1, seen = -50, returnSide = 0
let lastShot = -50, lastGroup, breakAt = -50, breakSide = 1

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

// 弹丸不继承本机速度。分别估算飞行时间与本机从当前姿态压到提前点的时间。
function line(v, dx, dy, dz) {
  const {self:a, other:b, time:t, target:r} = v
  const k = prev && Math.abs(t-prev.t-.1)<.01 ? 10 : 0
  const ax = k ? clip((b.vx-prev.vx)*k,-100,100) : 0
  const ay = k ? clip((b.vy-prev.vy)*k,-100,100) : 0
  const az = k ? clip((b.vz-prev.vz)*k,-100,100) : 0
  const muzzle = a.gun==='heavy'?1140:a.gun==='laser'?10800:1560
  const range = s => Math.hypot(dx+b.vx*s,dy+b.vy*s,dz+b.vz*s)
  const dt = Math.min(1.3, range(r.range/muzzle)/muzzle)
  const bearing = (s,lag) => {
    const c = Math.min(.5,s*s*.41)
    const u=dx+b.vx*s-a.vx*lag+ax*c, w=dz+b.vz*s-a.vz*lag+az*c
    return [wrap(a.yaw-Math.atan2(-u,-w)),
      Math.atan2(dy+b.vy*s-a.vy*lag+ay*c,Math.hypot(u,w))-a.pitch]
  }
  const [x,y] = bearing(dt,0)
  const m = Math.cos(a.pitch)
  const driftX = k ? clip(wrap(x-prev.x)*k,-1.3,1.3) : 0
  const driftY = k ? clip((y-prev.y)*k,-1.3,1.3) : 0
  const error = Math.hypot(x*m,y)
  const tau = clip(-(m*m*x*driftX+y*driftY)/(.00001+(m*driftX)**2+driftY**2),0,.103)
  const cross = Math.hypot((x+tau*driftX)*m,y+tau*driftY)
  prev = {t,x,y,vx:b.vx,vy:b.vy,vz:b.vz}
  const lag = a.gun==='laser'?clip(.16+error*.13,0,.51):clip(.13+error*.19,.13,.32)
  const [right,up] = bearing(dt+lag,lag)
  const gain=a.gun==='laser'?1.7:a.gun==='heavy'?1.18:1
  return {right:right*gain,up:up*gain,error,cross,driftX,driftY,dt}
}

// 先看还能不能在本轮相遇中完成锁定，保留已在追的组和雨燕的补射。
function weapon(v, off, closing) {
  const {self:a, other:b, loadout:l, target:{range:d}, time:t} = v
  if (!a.rockets || a.flight || a.salvo) return
  const n = l.remaining || {}
  const soon = d - Math.max(0,closing)
  const long = n.horizon && l.horizonWait<9 && soon>1780 && d<4940
  if (l.retry && n.swift && d<2360) return 'swift'
  if (a.lock && !(a.missile==='horizon' && soon<1570)) return a.missile
  if (n.nova && d<2520 && b.life<=16) return 'nova'
  if (long && (d>2990 || role==='post' && d>2300)) return 'horizon'
  if (n.comet && ((lastShot>0 && t-lastShot<6 && d>780) || d>670 && d<1650 || b.life<=56 && d>930) && d<3420 && off<.26) return 'comet'
  if (role==='echo') {
    if (n.twin && d<2710 && off<.31 && (t-lastShot<7 || d<1240 || !n.standard)) return 'twin'
    if (n.nova && d<2560 && (b.life<=32 || d<1180 && off<.19)) return 'nova'
  }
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
    lastGroup = a.missile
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
  if (heavy) fire = (a.charge>=44 || b.life<=6) && lead<.009+margin
    && (sight.error<.012+margin || sight.error<lead+.012)
  if (rotary) fire = lead<(a.heat>70?.036:.096)+margin
  const reload = !laser && (d>limit+475 || off>1.8 && closing<0)
    && a.ammo<v.loadout.clip*.4
  return {select,missile:!!select && d>95 && off<(select==='swift'?.52:select==='comet'?.26:.343),
    pod,fire:pod || d<=limit && !a.overheat && !a.reload && fire,reload}
}

// 八种入弯。可中断，转弯中目标重新进入射界时就松开大杆。
function approach(v, sight, closing, off, facing, floor) {
  const {self:a,other:b,time:t,target:r} = v
  const d=r.range, s=a.speed
  let x=sight.right, y=sight.up, speed=d>1900?202:148
  const recover=role==='shear'||role==='post'||role==='forge'?104:role==='bell'?101:121
  let boost=s<recover, flaps=false, stick=false
  const ready=t>start+9 && t>reset+4 && v.edge>1080
  const turn=off>.43
  const bank=sign(r.right)
  if (role==='gull') {
    if (ready && d<1670 && d>690 && closing>210 && off<.38) start=t
    if (t<start+1.35 && closing>40) {
      x=t-start<.56?0.61:-0.61
      y=clip(r.up,-.18,.18)
      speed=181
    } else if (turn) {
      flaps=s>112 && s<214
      speed=123
    }
  } else if (role==='wick') {
    if (ready && d<610 && closing>148) { start=t; side=bank }
    if (t<start+4.4 && (t<start+.85 || off>.48)) {
      x=side
      y=-.72*a.pitch+clip((b.y-a.y)/780,-.24,.31)
    }
    if (t<start+4.4 || off>.32) {
      speed=112
      flaps=s>(a.flaps?100:117)
      boost=s<101
      stick=true
    } else if (d<2200) speed=136
    if (d<375 && off<.36 && facing<.18 && s>94 && (Math.abs(b.bank)>.58||Math.abs(a.bank)>.6)){speed=101;flaps=s>102;boost=false}
  } else if (role==='post') {
    if (ready && d<555 && closing>145 && s>148 && v.edge>1870) {
      start=t; side=bank
      sprint=clip((v.edge-1380)/309,2.4,10.7)
    }
    if (t<start+sprint && v.edge>1420 && d<3140) {
      speed=355
      boost=s<343 && a.boost>14
      x=.02*side
      y=(a.y<2600?.28:-.21)-a.pitch
    } else if (turn) {
      speed=151
      flaps=s>115 && s<224
      stick=true
    } else if (d>1330) {
      speed=d>3180?181:263
      boost=s<253 && a.boost>37 && d<2910
    }
  } else if (role==='bell') {
    if (ready && d<570 && closing>155 && off<.69) { start=t; side=bank }
    if (t<start+3.8 && (t<start+1.6 || off>.67)) {
      x=side
      y=clip((b.y-a.y)/820,-.28,.32)-a.pitch
    }
    if (t<start+3.8 || turn) {
      speed=128
      flaps=s>(a.flaps?106:115)
      stick=true
    } else if (d<2280) speed=158
  } else if (role==='shear') {
    if (ready && floor>445 && (d<685 && closing>177 && off<.48 && (a.rockets || off>.12) ||
        d<535 && facing>.78 && off>1.9 && closing>22)) {
      start=t; side=-bank
    }
    if (t<start+1.7) {
      const first=t<start+0.5
      x=first?side:-side
      y=(first && floor>400?-.31:.5)-a.pitch
      speed=first?164:129
      flaps=!first
    } else if (turn) {
      speed=126
      flaps=s>107 && s<220
      stick=true
    }
  } else if (role==='needle') {
    if (ready && d<2360 && d>1830 && closing>144 && off<.36) start=t
    if (t<start+1.44 && d>1480) {
      y=clip(r.up+.23,-.28,.46)
      speed=177
    } else if (turn) {
      speed=139
      flaps=s>136
      stick=true
    } else if (d<1380) {
      // 留出雷鸣的提前点，让对方穿过瞄线，避免顶着残余滚转打空。
      speed=clip(b.speed+22,128,184)
      x+=clip(.065*sight.driftX,-.055,.055)
      y+=clip(.065*sight.driftY,-.055,.055)
    }
    // 留出重炮的射距。低速接近同向目标时卸掉速度，避免追进对方的尾流。
    if (d<175 && facing<-.18 && closing>3 && closing<86 && off<1.37 && floor>310) {
      speed=96
      flaps=s>105
      boost=false
    }
  } else if (role==='echo') {
    if (ready && d<1490 && closing>150 && off<.4) { start=t; side=-bank }
    if (t<start+1.13 && !a.salvo) {
      x=side*.52
      y=(floor>620?-.17:.16)-a.pitch
    } else if (turn) {
      speed=122
      flaps=s>114
      stick=true
    } else if (lastGroup==='standard' && t-lastShot<6) speed=174
    if (a.salvo) { x=r.right; y=r.up }
  } else if (role==='forge') {
    if (ready && d<530 && closing>170) { start=t; side=bank }
    if (t<start+2.1 && (t<start+.67 || off>.52)) {
      x=side
      y=clip((b.y-a.y)/720,-.34,.38)-a.pitch
    }
    if (turn || t<start+2.1) {
      speed=131
      flaps=s>115
      stick=true
    } else if (d<1220 && facing<.1) {
      speed=clip(b.speed+(d-430)*.23,112,234)
      flaps=d<504 && closing>27
      boost=d>720 && closing<12 && a.boost>25
    }
  }
  if (ingress && !a.departure && d>ingress[3] && closing>180 && floor>450 && off<.5) {
    x=r.right+ingress[1]
    y=ingress[0]-a.pitch
    speed=ingress[2]
  }
  return {x,y,speed,boost,flaps,stick}
}

// 普通对局沿用原有节奏。比赛只使用本席的随机序列，和双方出生点独立。
let tempo
function pilot(v) {
  tempo ??= v.self.style ?? Math.random()
  const cmd=fly(v), a=v.self
  // 按住已经用尽的加力不会回充。正在使用时不打断，慢速重新点火前先留一段储备。
  if (cmd.boost && !a.boosting && a.boost<13 && a.speed<130) cmd.boost=false
  return cmd
}

function fly(v) {
  const {self:a, other:b, time:t, target:r} = v
  const floor=Math.min(v.clearance,a.y-v.terrainAhead)
  const down=Math.max(0,-a.vy)
  const rocks=a.map==='pillars'||a.map==='fjord'
  // 慢机绕开山脊需要更多余量。群岛高速大弯会把盲侧的山头迅速带到机头前。
  const ridge=a.map==='fjord' && a.speed<117 && (a.boost<18 || a.engine>.45)
  const island=a.map==='coast' && v.terrainAhead>150 && a.speed>155 && Math.abs(a.bank)>.48
  const pad=ridge?390:island?245:a.map==='fjord'?300:rocks?282:161
  const low=floor<pad+down*(1.52+down/85)+
    (rocks?Math.max(0,a.speed-150)*1.12+a.wing*204:0) || !!v.obstacleAhead
  const threat=v.incoming && v.incomingRange!==null ? v.incomingRange : Infinity
  const eta=v.incomingTime??Infinity
  const heavy=v.incomingType==='nova'||v.incomingType==='horizon'
  const release=v.incomingCount>1?.46:heavy?.71:role==='echo'||role==='shear'?.5:role==='bell'?.66:.58
  const flare=(eta<Infinity?eta<=release:threat<570) && !a.flareCD && a.flares>0
  const crossing=v.visible && r.range<240 && !v.obstacleAhead && floor>105+down*1.6 && v.clearance>290
  if ((low && !crossing) || t<cliffUntil) {
    prev=null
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
  if (!v.visible) return seek(v,flare)
  seen=t
  const d=Math.max(.1,r.range), dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z
  const ux=b.vx-a.vx, uy=b.vy-a.vy, uz=b.vz-a.vz
  const closing=-(dx*ux+dy*uy+dz*uz)/d
  const facing=-(dx*b.vx+dy*b.vy+dz*b.vz)/(d*Math.max(1,b.speed))
  const off=Math.hypot(r.right*Math.cos(a.pitch),r.up)
  const sight=line(v,dx,dy,dz)
  const weapons=trigger(v,sight,closing,off)
  let {x,y,speed,boost,flaps,stick}=approach(v,sight,closing,off,facing,floor)
  const head=wrap(a.yaw-Math.atan2(a.x,a.z))

  // 只消耗一次僵局，避免两机同步直飞再回到同一个弯里。
  const quiet=Math.min(a.hitAge,b.hitAge,t)
  // 一直在射击却没有得分时，转到目标另一条航线上再进攻。
  if (quiet>16 && d<810 && !a.rockets && off<.32 && a.speed>91 && facing<.25){
    speed=clip(b.speed-.09*(480-d),102,174)
    flaps=d<330 && a.speed>104
    if(a.gun==='stream' && d<530){
      x=sight.right*1.45
      y=sight.up*1.46
    }
  }
  const arc=Math.max(Math.abs(a.turnArc),Math.abs(v.observed.arc))
  const circling=arc>4.95 || v.closeTime>7 || quiet>24 && t>31
  if (t>reset+14+(quiet>21?4.5:0) && quiet>6.9+4.3*tempo && d<1790 && (off>.68 || (quiet>16 && d<400 && v.closeTime>6)) && circling &&
      v.edge>1550 && a.speed>84 && t>start+3.6) {
    reset=t
    hold=(quiet>21?3.35:0)+(role==='post'?3.9:role==='bell'?3.45:role==='wick'?1.85:2.65)+tempo*.83
    rise=floor>780 && (quiet>19||a.y>Math.max(850,b.y+20))?-1:1
  }
  if (t<reset+hold && v.edge>990 && (off>.43 || d<415) && quiet>3 && d<(quiet>22?2420:1830)) {
    x=off>1.95 && d<380 ? -.43*sign(r.right) : 0
    y=((rise<0 && floor>570?-.26:.32)-a.pitch)
    speed=role==='post'?298:220
    flaps=false
    stick=false
    boost=a.boost>8 && a.speed<speed
  }

  // 只用公开警报。高速机先脱离，重炮手愿意多抢一拍，失去诱饵后提前让出准线。
  const dry=!a.flares || a.flareCD>12 && a.flareAge>.68
  const early=dry?1.63:heavy?1.28:role==='post'||role==='bell'?1.19:role==='needle'?.83:1.06
  if (eta<early && eta>.21 && !a.salvo && t>breakAt+2.1 &&
      off<.91 && d>565 && floor>260 && !v.obstacleAhead) {
    breakAt=t
    breakSide=sign(Math.abs(a.bank)>.3?-a.bank:x)
  }
  if (t<breakAt+1.08 && d>435) {
    x=breakSide*(role==='post'?.95:.68)
    y=(floor>730 && a.pitch<-.12?-.49:.52)-a.pitch
    stick=false
    flaps=a.speed>155
    boost=a.speed<159
  }

  // 由相对速度估算最近点。锁住上下分离方向，交错前不来回换边。
  // 苍鲸滚转较慢。双方都提早判断，采用同一时间尺度推算哪一方在上。
  // 大仰角爬升中，先要卸掉上升速度才拉得开上下间隔，提前开始分离。
  const steep=a.pitch>1.02 && a.vy>85
  const cpa=clip(closing*d/Math.max(1,ux*ux+uy*uy+uz*uz),0,1.92)
  const miss=Math.hypot(dx+cpa*ux,dy+cpa*uy,dz+cpa*uz)
  if (closing>8 && miss<66 && cpa>0 && (cpa<(steep?1.82:a.jet==='orca'||b.jet==='orca'?1.62:1.47) || d<128)) {
    if (t>split) {
      const future=dy+uy*cpa*.86
      gap=(Math.abs(future)>1?future<0:tempo>.5)?1:-1
      bend=sign((dx+ux*cpa)*Math.cos(a.yaw)-(dz+uz*cpa)*Math.sin(a.yaw))
    }
    split=t+.35
  }
  if (t<split && closing>-22) {
    const high=gap>0 || floor<155+down*1.6
    y=(high?.53:-.43)-a.pitch*.45
    x=-bend*.045
    flaps=a.speed>133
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

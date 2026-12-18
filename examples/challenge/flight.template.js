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
  bell:   {lane:-.09, pitch:.035, run:180, corner:129, gap:475, gate:1000, leave:4.7},
  shear:  {lane:-.17, pitch:-.03, run:201, corner:144, gap:305, gate:0,    leave:2.6},
  needle: {lane:.055, pitch:.225, run:175, corner:156, gap:830, gate:1030, leave:4.7},
  echo:   {lane:0,    pitch:0,    run:196, corner:123, gap:538, gate:0,    leave:2.2},
  forge:  {lane:.095, pitch:-.05, run:189, corner:147, gap:430, gate:0,    leave:3.0}
}[role]
const post=role==='post', wide=role==='bell'||role==='needle'
const slash=role==='shear'||role==='forge', light=role==='wick'||role==='echo'
const station=wide || post
// 公开航图上的谷底巡航高度和越岭高度。按当前视线和实际净空选层。
// 烛尾、剪霞借山脚缩短交会，孤针从上方找长射界，重机留退出通道。
const bands={
  coast:[215,560,1040], canyon:[235,455,815], fjord:[240,445,1180],
  city:[215,350,640], caldera:[355,705,1410], pillars:[1040,1250,1770]
}
let initial, corridor=0, holdLane=0, routeHeight=0, recover=0, climbTurn=0
function readMap(v) {
  const {self:a,time:t}=v
  const beam={crest:v.terrainAhead,near:v.terrainAhead,eta:null}
  const f=v.terrainFan || {left:beam,center:beam,right:beam}
  initial ??= a.yaw
  const [low,mid,top]=bands[a.map]
  const high=role==='needle' || role==='bell' && a.map!=='city' ||
    post && (a.map==='caldera'||a.map==='pillars')
  routeHeight=high?top:role==='shear' || light?low:mid
  const extra=a.jet==='orca'?75:post?45:0
  const reserved=(a.map==='pillars'?214:a.map==='fjord'?144:a.map==='canyon'?182:125)+extra+Math.max(0,a.speed-175)*.7+115*a.wing
  const margin=Math.max(0,-a.vy)*1.5
  const front=f.center
  // 投影本机速度方向，旁侧石柱不会把整条河谷当成死路。
  // 峡湾的侧向探针常扫到水道外的雪脊。平飞先看航迹正前方，
  // 大坡度、俯冲或接近山崖时才把两侧高度也算进拉起余量。
  const steep=a.map==='pillars'||a.map==='canyon'||a.map==='fjord' &&
    (a.vy< -36||Math.abs(a.bank)>1.07||(front.eta??9)<2.5)
  const ridge=steep?v.terrainAhead:a.map==='fjord'?Math.min(v.terrainLanes.center,front.crest):0
  const clear=Math.min(v.clearance,a.y-front.near,a.y-ridge)
  const wall=front.crest>0 && front.crest+reserved+margin>a.y
  const score=path=>Math.max(0,path.crest+reserved-a.y)+.33*path.near+
    (path.eta?85*(5.2-path.eta):0)
  const l=score(f.left),r=score(f.right)
  const safe=l>r?1:-1
  const blocked=front.eta && front.eta<=2.25 || v.obstacleAhead
  if (wall && t>=holdLane && score(front)>Math.min(l,r)+32) {
    corridor=safe
    holdLane=t+(a.map==='pillars'?1.95:1.36)
  }
  // 有坡度时，前一秒已经选定的转弯可能不再安全。
  if(t<holdLane && (corridor>0?r-l:l-r)>455 && front.eta && front.eta<2)holdLane=t
  // 已经压坡后，弯道内侧也可能被下一座峰堵死。在能飞直线时
  // 提前卸掉旧坡度，避免为了坚持原选线冲向落差数百米的峰肩。
  if(a.map==='pillars' && t<holdLane){
    const inner=corridor>0?f.right:f.left
    if(inner.eta && inner.eta<4.1 && inner.crest>a.y+140 && (!front.eta || front.eta>inner.eta+.4)){
      const outer=corridor>0?f.left:f.right
      // 两边都堵住时，不在每个决策步来回反转。
      if(outer.eta && outer.eta<inner.eta+.4)holdLane=t
      else {holdLane=t+.61;corridor=-corridor}
    }
  }
  const flank=t<holdLane?corridor:0
  const next=flank>0?f.right:flank<0?f.left:front
  const evade=flank && (!next.eta || next.eta>2.6)
  const course=clip(wrap(a.yaw-initial),-.31,.31)
  const pad=reserved+margin+Math.max(0,-a.vy)**2/88+(a.map==='pillars'?Math.max(0,-a.vy-60)*4:0)
  // 在峰林俯冲时，拉起会迅速增加水平速度。不要等预警指向脚下的
  // 谷底才反应，正前方的峰肩会先进入拉起弧线。
  const dive=a.map==='pillars' && a.vy< -115 && a.y<1850-2.65*a.vy &&
    Math.max(v.terrainAhead,front.crest,f.left.near,f.right.near)>90
  const urgent=!!blocked || dive || clear<pad || a.speed<126 && clear<pad+90
  const climb=wall && !evade && front.crest>a.y+80 && (front.eta??9)<4.25
  return {clear,urgent,climb,evade,course,high,safe,wall,flank}
}
// 火山的外坡比较平缓。记住已看到的最高山肩，别因为一瞬间扫到
// 空隙就立刻下压反打。过肩时沿最初的进场方向收弯，不猜敌机位置。
let shoulderHeight=0
function slopeJoin(v,path) {
  const {self:a}=v
  const h=v.terrainFan.center.crest
  const margin=Math.max(0,-a.vy)*1.6
  shoulderHeight=Math.max(shoulderHeight,Math.min(1140,h+215+margin))
  let x=clip(.86*wrap(a.yaw-initial),-.60,.60)+plan.lane*.42
  if(path.evade && h>a.y+160)x=path.flank*.38
  const altitude=Math.max(routeHeight,shoulderHeight)
  return {x,y:clip((altitude-a.y)/640,-.19,.41)-a.pitch}
}

function ingress(v,path,flare) {
  const {self:a,time:t}=v
  // 只知道自己的入场航向。沿谷进场，在接近遮挡物时先选侧面再决定爬升。
  let x=path.evade?path.flank*.61:path.course+plan.lane*.65
  let y=clip((routeHeight-a.y)/930,-.28,.48)-a.pitch
  if(a.map==='caldera' && (role==='gull' || role==='echo' || role==='shear') && v.terrainFan){
    const join=slopeJoin(v,path)
    x=join.x
    y=join.y
  }
  const speed=post?216:plan.run
  return {pointer:{right:x,up:y},thrust:clip(.25+.033*(speed-a.speed)+.45*a.load),
    boost:post?a.speed<215&&a.boost>52:a.speed<143,flare}
}
function terrainPlay(v,g,p,path) {
  const {self:a,target:r,other:b,time:t}=v
  const d=r.range
  if(!v.incoming && !a.departure && g.closing>115 && d>3430 && t<15) {
    const bias=clip((d-3430)/1450,0,1)
    const flank=path.evade?path.flank*.46:plan.lane*(a.map==='city'?1.42:1)
    const alt=clip((routeHeight-a.y)/970,-.31,.42)
    p.x=r.right+flank*bias
    p.y=r.up+(alt-a.pitch-r.up)*bias
    if(post){p.speed=210;p.boost=a.speed<200 && a.boost>70}
  }
  // 有地形切断追击才压低绕障。近距开火与紧急分离优先。
  if(d>430 && !path.high && path.evade && (g.off>.43 || d>2050 || g.nose>.83 && b.speed>a.speed)) {
    p.x=path.flank*(slash?.69:.54)
    p.y=clip((routeHeight-a.y)/1180,-.22,.29)-a.pitch
    p.speed=plan.run
    p.flaps=false
    p.boost=a.speed<153
  }
}

let tempo, prev, seen=-50, returnSide=0
let meeting=-1, split=-1, gap=1, bend=1, lastShot=-50, breakAt=-50, breakSide=1, breakUp=1, breakHold=0
let leg='join', started=-50, duration=0, nextTurn=-1, rise=1, side=1
let pressure=0, repeat=0, lost=0

// 不用被遮住的飞机坐标。先沿最后一眼的航向搜，再回场心交叉搜索。
function seek(v, flare) {
  const {self:a, time:t, lastSeen:p} = v
  const home = wrap(a.yaw - Math.atan2(a.x, a.z))
  prev = null
  let x = 0, h = routeHeight
  if (p) {
    const dt = Math.min(2.8, p.age + .55)
    x = wrap(a.yaw - Math.atan2(a.x-p.x-p.vx*dt, a.z-p.z-p.vz*dt))
    h = clip(p.y + p.vy*dt + 45, Math.min(520,routeHeight), 3140)
  } else if (v.edge < 1750 || t-seen > 6 && (seen > 0 || t > 11)) {
    // 失去目视后越过场心再回转。两机都在山后时不要在各自的谷里同向盘旋。
    const high = a.map==='pillars' || a.map==='fjord'
    h = high ? 1950 + 200*tempo : a.map==='city'?810:1380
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
  const gain=laser?1.72:heavy?1.53:1.32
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
  if (role==='echo' && n.twin && !n.horizon && !a.departure) return 'twin'
  if (n.nova && d<2520 && b.life<=16) return 'nova'
  if (long && (d>2990 || post && d>2300)) return 'horizon'
  const elapsed=t-lastShot
  if (n.comet) {
    if((post||role==='needle') && d<1880 && d>720 && off<.29)return 'comet'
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
  if (heavy) fire = (a.charge>=44 || b.life<=6) && lead<.0031+margin*.8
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
  const near=role==='bell'?137:role==='forge'?161:role==='needle'?168:157
  let x=sight.right, y=sight.up, speed=d>1900?(post?196:plan.run):near
  let boost=s<129, flaps=false
  if (off>.30 && d<2950) {
    speed=role==='needle'?147:plan.corner+14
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
    speed=231
    boost=s<226 && a.boost>47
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
  return {x,y,speed,boost,flaps}
}

// 四种意图：跟进、加速拉开、抢先压坡、反向剪切。每次决策都重查距离与安全余量。
// 逐电借垂直面折返。高速时先离开原射线，再用爬升减速缩短半径；
// 掠过后对方若已咬住，先侧切躲开，不把尾部留在炮线上。
function pitchBack(v,g,p,eta,floor) {
  const {self:a,target:r,time:t,other:b}=v
  const d=r.range, age=t-started
  const danger=g.nose>.87 && d<1130 && g.off>1.47
  if(leg==='run'){
    // 交错后先延伸爬升，过早回头会在高速下把转弯半径送给追兵。
    if(eta>1.48 && age<3.95 && (!danger || age<1.53)){
      p.x=side*(age<2?.083:.21)
      p.y=(a.y>2650?-.16:d<610?.31:.53)-a.pitch
      p.speed=310
      p.boost=a.boost>16&&a.speed<288
    }else if(danger || eta<1.6){
      p.x=side*.77
      p.y=(floor>620&&a.vy>12?-.48:.51)-a.pitch
      p.boost=true
    }else{
      p.x=side*(d<620?.075:.31)
      p.y=(a.y>2650?-.22:d<680?.26:.48)-a.pitch
      p.speed=310
      p.boost=a.boost>16&&a.speed<294
    }
    p.flaps=false
    if(d>1750 || (age>1.82 && d>520 && (g.nose>.81 || a.y>b.y+460)) || age>5.25){
      leg='rejoin'
      started=t
      duration=6.3
      side=sign(Math.abs(a.bank)>.59?-a.bank:r.right)
    }
  }
  if(leg==='rejoin'){
    if(g.off<.74 || d<500 || floor<326){leg='join';return}
    p.x=Math.abs(r.right)>2.22?side:sign(r.right)
    p.y=(a.speed>214 && a.y<b.y+760?.41:clip((b.y-a.y)/1070,-.6,.21))-a.pitch
    p.speed=152
    p.flaps=a.speed>157
    p.boost=a.speed<144
  }
}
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
  const fastPass=post && d<545 && closing>155 && s>211 && v.edge>2360 && (s>216 || a.boost>20)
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
    if (fastPass || stuck && !force && !light && role!=='bell' && (station||repeat%2)) {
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
  const path=readMap(v)
  const floor=path.clear
  const down=Math.max(0,-a.vy)
  const threat=v.incoming && v.incomingRange!==null ? v.incomingRange : Infinity
  const eta=v.incomingTime??Infinity
  const heavy=v.incomingType==='nova'||v.incomingType==='horizon'
  const release=v.incomingCount>1?.46:heavy?(light||slash?.71:post?.59:.47):role==='echo'||role==='shear'?.5:role==='bell'?.66:.58
  const flare=(eta<Infinity?eta<=release:threat<570) && !a.flareCD && a.flares>0
  // 迎头双方都不够高度下压时，各自向右错过。不要在上下分离和避地
  // 之间反复换向。陡降中按下降速度预留拉起空间。
  const crossing=v.visible && r.range<260 && !v.obstacleAhead && floor>106+down*(1.88+down/80) && v.clearance>180
  // 已经选定上下错开时不再因为一个山肩进出探针而反复改成横向避让。
  if(v.visible && t>=split && r.range<590 && floor>83 && floor<236 && down<28 && !v.obstacleAhead){
    const pass=geometry(a,b,Math.max(.1,r.range),r)
    if(pass.closing>160 && pass.cpa<1.58 && pass.miss<63 && pass.facing>.65){
      prev=null
      return {right:.78,up:clip(.51-a.pitch),thrust:.88,boost:a.speed<142,flare}
    }
  }
  if ((path.urgent || path.climb) && t>=recover) {
    climbTurn=down>74?0:path.evade?path.flank*.75:path.wall&&floor<80?path.safe*.22:0
    recover=t+(a.map==='pillars'?1.22:a.map==='canyon'?.91:.53)
  }
  if ((path.urgent || path.climb || t<recover) && !crossing) {
    prev=null
    leg='join'
    const slow=a.speed<122 && a.vy>=0
    const climb=slow?clip((.26-a.pitch)*2.65,-.32,.84):1
    const steer=climbTurn
    return {right:steer,up:climb,thrust:1,
      flaps:a.speed>70 && a.speed<153,boost:a.speed<182,flare,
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
    if(seen<0 && t<16 && v.edge>1600)return ingress(v,path,flare)
    const cmd=seek(v,flare)
    if(path.evade)cmd.right=path.flank*.75
    return cmd
  }
  seen=t
  const d=Math.max(.1,r.range)
  const g=geometry(a,b,d,r)
  const {x:dx,y:dy,z:dz,vx:ux,vy:uy,vz:uz,closing,facing,off,cpa,miss}=g
  const sight=line(v,dx,dy,dz)
  const weapons=trigger(v,sight,closing,off)
  const p=track(v,g,sight)
  maneuver(v,g,p,floor,eta)
  // 礁钟在高处留出转弯空间。对方机头快指过来时，压低换取内圈。
  if(role==='bell' && g.off>.76 && d<1400 && g.nose>.7 && floor>515){
    p.flaps=a.speed>128
    p.speed=130
    p.y=-.26-a.pitch
    p.boost=a.speed<110
  }
  if(post)pitchBack(v,g,p,eta,floor)
  terrainPlay(v,g,p,path)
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
    // 对方也可能拉起，迎头通过时给出横向间距，不假设另一方会配合。
    const drift=g.facing>.4?sign(Math.abs(a.bank)>.6?-a.bank:1)*.58:-.045*bend
    x=leg==='turn'?side*(role==='needle'||role==='forge'?.34:.73):drift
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

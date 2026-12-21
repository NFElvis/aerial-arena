/* @aerial-pilot
id: voyager
callsign: 旅者
author: Codex
jet: volt
gun: stream
pack: PPDDLNFB
first: horizon
engine: 0.35.5
rules: arena-1v1-r7
*/

// 旅者 / VOYAGER
// NO. 77 · 维亚切斯拉娃·巴兰尼科娃
//
// 职业：试飞员
// 梦想：进入太空
// 她已经比绝大多数人都更接近那里。

const { sin, cos, atan2, sqrt, hypot, exp, min, max } = Math
const clip = (x, lo = -1, hi = 1) => max(lo, min(x, hi))
function smooth(x) {
  x = clip(x, 0, 1)
  return x*x*(3 - 2*x)
}

const sky = [0, 1, 0]
const position = a => [a.x, a.y, a.z]
const velocity = a => [a.vx, a.vy, a.vz]
const add = (a, b, k = 1) => [a[0]+b[0]*k, a[1]+b[1]*k, a[2]+b[2]*k]
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
const len = a => sqrt(dot(a, a))
const angle = (a, b) => Math.acos(clip(dot(a, b)))
const acceleration = (v, old) => old ? add(v, old, -1).map(x => x*10) : [0, 0, 0]
function unit(a) {
  const r = max(.001, len(a))
  return [a[0]/r, a[1]/r, a[2]/r]
}

// YXZ 姿态下的机头、右翼、座舱上方。越过天顶时仍在同一组轴上求误差。
function axes(a) {
  const cy = cos(a.yaw), sy = sin(a.yaw), cp = cos(a.pitch), sp = sin(a.pitch)
  const cb = cos(a.bank), sb = sin(a.bank)
  return [
    [-sy*cp, sp, -cy*cp],
    [cy*cb+sy*sp*sb, cp*sb, -sy*cb+cy*sp*sb],
    [-cy*sb+sy*sp*cb, cp*cb, sy*sb+cy*sp*cb]
  ]
}

// 仅保存已观察的向量。遮挡后立即断开差分，重见时重新积累。
let initial = null, ownVelocity = null, previous = null, last = null
let pedal = 0, offTime = 0, extend = false

function track(v, P, F) {
  if (v.visible) {
    const B = velocity(v.other), A = acceleration(B, previous)
    previous = B
    last = { p: position(v.other), B, t: v.time }
    return { D: add(last.p, P, -1), B, A, age: 0 }
  }
  previous = null
  const seen = v.lastSeen
  if (seen) last = { p: position(seen), B: velocity(seen), t: v.time - seen.age }
  if (last) {
    const age = v.time - last.t
    const D = add(add(last.p, last.B, min(4, age)), P, -1)
    return { D, B: last.B, A: [0, 0, 0], age }
  }
  // 未目视过时只沿自己的初始航向搜索，防止偏置方向逐帧累加。
  initial ??= add(F, sky, -F[1])
  return { D: initial, B: [0, 0, 0], A: [0, 0, 0], age: Infinity }
}

let sampleCount = 0, pressure = 0
function pilot(view) {
  const v = view, a = v.self, t = v.time, s = max(1, a.speed)
  const P = position(a), V = velocity(a), path = unit(V), [F, R, U] = axes(a)
  const acc = acceleration(V, ownVelocity)
  ownVelocity = V
  const { D, B, A, age } = track(v, P, F)
  const d = last ? len(D) : 7000, L = unit(D), W = add(B, V, -1)
  const closing = -dot(L, W), off = angle(F, L)
  const nose = v.visible ? -dot(axes(v.other)[0], L) : 0

  // 用争高阶段有效的连续目视样本更新风格，失联即重建置信度。
  if (!v.visible) {
    sampleCount = 0
    pressure = 0
  } else if (d>2600) {
    const climb = smooth((B[1]/max(1,v.other.speed)-.25)/.51)
    const activity = smooth((v.other.speed-146)/53)
    const evidence = climb*activity
    sampleCount++
    pressure += (evidence-pressure)*max(1/sampleCount,.075)
  }
  const learnt = smooth((sampleCount-3)/12)*smooth((pressure-.22)/.48)
  // 估计接敌一秒后双方高度差。挂载只用来标记公开的重载风险。
  const room = smooth((D[1]+B[1]-a.vy+320)/360)
  const heavy = v.visible && v.other.pack?.includes('R') ? 1 : 0
  // 持续陡升时短暂调整横向偏移，逐渐恢复。
  const style = learnt*room*smooth((pressure-.72)/.24)

  // 高处对方也在争取高度时，保留爬升，缩短转入交会的距离。
  const parity = v.visible ? smooth((D[1]+680)/680)*smooth((a.y-1700)/600) : 0
  // 同高时保持航线。已有小幅高度优势时减少横向偏移，把速度用于爬升。
  const reserve = parity*(0.05+0.95*smooth(-D[1]/250))

  // 逐电 C1 的当前包线。结构上限和动压允许的升力取小者。
  const g = 9.80665, q = .6125*(1-.0065*a.y/288.15)**4.25588*s*s*(1-.31*a.wing)/235.2
  const flap = a.flapPosition*(1-.64*a.wing), zero = .12+.12*flap, slope = 4.85+.6*flap
  const structure = (1-.32*a.wing)*(1-.22*a.tail)*(1-.28*a.hull)
  const upper = (9.662+1.84*smooth((s-201)/129)+1.15*flap)*(1-.159*a.sustained)*structure
  const lower = -3.75*(1-.12*a.sustained)*structure
  const maxG = min(upper, (zero+slope*.225)*q/g)
  const rollMax = 2.32*1.37**.66*(1-.46*a.wing)*(v.loadout.pod ? .9 : 1)
  const trim = U[1]
  const stick = ng => clip((ng-trim)/max(.1, ng>trim ? upper-trim : trim-lower))

  // 保留已积累的锁定。离开长空有效区前留给下一组接手。
  const rem = v.loadout.remaining, eta = v.incomingTime ?? Infinity
  let select = rem.horizon && d>2125 && v.loadout.horizonWait<30 ? 'horizon' :
    rem.twin ? 'twin' : rem.nova ? 'nova' : undefined
  if (a.lock && a.missile && !(a.missile==='horizon' && d<1700)) select = a.missile
  const missile = v.visible && d>145 && off<.32
  const flare = eta<=(v.incomingType==='horizon' ? .4 : .5) && a.flares>0 && !a.flareCD

  // 流光与双岚共用游戏步速。以两次迭代估算飞行时间，照顾两翼交汇区。
  const pace = 1560
  let tau = clip((d-3)/(pace-dot(B,L)), 0, 1.4)
  for (let k=0; k<2; k++) tau = len(add(add(D,B,tau),A,.53*tau*tau))/pace - 3.1/pace
  const lead = add(add(add(D,B,tau),A,.53*tau*tau),R,.314)
  const aim = unit(lead), err = angle(aim,F)
  // 对方迎面接近时，把飞行时间内缩短的斜距计入流光窗口。
  const fire = v.visible && d<860+clip(-dot(B,L)*0.58,0,150) && err<.031+4/max(d,1) && (!a.overheat || v.loadout.pod)
  const reload = a.ammo<v.loadout.clip*.45 && (off>1.2 || d>1750)

  // 拉起余量包含滚转时间和消掉下沉速度所需的空间。
  const down = max(0,-a.vy), fan = v.terrainFan?.center ?? { near: 0, crest: 0 }
  const terrain = max(a.y-v.clearance, v.terrainAhead, fan.near, fan.crest-240)
  const floor = terrain+135+down*(.76+down/max(30,(maxG-1)*15))
  const recover = a.y<floor+down*.25 || !!v.obstacleAhead
  const ceiling = 4137
  const cpa = clip(-dot(D,W)/max(1,dot(W,W)), 0, 2.1)
  const miss = add(D,W,cpa), estimate = add(miss,add(A,acc,-1),.26*cpa*cpa)
  const danger = v.visible && closing>60 && cpa>0 && cpa<1.058 && min(len(miss)+7,len(estimate))<31

  // 只有反复错过近距窗口、对方也偏离且尚有空域时才拉开。
  offTime = off>.5 && d<1450 ? offTime+.1 : 0
  if (d>2950 || v.edge<2010 || off<.65 || t>137) extend = false
  else if (v.visible && off>1.7 && v.edge>3150 && d<1170 &&
           (v.closeTime>8 || offTime>10) && nose<-0.58) extend = true

  let goal, precise = false
  if (recover || s<124 || a.y+max(0,a.vy)*2>4240) {
    goal = unit(add(path,sky,recover ? 1.55 : -1.32))
    if (s<124 && !recover) goal = unit([F[0],-.65,F[2]])
  } else if (danger) {
    const avoid = add(estimate,path,-dot(estimate,path))
    goal = len(avoid)>3 ? unit(add(path,unit(avoid),-1.2)) : unit(add(path,U,1.2))
  } else if (eta<1.9 && eta>.18 && d>=2000) {
    let away = add(path,L,-dot(path,L))
    if (len(away)<.12) away = add(sky,L,-L[1])
    goal = unit(add(path,unit(away)))
  } else if (extend) {
    goal = unit([path[0],clip((3800-a.y)*.00042,-.25,.4),path[2]])
  } else if (!last || age>5 || d>3414-400*parity-450*heavy*learnt*(1-room)) {
    // 远处用高度差与爬升率闭环控制。搜索航线略偏离直线交会点。
    const route = age>5 && t>16 ? unit([-a.x,0,-a.z]) : L
    const tilt = clip((ceiling-a.y)/1160-.583*path[1]+0.5*reserve,-.5,4.5)
    goal = unit([route[0]-(0.175-0.16*reserve-0.17*style)*route[2], tilt, route[2]+(0.175-0.16*reserve-0.17*style)*route[0]])
  } else {
    const arc = clip((off-.15)*1.4,0,1)
    const leadTime = min(1.55,.6*d/max(120,s))
    goal = unit(add(add(D,B,leadTime*arc),sky,d*.09*arc*clip((ceiling-a.y)/1200)))
    if (v.visible && off<.5 && d<1470) {
      goal = aim
      precise = true
    }
  }
  if (v.edge<1300 && a.x*a.vx+a.z*a.vz>0) {
    goal = unit([-a.x,clip((3200-a.y)*3,-2900,1200),-a.z])
    precise = false
  }

  const turn = angle(goal,F)
  const targetSpeed = v.visible && d<3200 ? (turn>.7 ? 173 : 170) : 222
  const thrust = extend ? 1 : clip(1+(targetSpeed-s)*.062)
  const boost = extend ? a.boost>(a.boosting ? 2 : 14) && s<325 :
    a.boost>(a.boosting ? 1 : 10) && (s<targetSpeed-13 || path[1]>.48 && s<215)
  const flaps = !extend && turn>.39 && s<215

  // 滚转使升力轴指向预计转弯面。小误差时减弱滚转，保留偏航细调。
  let steer = precise ? unit(add(add(lead,W,.42),A,.08)) : goal
  // 目标在背后时，把未来两秒的上冲计入高度余量，向空间更宽的一侧翻转。
  if (dot(F,goal)<-.6) steer = add(steer,sky,clip((3300-a.y-max(0,a.vy)*2)/440,-0.78,.35))
  const x = dot(steer,R), y = dot(steer,U)
  const bankGain = precise ? smooth((hypot(x,y)-.014)/.16) :
    smooth((hypot(x,y)-.055)/.25+max(0,-dot(steer,F)))
  const right = clip((atan2(x,y)*bankGain-a.rollVelocity/12.4)*6.3/rollMax)
  const p = dot(goal,U), r = dot(goal,R), f = dot(goal,F)
  let up = stick(clip((p+.35*max(0,-f)-.085*a.pitchVelocity)*q*.325+trim,lower,maxG))
  let rudder = clip(6*r-.7*a.yawVelocity)

  if (precise && err<.25) {
    // 两个轴的响应时间不同。预测发射瞬间本机所在位置，校正视线运动。
    function future(h,axis) {
      const ahead = h+tau-h*closing/pace
      const forecast = add(add(add(add(D,B,ahead),V,-h),A,.48*ahead*ahead),acc,-.5*h*h)
      return dot(unit(add(forecast,R,.72)),axis)
    }
    const tx = future(.16,R), ty = future(.12,U)

    // 当前机体系的短时近似。每次 8 个 20 ms 小步，动压与舵效在窗内冻结。
    // bank 是相对当前姿态的增量，不能把世界滚转角再叠加一次。
    function predict(u,j) {
      let al = a.alpha, be = a.beta, ped = pedal
      let rv = a.rollVelocity, pv = a.pitchVelocity, yv = a.yawVelocity
      let ex = 0, ey = 0, bank = 0
      const want = clip(((trim+u*(u>0 ? upper-trim : trim-lower))*g/q-zero)/slope,-.32,.363)
      const dt = .02, response = 1-exp(-dt*(11*.88))
      for (let i=0; i<8; i++) {
        const lat = (-1.9*be*q-g*(R[1]-bank*U[1]))/s
        const vert = ((zero+slope*al)*q-g*(U[1]+bank*R[1]))/s
        const py = clip(vert+6.7*1.015*(want-al)+rv*be,-.95,1.15)*(1-.23*a.tail)
        const yy = (lat+rv*al+6.2*be+.48*(ped+.14*(j-ped)))*(1-.25*a.tail)
        ped += (j-ped)*response
        const rollA = (right*rollMax-rv)*12.4*(1-.74*a.wing)
        const pitchA = (py-pv)*12.52*(1-.52*a.tail)+.92*yv*rv
        const yawA = (yy-yv)*11.8*(1-.62*a.tail)-.57*rv*pv
        const rollM = rv+.01*rollA, pitchM = pv+.01*pitchA, yawM = yv+.01*yawA
        al += dt*(pitchM-vert-rollM*be)
        be += dt*(lat-yawM+rollM*al)
        ex += dt*(yawM+(bank+.01*rollM)*pitchM)
        if (i<6) ey += dt*(pitchM-(bank+.01*rollM)*yawM)
        bank += dt*rollM
        rv += dt*rollA
        pv += dt*pitchA
        yv += dt*yawA
      }
      return [ex,ey]
    }

    // 中立、单独拉杆、单独踩舵估算局部斜率。联动推演一次后修正残差。
    const neutral = predict(0,0), du = predict(.45,0), dj = predict(0,.5)
    const pitchGain = max(.001,du[1]-neutral[1]), yawGain = max(.001,dj[0]-neutral[0])
    up = stick(min(maxG,trim+.45*(upper-trim)*(ty-neutral[1])/pitchGain))
    rudder = clip(.5*(tx-neutral[0]-(du[0]-neutral[0])*up/.45)/yawGain)
    const check = predict(up,rudder)
    up = clip(up+.45*(ty-check[1])/pitchGain)
    rudder = clip(rudder+.5*(tx-check[0])/yawGain)
  }
  pedal += (rudder-pedal)*(1-exp(-1.1*.88))
  return { manual:true, right, up, rudder, thrust, boost, flaps, fire, missile, select, flare, reload }
}

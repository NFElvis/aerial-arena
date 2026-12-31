// R10 双向协同高阶示范程序（M2 纯物理机制版）：分进预包夹 + 分离瞄准占位 + 交叉导弹齐射突破定向诱饵 + 烟幕控热 + 蓄力打断救援
let evadeUntil = 0, evadeSide = 0, coverUntil = 0, sawContact = false, lastMissileAt = -99
let prevBoss = null
const clip = x => Math.max(-1, Math.min(1, x))
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))

function gunMetrics(gun) {
  if (gun === 'heavy') return { speed: 1290, range: 1360, gate: 0.056 }
  if (gun === 'laser') return { speed: 99999, range: 960, gate: 0.058 }
  if (gun === 'stream') return { speed: 1560, range: 860, gate: 0.088 }
  if (gun === 'burst') return { speed: 1680, range: 1240, gate: 0.068 }
  return { speed: 1560, range: 1140, gate: 0.072 }
}

function pickMissile(stock, d, off, speed, primeWindow) {
  if (!stock) return undefined
  if (d > 2650 && stock.includes('L')) return 'horizon'
  if (primeWindow && d > 850 && off < 0.34 && stock.includes('R')) return 'comet'
  if (d > 1400 && off < 0.25 && stock.includes('R')) return 'comet'
  if (d < 1350 && off > 0.22 && stock.includes('S')) return 'swift'
  if (stock.includes('M')) return 'standard'
  if (stock.includes('R') && speed > 165) return 'comet'
  if (stock.includes('S')) return 'swift'
  if (stock.includes('D')) return 'twin'
  return undefined
}

function aimSubsystem(a, b, targetPos, dtPrev, spec, lag) {
  const k = dtPrev > 0.02 && dtPrev < 0.35 ? 1 / dtPrev : 0
  const ax = k && prevBoss ? clip((b.vx - prevBoss.vx) * k / 98) * 98 : 0
  const ay = k && prevBoss ? clip((b.vy - prevBoss.vy) * k / 98) * 98 : 0
  const az = k && prevBoss ? clip((b.vz - prevBoss.vz) * k / 98) * 98 : 0
  const dx = targetPos.x - a.x - a.vx * lag
  const dy = targetPos.y - a.y - a.vy * lag
  const dz = targetPos.z - a.z - a.vz * lag
  let dt = spec.speed > 50000 ? 0 : Math.hypot(dx, dy, dz) / spec.speed
  let x = dx, y = dy, z = dz
  for (let i = 0; i < 3; i++) {
    const t = dt + lag
    const h = 0.22 * t * t / (1 + 0.45 * t * t)
    x = dx + b.vx * t + ax * h
    y = dy + b.vy * t + ay * h
    z = dz + b.vz * t + az * h
    dt = spec.speed > 50000 ? 0 : Math.hypot(x, y, z) / spec.speed
  }
  const yaw = wrap(a.yaw - Math.atan2(-x, -z))
  const up = Math.atan2(y, Math.hypot(x, z)) - a.pitch
  return { yaw, up, range: Math.hypot(x, y, z) }
}

function pilot(v) {
  const { time, self: a, other: b, target: r, warning: w, boss } = v
  const d = r.range
  const wing = v.id !== 1
  const ally = v.allies[0]
  const inbound = v.incomingTime ?? 99
  const allyRadio = ally && ally.radio ? ally.radio : null
  const spec = gunMetrics(a.gun)

  let dtSample = 0.1
  if (v.visible) {
    sawContact = true
    if (prevBoss && time > prevBoss.time) dtSample = time - prevBoss.time
  } else {
    prevBoss = null
  }

  // 1. 威胁研判与求援命令
  const fenceHit = v.bursts && v.bursts.some(q => {
    const t = q.ticks / 60
    return Math.hypot(q.x - a.x - a.vx * t, q.y - a.y - a.vy * t, q.z - a.z - a.vz * t) < q.radius + 22
  })
  const railThreat = w && w.kind === 'lance' && w.ticks <= 44 && w.ticks > 0
  const missileThreat = inbound < 1.28 || (w && w.kind === 'frost' && w.ticks < 24)
  const salvoThreat = w && w.kind === 'salvo' && w.ticks < 33

  if (fenceHit || railThreat || missileThreat || salvoThreat || a.hitAge < 0.7) {
    coverUntil = time + 2.6
  }
  const order = wing ? undefined : (coverUntil > time ? 'cover' : d > 1900 ? 'split' : 'attack')
  const flare = inbound < 0.53

  // 2. 防撞与低空保护
  if (Math.min(v.clearance, a.y - v.terrainAhead) < 215 + Math.max(0, -a.vy) * 2 || v.obstacleAhead) {
    if (v.visible) prevBoss = { time, vx: b.vx, vy: b.vy, vz: b.vz }
    return {
      order, up: 1, thrust: 1, boost: a.speed < 190 && a.boost > 18, flare,
      radio: { intent: 'evade', focus: 'boss', tag: '贴近地形，紧急拉起' }
    }
  }

  // 3. 受大招/来弹威胁时定边规避并呼救
  if (fenceHit || missileThreat || railThreat || salvoThreat) {
    if (time >= evadeUntil) {
      evadeSide = Math.abs(a.bank) > 0.35 ? -Math.sign(a.bank) : (wing ? -1 : 1)
    }
    evadeUntil = time + (railThreat ? 0.8 : fenceHit ? 0.52 : 0.24)
  }
  if (time < evadeUntil) {
    if (v.visible) prevBoss = { time, vx: b.vx, vy: b.vy, vz: b.vz }
    const tag = railThreat ? '遭贯星锁线，帮打断！' : fenceHit ? '躲避空爆圈中' : '规避来弹，请求接力'
    return {
      order, right: evadeSide,
      up: (a.vy < 0 && v.clearance > 590 ? -0.34 : 0.46) - a.pitch,
      thrust: 1, boost: a.speed < 222 && a.boost > 14, flare,
      radio: { intent: 'evade', focus: 'boss', data: [Math.round(inbound * 10)], tag }
    }
  }

  // 4. 失视时消费数据链 allySight 绕山包抄
  if (!v.visible) {
    if (v.allySight) {
      const s = v.allySight
      const dx = s.x - a.x, dy = s.y - a.y, dz = s.z - a.z
      const yaw = wrap(a.yaw - Math.atan2(-dx, -dz))
      const up = Math.atan2(dy, Math.hypot(dx, dz)) - a.pitch
      return {
        order, reload: a.gun !== 'laser' && a.ammo < 6,
        pointer: { right: clip(yaw * 1.48), up: clip(up * 1.48) },
        thrust: 0.9, boost: a.speed < 215 && a.boost > 18, flare,
        radio: { intent: 'flank', focus: 'boss', tag: '数据链引导包抄' }
      }
    }
    if (v.lastSeen) {
      return {
        order, reload: a.gun !== 'laser' && a.ammo < 8,
        right: clip(r.right * 1.32), up: 0.14 - a.pitch, thrust: 0.8, flare,
        radio: { intent: 'regroup', focus: 'boss', tag: '重接视线中' }
      }
    }
    return {
      order, right: wing ? -0.1 : 0.1,
      up: (!sawContact && time < 19 ? (wing ? 0.28 : 0.42) : 0.12) - a.pitch * 1.2,
      thrust: 0.85, boost: a.speed < 185 && a.boost > 20, flare,
      radio: { intent: 'regroup', focus: 'boss', tag: '搜索接敌航线' }
    }
  }

  // 5. 友机态势、夹角、打断与能量策略
  const mateRange = ally ? Math.hypot(ally.x - a.x, ally.y - a.y, ally.z - a.z) : Infinity
  const ventOpen = (boss && boss.ventTicks > 0) || (v.ventTicks || 0) > 0
  const radarIntact = !boss || !boss.modules || boss.modules.radar === 'ok'
  const vectorIntact = !boss || !boss.modules || boss.modules.vector === 'ok'
  const chargingForAlly = !!ally && !!boss && (boss.charging === 'lance' || boss.charging === 'salvo') && boss.aimingAt === ally.id
  const allyInDanger = !!ally && (ally.underThreat || (allyRadio && allyRadio.intent === 'evade') || chargingForAlly || (boss && boss.aimingAt === ally.id))
  const sideBias = wing ? -1 : 1

  if (ally && mateRange < 88) {
    prevBoss = { time, vx: b.vx, vy: b.vy, vz: b.vz }
    return {
      order, right: sideBias, up: 0.34 - a.pitch, thrust: 0.38, flare,
      radio: { intent: 'clear', focus: 'boss', tag: '距离过近，拉开间隔' }
    }
  }

  // 远距分进预包夹（仅在大距且非近战窗口时拉开侧翼入场角）
  if (wing && ally && v.order === 'split' && d > 1950 && mateRange < 920 && (!boss || boss.crossfireAngle < 60)) {
    prevBoss = { time, vx: b.vx, vy: b.vy, vz: b.vz }
    return {
      order, right: -0.62, up: (b.y - a.y) / 960 - a.pitch * 1.6,
      thrust: 0.94, boost: a.speed < 225 && a.boost > 18, flare,
      radio: { intent: 'flank', focus: 'boss', tag: '分进切向侧翼航道' }
    }
  }

  // 6. 按角色错峰入场与稳健爆发距离控制（面对高耐久强敌时重火力位后手稳线，轻快/激光位高速牵制）
  const bossHp = v.enemies && v.enemies[0] ? v.enemies[0].life : 999
  const bossMax = v.enemies && v.enemies[0] ? v.enemies[0].maxLife : 238
  const heavyLead = a.gun === 'heavy' || (!wing && !!ally && ally.gun !== 'heavy')
  const bend = Math.abs(r.right) > 0.75
  const farSpeed = bossMax >= 230 ? (heavyLead ? 174 : 222) : 224
  const closeDist = a.gun === 'laser' ? 335 : (wing ? 345 : 410)
  const closeBias = (a.gun === 'laser' || wing) ? 12 : -8
  const goal = (chargingForAlly || ventOpen) ? 230 : d > 1500 ? farSpeed : bend ? 152 :
    Math.max(145, Math.min(256, b.speed + (d - (allyInDanger ? 255 : closeDist)) * 0.16 + closeBias))
  const thrust = clip(0.38 + (goal - a.speed) * 0.028 + 0.34 * a.load)
  const boost = (chargingForAlly && d > 520 && a.boost > 10) || (a.speed < goal - 20 && a.boost > 18)

  if (bossMax >= 230 && a.gun !== 'laser' && d < 350 && a.life < 48 && bossHp > 55 && Math.abs(r.right) < 0.4 && (boss?.stage ?? 1) >= 2 && a.speed > b.speed && !ventOpen && !chargingForAlly) {
    prevBoss = { time, vx: b.vx, vy: b.vy, vz: b.vz }
    return {
      order, right: sideBias * 0.7, up: clip(0.45 - a.pitch), thrust: 0.25, flare,
      radio: { intent: 'clear', focus: 'boss', tag: '避开反咬锋芒，拉出射界' }
    }
  }

  if (bend || d < 108) {
    prevBoss = { time, vx: b.vx, vy: b.vy, vz: b.vz }
    return {
      order, thrust, boost, flare,
      right: d < 108 ? sideBias : clip(2.05 * r.right),
      up: clip((b.y - a.y) / 700 - 1.5 * a.pitch),
      radio: chargingForAlly
        ? { intent: 'cover', focus: boss.charging === 'salvo' ? 'radar' : 'engine', tag: '急转拦截，打断蓄力！' }
        : { intent: 'flank', focus: 'boss', tag: '抢占侧翼射角' }
    }
  }

  // 7. 分层子系统选择：严格分离火控真实瞄准点 aimPos 与立体占位引导点 steerPos
  let prefer = 'boss'
  let aimPos = { x: b.x, y: b.y, z: b.z }
  if (chargingForAlly) {
    prefer = boss.charging === 'salvo' && radarIntact ? 'radar' : 'engine'
  } else if (ventOpen) {
    prefer = 'engine'
  } else if (radarIntact) {
    prefer = 'radar'
  } else if (vectorIntact) {
    prefer = 'vector'
  } else {
    prefer = 'control'
  }
  if (v.subsystems && v.subsystems.length) {
    const sub = v.subsystems.find(s => s.id === prefer && s.intact) || v.subsystems.find(s => s.intact)
    if (sub) { aimPos = { x: sub.x, y: sub.y, z: sub.z } }
  }

  const crossAngle = boss ? boss.crossfireAngle : 0
  const steerPos = { x: aimPos.x, y: aimPos.y, z: aimPos.z }
  if (!heavyLead && crossAngle < 68 && d > spec.range + 120 && !chargingForAlly && !ventOpen && (!boss || boss.aimingAt !== v.id)) {
    steerPos.y += Math.min(180, (d - spec.range) * 0.2)
  }

  const fireSol = aimSubsystem(a, b, aimPos, dtSample, spec, 0.03)
  const steerSol = aimSubsystem(a, b, steerPos, dtSample, spec, 0.14)
  prevBoss = { time, vx: b.vx, vy: b.vy, vz: b.vz }

  let steerYaw = steerSol.yaw
  if (ally && ally.visible && (!boss || boss.aimingAt !== v.id) &&
      (wing || boss?.aimingAt === ally.id) && crossAngle < 68 && d > spec.range + 140 && Math.abs(fireSol.yaw) > 0.12 && !chargingForAlly && !ventOpen) {
    const axB = a.x - b.x, azB = a.z - b.z
    const mxB = ally.x - b.x, mzB = ally.z - b.z
    const away = (axB * mzB - azB * mxB) >= 0 ? -1 : 1
    steerYaw = wrap(steerYaw + away * 0.28)
  }

  const blocked = ally && mateRange < d + 65 &&
    Math.hypot(ally.x - a.x - (b.x - a.x) * (mateRange / d),
      ally.y - a.y - (b.y - a.y) * (mateRange / d),
      ally.z - a.z - (b.z - a.z) * (mateRange / d)) < 58

  const lowAmmo = a.gun === 'heavy' ? 3 : 8
  const needReload = a.gun !== 'laser' && !a.reload && (a.ammo === 0 || (a.ammo <= lowAmmo && d > spec.range + 450))
  const offAim = Math.hypot(fireSol.yaw * Math.cos(a.pitch), fireSol.up)
  const allyFired = !!(allyRadio && allyRadio.data && allyRadio.data[2] === 1)
  const primeWindow = !radarIntact || ventOpen || chargingForAlly || crossAngle >= 58 || (allyFired && crossAngle >= 50)
  const select = pickMissile(a.stock, d, offAim, a.speed, primeWindow)
  const heatHold = a.gun === 'stream' && a.heat > 84 && offAim > 0.045
  const fire = !blocked && !needReload && !heatHold && d < spec.range && offAim < spec.gate + 7 / Math.max(1, d)

  // 8. 高频导弹压迫 + 黄金窗口优先切重弹，并发出交叉补射信号
  const missile = !blocked && v.locked && d > (a.speed > b.speed ? 140 : 115) && d < (wing ? 2550 : 3000)
  if (missile) lastMissileAt = time

  const launchedSig = (missile || time - lastMissileAt < 1.1) ? 1 : 0
  const radioData = [Math.round(crossAngle), v.locked ? 1 : 0, launchedSig]
  const radio = chargingForAlly
    ? { intent: 'cover', focus: prefer === 'radar' ? 'radar' : 'engine', data: radioData, tag: '侧翼集火，打断蓄力！' }
    : (missile && allyFired && crossAngle >= 50)
      ? { intent: 'flank', focus: prefer, data: radioData, tag: '交叉补射，突破定向诱饵！' }
      : ventOpen
        ? { intent: 'vent', focus: 'engine', data: radioData, tag: '散热窗口，直击引擎！' }
        : boss && boss.crossfireActive
          ? { intent: 'flank', focus: prefer, data: radioData, tag: '交叉齐射，压制侧翼！' }
          : radarIntact
            ? { intent: 'module', focus: 'radar', data: radioData, tag: '集火拆毁雷达' }
            : vectorIntact
              ? { intent: 'module', focus: 'vector', data: radioData, tag: '压制矢量喷口' }
              : { intent: 'engage', focus: 'boss', data: radioData, tag: '持续交叉压迫' }

  return {
    order, thrust, boost, flare, radio, select, reload: needReload,
    pointer: { right: clip(steerYaw * 1.66), up: clip(steerSol.up * 1.66) },
    fire, missile
  }
}

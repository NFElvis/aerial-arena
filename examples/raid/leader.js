// 长机先分进，接敌后集火，受威胁时呼叫掩护。每次决策间隔 0.1 秒。
let coverUntil = 0
function pilot(v) {
  const { self: a, other: b, target: t, time, incomingTime } = v
  if (v.incoming || a.hitAge < 0.8) coverUntil = time + 3
  const order = time < coverUntil ? 'cover' : t.range > 2200 ? 'split' : 'attack'
  const flare = incomingTime !== null && incomingTime < 0.7
  const room = Math.min(v.clearance, a.y - v.terrainAhead)
  if (room < 200 + Math.max(0, -a.vy) * 2 || v.obstacleAhead) return { order, up: 1, thrust: 1, flare }
  if (incomingTime !== null && incomingTime < 1.75) {
    return { order, right: a.bank > 0 ? -1 : 1, up: 0.35 - a.pitch, thrust: 1, flare }
  }
  if (!v.visible) return { order, right: v.lastSeen ? t.right : 0, up: 0.1 - a.pitch, thrust: 0.5 }

  // 远距离跟上目标，近距转弯时保留速度，避免一直冲过头。
  const d = t.range, bend = Math.abs(t.right) > 0.65
  const goal = d > 1500 ? 215 : bend ? 165 : Math.max(155, b.speed + (d - 420) / 9)
  const thrust = 0.32 + (goal - a.speed) * 0.025 + 0.3 * a.load
  const boost = a.speed < goal - 26 && a.boost > 20
  if (bend || d < 120) {
    return { order, thrust, boost, right: d < 120 ? 1 : t.right * 2, up: (b.y - a.y) / 900 - 1.6 * a.pitch }
  }

  // 瞄准弹丸飞到时的位置。激光无需提前量。
  const dt = a.gun === 'laser' ? 0 : d / (a.gun === 'heavy' ? 1290 : 1560)
  const x = b.x - a.x + b.vx * dt, y = b.y - a.y + b.vy * dt, z = b.z - a.z + b.vz * dt
  const yaw = a.yaw - Math.atan2(-x, -z)
  const right = Math.atan2(Math.sin(yaw), Math.cos(yaw))
  const up = Math.atan2(y, Math.hypot(x, z)) - a.pitch
  // 友军即将横穿炮线时停火，前后都留出余量。
  const blocked = v.allies.some(p => {
    const r = Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z)
    const f = Math.min(1, r / d), lag = dt * f
    return r < d + 220 && Math.hypot(p.x - a.x + p.vx * lag - x * f,
      p.y - a.y + p.vy * lag - y * f, p.z - a.z + p.vz * lag - z * f) < 78
  })
  // 机头转到瞄点需要时间，跟瞄比当前开火点多看 0.16 秒。
  const dx = x + (b.vx - a.vx) * 0.16, dz = z + (b.vz - a.vz) * 0.16
  const turn = a.yaw - Math.atan2(-dx, -dz)
  const climb = Math.atan2(y + (b.vy - a.vy) * 0.16, Math.hypot(dx, dz)) - a.pitch
  return {
    order, thrust, boost, pointer: { right: Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.4, up: climb * 1.4 },
    missile: !blocked && v.locked && d < 1700 && d > 180,
    fire: !blocked && d < 1100 && Math.hypot(right, up) < 0.08
  }
}

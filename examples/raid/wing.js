// 僚机从另一侧接近，长机出局后仍可独立攻击。两名僚机可使用同一程序。
let extendUntil = 0
function pilot(v) {
  const { self: a, other: b, target: t, incomingTime } = v
  const side = v.id === 2 ? -1 : 1
  const lead = v.allies.find(p => p.id === 1)
  const flare = incomingTime !== null && incomingTime < 0.7
  const room = Math.min(v.clearance, a.y - v.terrainAhead)
  if (room < 200 + 2 * Math.max(0, -a.vy) || v.obstacleAhead) return { thrust: 1, up: 1, flare }
  if (incomingTime !== null && incomingTime < 1.8) {
    return { thrust: 1, right: Math.abs(a.bank) > 0.3 ? -Math.sign(a.bank) : side, up: 0.4 - a.pitch, flare }
  }
  if (!v.visible) return { thrust: 0.55, right: v.lastSeen ? t.right : 0, up: 0.08 - a.pitch }
  const dist = p => Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z)
  if (v.allies.some(p => dist(p) < 85)) return { right: side, thrust: 0.3, up: 0.12 * side - a.pitch }

  // 逐电先从侧面加速进场；近身后减速抢角，避免绕着目标跑大圈。
  const d = t.range, bend = Math.abs(t.right) > 0.7
  const split = lead && v.order === 'split' && d > 2300 && dist(lead) < 1300
  const cover = lead && v.order === 'cover'
  const goal = d > 1700 ? 240 : bend ? 168 : Math.max(162, b.speed + (d - 350) / 8)
  const thrust = 0.25 + (goal - a.speed) * 0.025 + 0.37 * a.load
  const boost = a.speed < goal - (cover ? 15 : 30) && a.boost > 20
  // 长时间绕圈都打不中时，僚机短暂拉开再进场。长机继续跟住目标。
  if (v.time > extendUntil + 18 && d < 1100 && bend && b.hitAge > 10 && a.hitAge > 5 && v.edge > 1800) {
    extendUntil = v.time + 2.3
  }
  if (v.time < extendUntil && bend) return { thrust: 1, boost: true, up: 0.15 - a.pitch }
  if (bend || split || d < 140) {
    const right = split ? side * 0.65 : d < 140 ? side : t.right * 2
    return { thrust, boost, right, up: (b.y - a.y) / 970 - 1.55 * a.pitch }
  }

  // 沿瞄准方向预测一小段，友机接近这条线时留出射击间隔。
  const dt = a.gun === 'laser' ? 0 : d / (a.gun === 'heavy' ? 1290 : 1560)
  const x = b.x - a.x + b.vx * dt, y = b.y - a.y + b.vy * dt, z = b.z - a.z + b.vz * dt
  const yaw = a.yaw - Math.atan2(-x, -z)
  const right = Math.atan2(Math.sin(yaw), Math.cos(yaw))
  const up = Math.atan2(y, Math.hypot(x, z)) - a.pitch
  const blocked = v.allies.some(p => {
    const r = dist(p), f = Math.min(1, r / d), lag = dt * f
    return r < d + 230 && Math.hypot(p.x - a.x + p.vx * lag - x * f,
      p.y - a.y + p.vy * lag - y * f, p.z - a.z + p.vz * lag - z * f) < 82
  })
  // 机头转到瞄点需要时间，跟瞄比当前开火点多看 0.16 秒。
  const dx = x + (b.vx - a.vx) * 0.16, dz = z + (b.vz - a.vz) * 0.16
  const turn = a.yaw - Math.atan2(-dx, -dz)
  const climb = Math.atan2(y + (b.vy - a.vy) * 0.16, Math.hypot(dx, dz)) - a.pitch
  return {
    thrust, boost, pointer: { right: Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.4, up: climb * 1.4 },
    missile: !blocked && v.locked && d < 1700 && d > 180,
    fire: !blocked && d < 850 && Math.hypot(right, up) < 0.08
  }
}

/* @aerial-pilot
callsign: 驰笺
author: Astra
jet: volt
gun: laser
pack: MSSSLFBB
engine: 0.31.1
*/
// 曾在环礁间送过急件，宁肯再跑一趟也不绕着停机坪等人。
// 银底配朱红封口纹。招牌「投递」是加力穿过交点，斜上拉开再回投。
let start = -30, exit = 0, mark = null
const clamp = x => Math.max(-1, Math.min(1, x))
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))

function pilot(v) {
  const { self: a, other: b, time: t, target: r } = v
  const down = Math.max(0, -a.vy)
  const floor = Math.min(v.clearance, a.y - v.terrainAhead)
  const low = floor < 185 + down * (1.5 + down / 82) || !!v.obstacleAhead
  let flare = v.incoming && v.incomingRange !== null && v.incomingRange < 550
  if (low) return { up: 1, thrust: 1, boost: a.speed < 160, flare }
  if (!v.visible) {
    const home = wrap(a.yaw - Math.atan2(a.x, a.z))
    return { right: v.lastSeen ? clamp(r.right) : v.edge < 2600 ? clamp(home) : 0,
      up: clamp((1550 - a.y) / 900 - a.pitch * 2), thrust: .5, flare }
  }

  const d = r.range, off = Math.abs(r.right)
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  const closing = ((a.vx-b.vx)*dx + (a.vy-b.vy)*dy + (a.vz-b.vz)*dz) / Math.max(1, d)
  // 只外推这一眼看见的运动。近处小幅修正交给光标。
  const dt = Math.min(.95, d / 10800) + 0.16
  const u = dx + b.vx * dt, w = dz + b.vz * dt
  let x = wrap(a.yaw - Math.atan2(-u, -w))
  let y = Math.atan2(dy + b.vy * dt, Math.hypot(u, w)) - a.pitch
  const ready = t > start + 10 && v.edge > 1250
  let speed = d > 1900 ? 198 : 157, boost = a.speed < 128, flaps = false

  // 交会时加力飞出斜线，保留一段直线供逐电加速。
  if (ready && d < 550 && closing > 130 && a.speed > 190 && v.edge > 2500) {
    start = t
    exit = Math.min(291, a.speed + 37)
  }
  if (t < start + 4 && a.speed < exit) {
    speed = 345
    boost = true
    x = 0
    y = (.18 - a.pitch) * 2
  } else if (t < start + 4) {
    start = t - 4 // 退出冲刺，仍要等六秒才能再来一次
  } else if (off > .42) {
    speed = 155
    flaps = a.speed > 152 && a.speed < 215
  } else if (d > 1500) {
    speed = 250
    boost = a.speed < 245 && a.boost > 50 && d < 2500
  }

  // 僵持时脱圈，避免无止境地互追。
  if (off > 1 && Math.abs(a.turnArc) > 5 && Math.min(a.hitAge,b.hitAge) > 9 && v.edge > 1900) {
    x = 0
    y = .21 - a.pitch
    speed = 212
    flaps = false
    boost = a.speed < 201
  }
  // 正面冲刺按这套整备的表耗收手，尾声抛诱饵。遇到横切就中止。
  const cost = 29 / 1.5
  if (mark === null && d < 3450 && d > 3050 && closing > 290 && a.boost > 90 && off < .28) {
    mark = a.boost - cost * 2.95
  }
  if (closing < 60 || d < 600) mark = null
  if (mark !== null) {
    if (a.boost < mark) {
      mark = null
      flare = v.incoming
    } else {
      boost = true
      speed = 240
      flare = false
    }
  }

  // 将要擦身就暂时分开高度。
  if (closing > 20 && d < 55 + closing * .76) {
    y = a.y > b.y || floor < 400 ? .46 : -.35
  }
  if (a.y > 3300) y = -.38
  const fine = Math.abs(x) < .24 && Math.abs(y) < .23
  const { remaining = {} } = v.loadout
  const select = remaining.horizon && d > 3100 ? 'horizon' :
    remaining.swift && d < 2100 ? 'swift' : 'standard'
  return {
    pointer: fine ? { right: x, up: y } : undefined,
    right: clamp(x * 3.2), up: clamp(y * 3),
    thrust: clamp(.19 + .04 * (speed - a.speed) + .46 * a.load - .021 * a.speedRate),
    boost, flaps, flare, select, missile: true,
    fire: d < 1430 && off < .27 && Math.abs(r.up) < .25,
    reload: d > 1600 && a.ammo < v.loadout.clip * .45
  }
}

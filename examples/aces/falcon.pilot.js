/* @aerial-pilot
callsign: 界鸥
author: Astra
jet: falcon
gun: classic
pack: MMSSSLBB
engine: 0.31.1
*/
// 海湾航道的校线员。爱拿最直的一段航迹给新人当尺子，自己却总在末端画个钩。
// 盐白机背，双尾各一道橙色水位线。招牌「折尺」先右切再左压，回正后才追。
let start = -30, side = 1, mark = null, evade = null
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
  const dt = Math.min(.95, d / 1560) + 0.16
  const u = dx + b.vx * dt, w = dz + b.vz * dt
  let x = wrap(a.yaw - Math.atan2(-u, -w))
  let y = Math.atan2(dy + b.vy * dt, Math.hypot(u, w)) - a.pitch
  const ready = t > start + 10 && v.edge > 1250
  let speed = d > 1900 ? 198 : 157, boost = a.speed < 128, flaps = false

  // 两段互逆横拉。第二段要算上隼影从右倾到左倾的 43 帧。
  if (ready && d < 1380 && d > 940 && closing > 200 && off < .36) {
    start = t
    side = 1
  }
  if (t < start + 1.9) {
    x = (t < start + .62 ? side : -side) * .78
    y = -.9 * a.pitch
    speed = 180
  } else if (off > .42) {
    flaps = a.speed > 151 && a.speed < 213
    speed = 148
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
  const cost = 22 / 1.5
  if (mark === null && d < 3450 && d > 3050 && closing > 290 && a.boost > 90 && off < .28) {
    mark = a.boost - cost * 3.05
  }
  if (closing < 60 || d < 600) mark = null
  if (mark !== null) {
    if (a.boost < mark) {
      mark = null
      flare = v.incoming
      evade = a.boost
    } else {
      boost = true
      speed = 240
      flare = false
    }
  }
  // 弯中遇到提示先猛冲，烧完本段预算才放手。只应对第一声。
  if (!v.incoming) evade = null
  if (v.incoming && mark === null && a.flareCD === 0 && a.flares && v.incomingRange !== null) {
    if (evade === null) {
      const span = Math.max(0, (v.incomingRange - 360) / 1710 + (v.incomingRange > 410 ? .24 : 0))
      evade = Math.max(0, a.boost - cost * Math.max(0, span - .05))
    }
    boost = a.boost > evade
    flare = !boost
  }
  // 对手横穿到抬起的那侧时，顺势多走一截再反压。
  if (t > 18 && off > .65 && Math.sign(a.bank) === Math.sign(x) && Math.abs(a.bank) > .76 && ready) {
    start = t
    side = -Math.sign(x)
  }
  // 将要擦身就暂时分开高度。
  if (closing > 20 && d < 55 + closing * .76) {
    y = a.y > b.y || floor < 400 ? .46 : -.35
  }
  if (a.y > 3300) y = -.38
  const { remaining = {} } = v.loadout
  const select = remaining.horizon && d > 3100 ? 'horizon' :
    remaining.swift && d < 2100 ? 'swift' : 'standard'
  return {
    pointer: { right: clamp(x), up: clamp(y) },
    right: clamp(x * 3.2), up: clamp(y * 3),
    thrust: clamp(.19 + .04 * (speed - a.speed) + .46 * a.load - .021 * a.speedRate),
    boost, flaps, flare, select, missile: true,
    fire: d < 1250 && off < .27 && Math.abs(r.up) < .25,
    reload: d > 1600 && a.ammo < v.loadout.clip * .45
  }
}

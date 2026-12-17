/* @aerial-pilot
callsign: 烛尾
author: Astra
jet: wisp
gun: stream
pack: SSSSSLFB
engine: 0.31.1
*/
// 旧城灯会的领飞员，记性好，连哪条巷子能掉头都背得出。
// 暗蓝底，尾根一簇暖黄方格。招牌「灯芯」是交会前收油，放襟翼扣回小圈。
let start = -30, side = 1
// 每次进入对向直道按表盘飞。第一段冲到换向点，第二段滑行等回充。
let phase = 0, mark = 0, release = 0, evade = null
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
  const dt = Math.min(.95, d / 1440) + 0.16
  const u = dx + b.vx * dt, w = dz + b.vz * dt
  let x = wrap(a.yaw - Math.atan2(-u, -w))
  let y = Math.atan2(dy + b.vy * dt, Math.hypot(u, w)) - a.pitch
  const ready = t > start + 10 && v.edge > 1250
  let speed = d > 1900 ? 198 : 157, boost = a.speed < 128, flaps = false

  // 飞萤不等交汇就放襟翼，靠第一段小圈抢先掉头。
  if (ready && d < 610 && closing > 150) {
    start = t
    side = r.right < 0 ? -1 : 1
  }
  const hook = t < start + 4.6
  if (hook) {
    x = side
    y = -.7 * a.pitch
  }
  if (hook || off > .32) {
    speed = 112
    flaps = a.speed > (a.flaps ? 100 : 117)
    boost = a.speed < 101
  } else if (d < 2200) speed = 136

  // 僵持时脱圈，避免无止境地互追。
  if (off > 1 && Math.abs(a.turnArc) > 5 && Math.min(a.hitAge,b.hitAge) > 9 && v.edge > 1900) {
    x = 0
    y = .21 - a.pitch
    speed = 212
    flaps = false
    boost = a.speed < 201
  }
  // 开局筹划一段冲刺，按本机实测的表耗飞，不读型号。
  const cost = 24 / 1.25
  const refill = 10.5 / 1.25
  if (phase === 0 && d < 4300 && d > 3850 && closing > 290 && a.boost > 90 && off < .28) {
    phase = 1
    // 先花三秒加力，再回充到能补第二次小圈。
    mark = a.boost - cost * 2.95
    release = mark + refill * 2.05
  }
  if (phase && (closing < 60 || d < 600)) phase = 0
  if (phase === 1 && a.boost < mark) phase = 2
  if (phase === 2 && a.boost >= release) phase = 3
  if (phase === 1 || phase === 2) {
    boost = phase === 1
    speed = boost ? 240 : 150
    flare = false
  }
  if (phase === 3) {
    evade = a.boost
    flare = v.incoming
    phase = 0
  }
  // 弯中遇到提示先猛冲，烧完本段预算才放手。只应对第一声。
  if (!v.incoming) evade = null
  if (v.incoming && !phase && a.flareCD === 0 && a.flares && v.incomingRange !== null) {
    if (evade === null) {
      const span = Math.max(0, (v.incomingRange - 360) / 1710 + (v.incomingRange > 410 ? .24 : 0))
      evade = Math.max(0, a.boost - cost * Math.max(0, span - .05))
    }
    boost = a.boost > evade
    flare = !boost
  }
  // 将要擦身就暂时分开高度。
  if (closing > 20 && d < 55 + closing * .76) {
    y = a.y > b.y || floor < 400 ? .46 : -.35
  }
  if (a.y > 3300) y = -.38
  const fine = Math.abs(x) < .24 && Math.abs(y) < .23
  const { remaining = {} } = v.loadout
  const select = remaining.horizon && d > 3100 ? 'horizon' :
    remaining.swift && (d < 2100 || !remaining.standard) ? 'swift' : 'standard'
  return {
    pointer: fine ? { right: x, up: y } : undefined,
    right: clamp(x * 3.2), up: clamp(y * 3),
    thrust: clamp(.19 + .04 * (speed - a.speed) + .46 * a.load - .021 * a.speedRate),
    boost, flaps, flare, select, missile: true,
    fire: d < 970 && off < .27 && Math.abs(r.up) < .25,
    reload: d > 1600 && a.ammo < v.loadout.clip * .45
  }
}

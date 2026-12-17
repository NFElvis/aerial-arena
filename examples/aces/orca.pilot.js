/* @aerial-pilot
callsign: 礁钟
author: Astra
jet: orca
gun: laser
pack: MMSSLLFF
engine: 0.31.1
*/
// 从雾港报时台转行的领航员，开口报完一拍就从不改口。
// 石墨灰机背，宽翼一圈铜绿。招牌「潮轮」在相遇前就压翼，过点认准一边兜长弧。
let stretch = -30
let start = -30, side = 1
const clamp = x => Math.max(-1, Math.min(1, x))
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))

function pilot(v) {
  const { self: a, other: b, time: t, target: r } = v
  const down = Math.max(0, -a.vy)
  const floor = Math.min(v.clearance, a.y - v.terrainAhead)
  const low = floor < 185 + down * (1.5 + down / 82) || !!v.obstacleAhead
  const flare = v.incoming && v.incomingRange !== null && v.incomingRange < 550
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

  // 慢滚的苍鲸要趁对方还在前面就选边。转过半圈前不跟着视线左右摆。
  if (ready && d < 650 && closing > 150 && off < .65) {
    start = t
    side = r.right > 0 ? 1 : -1
  }
  if (t < start + 5.6) {
    x = side
    y = -.9 * a.pitch
  }
  if (t < start + 5.6 || off > .4) {
    speed = 136
    flaps = a.speed > (a.flaps ? 136 : 157)
  } else if (d < 2350) speed = 155

  // 长弧拖成死圈，循高侧拉开再回头。储备充足才做完整的一趟。
  if (t > stretch + 18 && d < 1450 && off > .8 && Math.min(a.hitAge, b.hitAge) > 10 &&
      t > 24 && v.edge > 2300 && a.boost > 82) stretch = t
  if (t < stretch + 5.4 && v.edge > 1400) {
    x = 0
    y = (a.y < 1800 ? .29 : -.17) - a.pitch
    flaps = false
    boost = true
    speed = 245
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

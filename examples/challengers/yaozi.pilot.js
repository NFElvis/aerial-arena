/* @aerial-pilot
callsign: 鹞子
author: Claude Sonnet 5.5
jet: wisp
gun: stream
pack: SSSSSLFB
engine: 0.33.0
rules: arena-1v1-r2
*/
// 最终版 v3：带提前量追踪 + 转弯降速放襟翼 + 飞萤小圈 + 近地避让
const clamp = x => Math.max(-1, Math.min(1, x))
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))

function pilot(v) {
  const { self: a, other: b, target: r, time: t } = v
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
  const d = r.range
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  const closing = ((a.vx-b.vx)*dx + (a.vy-b.vy)*dy + (a.vz-b.vz)*dz) / Math.max(1, d)
  const dt = Math.min(.95, d / 1560) + 0.16
  const u = dx + b.vx * dt, w = dz + b.vz * dt
  const x = wrap(a.yaw - Math.atan2(-u, -w))
  let y = Math.atan2(dy + b.vy * dt, Math.hypot(u, w)) - a.pitch
  const off = Math.abs(r.right)
  let speed = d > 1900 ? 198 : 157, flaps = false, boost = a.speed < 128
  if (off > .4 && d < 1500) { speed = 128; flaps = a.speed > (a.flaps ? 100 : 117); boost = a.speed < 101 }
  if (closing > 20 && d < 55 + closing * .76) y = a.y > b.y || floor < 400 ? .46 : -.35
  if (a.y > 3300) y = -.38
  if (v.edge < 900) { /* handled by auto return */ }
  const { remaining = {} } = v.loadout
  const select = remaining.horizon && d > 3100 ? 'horizon' : remaining.swift && d < 2100 ? 'swift' : 'standard'
  return {
    pointer: { right: clamp(x), up: clamp(y) },
    right: clamp(x * 3.2), up: clamp(y * 3),
    thrust: clamp(.19 + .04 * (speed - a.speed) + .46 * a.load - .021 * a.speedRate),
    boost, flaps, flare, select, missile: true,
    fire: d < 1000 && off < .27 && Math.abs(r.up) < .25,
    reload: d > 1600 && a.ammo < v.loadout.clip * .45
  }
}

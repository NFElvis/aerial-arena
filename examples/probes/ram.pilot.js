/* @aerial-pilot
callsign: 神风快递
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：只求机体接触，检验相撞代价和内置飞行员的让行。永不开火。
// 估计两条航迹何时交会，朝对方那时的位置飞。擦过就减速回转，再试一次。
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))
const clamp = x => Math.max(-1, Math.min(1, x))
function pilot(v) {
  const a = v.self, r = v.target
  const low = Math.min(v.clearance, a.y - v.terrainAhead) < 145 + Math.max(0, -a.vy) * 2
  const flare = v.incoming && v.incomingRange !== null && v.incomingRange < 520
  if (low || v.obstacleAhead) return { up: 1, thrust: 1, flare }
  if (!v.visible) return { right: v.lastSeen ? clamp(r.right) : .38, up: .24 - a.pitch, thrust: .4, flare }
  const b = v.other
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  const approach = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy + (a.vz - b.vz) * dz) / Math.max(1, r.range)
  const t = Math.min(2.1, r.range / Math.max(90, approach))
  const x = dx + b.vx * t, z = dz + b.vz * t
  const right = wrap(a.yaw - Math.atan2(-x, -z))
  const up = Math.atan2(dy + b.vy * t, Math.hypot(x, z)) - a.pitch
  const turn = Math.abs(r.right) > .95
  return {
    pointer: { right: clamp(right), up: clamp(up) },
    thrust: turn ? clamp((155 - a.speed) / 30) : 1, flaps: turn,
    boost: !turn && r.range < 1800 && a.boost > 0, flare
  }
}

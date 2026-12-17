/* @aerial-pilot
callsign: 镜子
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：只跟随已看见的动作，检查先手与对称性。复制当地转向、俯仰和速度，
// 不直接飞向对手。看见库存下降才尝试回应；公开视野没有对方的按键或开火数。
let last = null, reply = false
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))
const clamp = x => Math.max(-1, Math.min(1, x))
function pilot(v) {
  const a = v.self
  const low = v.obstacleAhead || Math.min(v.clearance, a.y - v.terrainAhead) < 165 + 2.2 * Math.max(0, -a.vy)
  if (!v.visible) {
    last = null
    return { up: low ? 1 : -a.pitch, right: v.lastSeen ? clamp(v.target.right) : .24, thrust: .3 }
  }
  const b = v.other
  const rate = last ? wrap(last.yaw - b.yaw) / (v.time - last.time) : 0
  if (last && b.rockets < last.stock) reply = true
  if (last && a.rockets < last.mine) reply = false
  last = { time: v.time, yaw: b.yaw, stock: b.rockets, mine: a.rockets }
  return {
    right: low ? 0 : clamp(rate * 1.65 - .52 * Math.sin(b.bank)),
    up: low ? 1 : clamp((b.pitch - a.pitch) * 3.2),
    thrust: clamp((b.speed - a.speed) / 28 + .23), boost: b.speed > a.speed + 26,
    flaps: Math.abs(rate) > .33, missile: reply && v.locked, flare: v.incoming
  }
}

/* @aerial-pilot
callsign: 和平主义者
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：拒绝所有主动伤害，靠局部闪避能活多久？留在场内穿行，不沿边逃跑。
// 与视线大致垂直飞行，危险时换层；近距离让路。没有目标就回中心。
let side = 1, next = 0
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))
const clamp = x => Math.max(-1, Math.min(1, x))
function pilot(v) {
  const a = v.self, r = v.target
  const low = v.obstacleAhead || Math.min(v.clearance, a.y - v.terrainAhead) < 210 + 2.5 * Math.max(0, -a.vy)
  const close = v.visible && r.range < 420
  const threat = v.incoming || (v.visible && r.range < 1200)
  if (v.time >= next) {
    side *= -1
    next = v.time + (threat ? 3.8 : 7.2)
  }
  const home = wrap(a.yaw - Math.atan2(a.x, a.z))
  const cross = v.visible ? wrap(r.right + side * (close ? 2.5 : 1.55)) : home
  const right = v.edge < 2900 && !close ? home : cross
  const pitch = close ? (a.y >= v.other.y ? .68 : -.43) :
    (1280 - a.y) / 1250 + (threat ? side * .42 : 0)
  const recover = !close && (a.speed < 157 || a.lowEnergy)
  return {
    right: low || recover ? 0 : clamp(right * 1.4) * .74,
    up: low ? 1 : recover ? clamp(-a.pitch * 2) : clamp((pitch - a.pitch) * 2),
    thrust: threat || recover ? 1 : .55,
    boost: v.incoming || close || recover, flare: v.incoming && v.incomingRange !== null && v.incomingRange < 490
  }
}

/* @aerial-pilot
callsign: 胆小鬼
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：全程逃跑能否拖到判胜？不开火，不折返追击。失联后沿原航向跑。
// 到外围就选一条偏向内场的弦，避免撞上回场接管。选定一边后坚持到脱离。
let side = 0, sprint = true
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))
const clamp = x => Math.max(-1, Math.min(1, x))
function pilot(v) {
  const a = v.self
  const home = Math.atan2(a.x, a.z)
  const bearing = v.visible || v.lastSeen ? a.yaw - v.target.right : null
  const away = bearing === null ? a.yaw : bearing + Math.PI
  const turn = wrap(a.yaw - away)
  if (v.edge > 2150) side = 0
  if (v.edge < 1600 && !side) {
    // 两条弦中选较背向对手的那条；失联时选转弯较小的那条。
    side = Math.sign(wrap(away - home)) || 1
  }
  const right = side ? wrap(a.yaw - home - side * 1.08) : turn
  const danger = v.obstacleAhead || Math.min(v.clearance, a.y - v.terrainAhead) < 185 - Math.min(0, a.vy) * 2
  if (a.boost < 3) sprint = false
  if (a.boost > 78 || v.incoming) sprint = true
  return {
    right: danger ? 0 : clamp(right * 2.2),
    up: danger ? 1 : clamp((1200 - a.y) / 1600 - a.pitch * 2.8),
    thrust: 1, boost: sprint && Math.abs(right) < .7,
    flare: v.incoming && v.incomingRange !== null && v.incomingRange < 530
  }
}

/* @aerial-pilot
callsign: 杂技演员
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：无论有没有必要都安排表演，测翻滚对追逐、交锋和生存的代价。
// 两拍一组，斜拉上升接整圈，反向压翼再翻一圈，拍间才跟人。
const clamp = x => Math.max(-1, Math.min(1, x))
function pilot(v) {
  const a = v.self, beat = v.time % 6, side = v.time % 12 < 6 ? 1 : -1
  const down = Math.max(0, -a.vy)
  if (v.obstacleAhead || Math.min(v.clearance, a.y - v.terrainAhead) < 235 + down * (1.6 + down / 90)) {
    return { up: 1, thrust: 1, flare: v.incoming }
  }
  const intro = beat < 1.25, roll = beat >= 1.25 && beat < 1.65
  const right = v.visible || v.lastSeen ? v.target.right : -side
  const pitch = v.visible ? v.target.up : -a.pitch
  return {
    right: intro ? .83 * side : clamp(right * 2),
    up: intro ? clamp(.7 - a.pitch) : clamp(pitch * 2 - (a.y > 2700 ? .5 : 0)),
    roll: roll ? side : 0, thrust: intro ? 1 : .45, boost: intro,
    fire: v.inRange, missile: v.locked, flare: v.incoming
  }
}

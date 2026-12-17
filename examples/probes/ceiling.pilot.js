/* @aerial-pilot
callsign: 平流层居民
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：爬到 4400 米上限后留在顶层，检查自动压低与远距离交锋。
// 爬升优先，低速时稍放平；只在顶层转向，不为追人俯冲。
const clamp = x => Math.max(-1, Math.min(1, x))
function pilot(v) {
  const a = v.self
  const gap = 4400 - a.y
  const pitch = Math.min(.88, Math.max(.14, (a.speed - 120) / 75), gap / 310)
  const high = gap < 360
  return {
    right: high ? (v.visible || v.lastSeen ? clamp(v.target.right * 2) : .35) : 0,
    up: clamp((pitch - a.pitch) * 2.8), thrust: 1,
    boost: gap > 400 && a.speed < 215,
    select: v.loadout.remaining.horizon && v.visible && v.target.range > 2700 ? 'horizon' : 'standard',
    flare: v.incoming, missile: v.locked, fire: v.inRange
  }
}

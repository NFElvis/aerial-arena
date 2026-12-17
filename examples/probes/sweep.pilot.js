/* @aerial-pilot
callsign: 地板清洁工
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：沿谷底来回扫过，检查地形预告和低空辅助。绝不为追人抬高航线。
// 平地贴着 65 米飞。用垂直速度提前收杆，遇到险情才拉满。
let direction = 0, end = 0
const clamp = x => Math.max(-1, Math.min(1, x))
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))
function pilot(v) {
  const a = v.self, down = Math.max(0, -a.vy)
  if (!direction) {
    direction = Math.sign(a.vz) || 1
    end = Math.sign(a.z)
  }
  let heading
  if (v.map === 'pillars') {
    // 峰林中央有直壁，1.8 秒的预告来不及翻越。沿出生点外侧河滩绕圈。
    const z = a.z - end * 3790
    heading = Math.atan2(a.x, z) + (1.57 - clamp((Math.hypot(a.x, z) - 565) / 430))
  } else {
    if (a.z * direction > 3050) direction *= -1
    // 中线穿城，峡湾里向内侧水道稍偏。
    const x = v.map === 'fjord' ? 170 * clamp((a.z + 900) / 1350) : 0
    heading = Math.atan2(a.x - x, -direction * 520)
  }
  const margin = Math.min(v.clearance, a.y - v.terrainAhead)
  const pull = !!v.obstacleAhead || v.clearance < 29 + down * (.78 + down / 85)
  const pitch = Math.max(-.42, Math.min(.66, (65 - margin - a.vy * .9) / 330))
  let right = wrap(a.yaw - heading)
  // 峡湾两端的开阔水面都在去程左手边。提前锁定掉头方向，避免撞上内岸。
  const fjord = v.map === 'fjord'
  if (fjord && a.z * direction < -2700 && Math.abs(right) > 1.8) right = -1.8
  return {
    right: pull || Math.abs(a.pitch) > .52 || (a.vy > 8 && margin > 160) ? 0 : clamp(right * 2.6) * .82,
    up: pull ? 1 : Math.max(-.46, clamp((pitch - a.pitch) * 2.8)),
    thrust: clamp(.22 + (157 - a.speed) / 38), lowAssist: true,
    boost: fjord && a.speed < 140,
    flaps: Math.abs(right) > .7, flare: v.incoming, fire: v.inRange, missile: v.locked
  }
}

/* @aerial-pilot
callsign: 剪霞
author: Astra
jet: raven
gun: laser
pack: MMSSSLFF
engine: 0.31.1
*/
// 替山口滑翔场拍过落日，最爱让两道翼尖云在镜头里交叉。
// 紫黑底，翼尖一深一浅两片绯红。招牌「双折」是急压一侧，立刻反扣，抬头换层。
let cork = -30
let start = -30, side = 1, mark = null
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
  const dt = Math.min(.95, d / 10800) + 0.16
  const u = dx + b.vx * dt, w = dz + b.vz * dt
  let x = wrap(a.yaw - Math.atan2(-u, -w))
  let y = Math.atan2(dy + b.vy * dt, Math.hypot(u, w)) - a.pitch
  const ready = t > start + 10 && v.edge > 1250
  let speed = d > 1900 ? 198 : 157, boost = a.speed < 128, flaps = false

  // 用逆翎的反打速度画两个相接的弯，末段拉起从高侧追。
  if (ready && d < 980 && closing > 185 && off < .48) {
    start = t
    side = r.right > 0 ? -1 : 1
  }
  if (t < start + 2.4) {
    x = t < start + .85 ? side : -side
    y = (t < start + .85 ? -.32 : .58) - a.pitch
    speed = 168
  } else if (off > .45) {
    speed = 147
    flaps = a.speed > 152 && a.speed < 207
  }

  // 拧不开就做一圈上升滚转。按逆翎整圈约两秒的节奏松杆。
  if (t > cork + 15 && d < 1550 && off > .72 && Math.min(a.hitAge,b.hitAge) > 8 &&
      t > 22 && v.edge > 1900 && a.boost > 60 && floor > 420) {
    cork = t
    side = Math.sign(x) || 1
  }
  if (t < cork + 2 && floor > 320) {
    return { manual: true, right: side, up: .38, boost: true, thrust: 1, flare }
  }
  // 正面冲刺按这套整备的表耗收手，尾声抛诱饵。遇到横切就中止。
  const cost = 26
  if (mark === null && d < 3450 && d > 3050 && closing > 290 && a.boost > 90 && off < .28) {
    mark = a.boost - cost * 3.05
  }
  if (closing < 60 || d < 600) mark = null
  if (mark !== null) {
    if (a.boost < mark) {
      mark = null
      flare = v.incoming
    } else {
      boost = true
      speed = 240
      flare = false
    }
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

// 公开接口的短程序。单机追击，编队也可用。不要在代码里读取裁判状态。
function pilot(v) {
  const a = v.self, b = v.other, r = v.target, d = r.range
  const danger = v.incomingTime ?? 99
  const flare = danger < .65
  const turn = a.bank > 0 ? -1 : 1
  if (Math.min(v.clearance, a.y - v.terrainAhead) < 210 + Math.max(0, -a.vy) * 2 || v.obstacleAhead)
    return { up: 1, thrust: 1, flare }
  if (danger < 1.45 || v.warning?.kind === 'lance' && v.warning.ticks < 42 ||
      v.bursts?.some(q => Math.hypot(q.x-a.x-a.vx*q.ticks/60, q.y-a.y-a.vy*q.ticks/60,
        q.z-a.z-a.vz*q.ticks/60) < q.radius+12))
    return { right: turn, up: .48 - a.pitch, thrust: 1, flare }
  if (!v.visible) return {right: v.lastSeen ? r.right : .25, up:.05-a.pitch, thrust:.7}
  const goal = Math.abs(r.right) > .8 ? 168 : Math.max(145, Math.min(238,b.speed+(d-430)*.08))
  const thrust = .4 + .026*(goal-a.speed) + .28*a.load
  const boost = a.speed < goal-23 && a.boost > 18
  const lead = a.gun === 'laser' ? 0 : d / (a.gun === 'heavy' ? 1290 : 1560)
  const x = b.x-a.x+b.vx*lead, z = b.z-a.z+b.vz*lead
  const yaw = a.yaw - Math.atan2(-x,-z)
  const right = Math.atan2(Math.sin(yaw),Math.cos(yaw))
  const up = Math.atan2(b.y-a.y+b.vy*lead,Math.hypot(x,z))-a.pitch
  if (Math.abs(r.right)>.75) return {right:2*r.right, up:r.up - a.pitch*.4, thrust, boost}
  return {thrust, boost, flare, pointer:{right:right*1.48, up:up*1.5},
    fire:d<1180 && Math.hypot(right*Math.cos(a.pitch),up)<.07, missile:v.locked && d<1750 && d>155}
}

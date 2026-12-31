// 双机交叉掩护。两个座位加载同一份脚本，各自维护状态，只用 order 传递命令。
// 推荐两机都用逆翎、星弦，带两枚岩鹰、两枚雨燕和两组诱饵，首发岩鹰。
// node tools/raid/train.mjs --rules R8 --boss elite --team 2 --pilot1 examples/raid/pair.js --pilot2 examples/raid/pair.js --kit1 raven:laser:RRRRSSFF:comet --kit2 raven:laser:RRRRSSFF:comet

let until = 0, side = 0, request = 0, contact = false
const clip = x => Math.max(-1, Math.min(1, x))
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))

function pilot(v) {
  const {time, self:a, other:b, target:r, warning:w} = v
  const d = r.range, wing = v.id !== 1, ally = v.allies[0]
  const inbound = v.incomingTime ?? 99

  // 按惯性估算起爆时本机的位置。仅在预计航线与空爆区冲突时改变航向。
  const fence = v.bursts?.some(q => {
    const t = q.ticks / 60
    return Math.hypot(q.x - a.x - a.vx*t, q.y - a.y - a.vy*t, q.z - a.z - a.vz*t) < q.radius + 20
  })
  const rail = w?.kind === 'lance' && w.ticks <= 43 && w.ticks > 0
  const closing = inbound < 1.28 || w?.kind === 'frost' && w.ticks < 22
  if (closing || fence || rail || w?.kind === 'salvo') request = time + 3
  const order = wing ? undefined : request > time ? 'cover' : d > 2050 ? 'split' : 'attack'
  const c = {order, flare:inbound < .51, thrust:1}
  if (Math.min(v.clearance, a.y - v.terrainAhead) < 210 + Math.max(0, -a.vy)*2 || v.obstacleAhead)
    return {...c, up:1}

  // 一次规避期间坚持原方向，避免来弹倒计时跳变使机体反复换边。
  if (fence || closing || rail || w?.kind === 'salvo' && w.ticks < 31) {
    if (time >= until) side = Math.abs(a.bank) > .35 ? -Math.sign(a.bank) : wing ? -1 : 1
    until = time + (rail ? .78 : fence ? .5 : .23)
  }
  if (time < until) {
    return {...c, right:side, up:(a.vy < 0 && v.clearance > 590 ? -.32 : .45) - a.pitch,
      boost:a.speed < 218 && a.boost > 15}
  }

  // 遭遇山脊遮挡时两机分层爬升。短暂失去目标时保留上一条目视方向。
  if (v.visible) contact = true
  if (!v.visible) {
    if (v.lastSeen) return {...c, right:r.right, up:.15 - a.pitch}
    if (!contact && time < 19) return {...c, right:wing ? -.09 : 0,
      up:(wing ? .29 : .43) - a.pitch*1.3, boost:a.speed < 177}
    return {...c, right:.44, up:.15 - a.pitch}
  }

  // 长机放慢交会速度，僚机加速从侧方入场。长机遭攻击时僚机收紧跟踪间隔。
  const mateRange = ally ? Math.hypot(ally.x - a.x, ally.y - a.y, ally.z - a.z) : Infinity
  const cover = wing && ally && v.order === 'cover'
  const bend = Math.abs(r.right) > .74
  const goal = d > 1540 ? (wing ? 208 : 165) : bend ? 150 :
    Math.max(140, Math.min(257, b.speed + (d - (cover ? 255 : 385))*.16))
  c.thrust = clip(.36 + .027*(goal - a.speed) + .36*a.load)
  c.boost = a.speed < goal - 21 && a.boost > 17
  if (wing && ally && v.order === 'split' && d > 3100 && mateRange < 760)
    return {...c, right:-.63, up:(b.y - a.y)/960 - a.pitch*1.65}
  if (wing && mateRange < 87) return {...c, right:-1, up:.35 - a.pitch}
  if (bend || d < 107)
    return {...c, right:d < 107 ? (wing ? -1 : 1) : 2*r.right, up:(b.y - a.y)/710 - 1.5*a.pitch}

  // 激光跟瞄只补偿机头响应。友机横穿射线时停火，岩鹰由长机先射、僚机稍后再射。
  const lag = .14
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, ratio = mateRange / d
  const dx = x + (b.vx - a.vx)*lag, dy = y + (b.vy - a.vy)*lag, dz = z + (b.vz - a.vz)*lag
  const blocked = ally && mateRange < d + 60 &&
    Math.hypot(ally.x - a.x - x*ratio, ally.y - a.y - y*ratio, ally.z - a.z - z*ratio) < 49
  return {...c, pointer:{right:wrap(a.yaw - Math.atan2(-dx, -dz))*1.65,
      up:(Math.atan2(dy, Math.hypot(dx, dz)) - a.pitch)*1.65},
    fire:!blocked && d < 1050 && Math.hypot(r.right*Math.cos(a.pitch), r.up) < .065 + 6/d,
    missile:!blocked && v.locked && d > (a.speed > b.speed ? 150 : 115) && d < (wing ? 2370 : 3000)}
}

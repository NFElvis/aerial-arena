// AA-R15B 基础示例。每个机位在自己的环境里调用 pilot(v)。
function pilot(v) {
  const a = v.self
  const cmd = { thrust: 0.85 }
  const near = v.terrainFan?.center.near ?? v.terrainAhead
  if (v.obstacleAhead || Math.min(v.clearance, a.y - near) < 160 + Math.max(0, -a.vy * 2)) {
    cmd.up = 1
    return cmd
  }
  if (!v.visible) {
    const seen = v.enemies.find(e => e.visible)
    if (seen) cmd.targetId = seen.id
    cmd.up = (a.y < 1200 ? 0.3 : 0) - a.pitch
    return cmd
  }
  const r = v.target
  cmd.targetId = v.targetId
  cmd.pointer = { right: r.right, up: r.up }
  cmd.fire = v.inRange
  cmd.missile = v.locked
  cmd.flare = v.incomingTime !== null && v.incomingTime < 1
  return cmd
}

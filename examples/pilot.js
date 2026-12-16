// 程序 A 在长时间绕圈后短暂改平，等速度恢复再转回来。
let levelUntil = -20

// 每秒调用 10 次。正值向右、向上，范围 -1 到 1。
function pilot(view) {
  const { self, target, clearance, terrainAhead } = view
  const falling = Math.max(0, -self.vy)
  const low = clearance < 210 + falling * 1.8 || self.y - terrainAhead < 260 + falling * 1.6
  // 视野外只记得最后的位置。没有记录时平稳爬升。
  if (!view.visible) {
    const up = self.y < 1780 ? 0.45 : 0
    return {
      right: view.lastSeen ? target.right : 0,
      up: low ? 1 : up - self.pitch,
      thrust: 0.42
    }
  }
  // 低速时补油，转弯负荷积累后收至八成，保留小幅修正。
  const recover = self.speed < 155 || self.stall > 0
  const limit = recover || self.sustained > 0.42 ? 0.8 : 1
  // 交会时各自靠右。已经擦身而过就恢复转向，避免连续向外绕。
  const other = view.other
  const closing = ((self.vx-other.vx)*(other.x-self.x) + (self.vy-other.vy)*(other.y-self.y)
    + (self.vz-other.vz)*(other.z-self.z)) / Math.max(1, target.range)
  const relative = Math.hypot(self.vx-other.vx, self.vy-other.vy, self.vz-other.vz)
  const gap = target.range * Math.sqrt(Math.max(0, 1 - (closing / Math.max(relative, 1)) ** 2))
  const pass = self.realistic && closing > 30 && gap < 68 && target.range < 80 + closing * 1.65
  const crowded = self.realistic && target.range < 102
  const quiet = Math.min(self.hitAge, other.hitAge)
  const room = clearance > 360 && !low && !view.obstacleAhead && !view.incoming && view.edge > 1100
  if (!room || quiet < 1) levelUntil = Math.min(levelUntil, view.time)
  if (room && view.time > 30 && quiet > 16 && view.time > levelUntil + 14 &&
      Math.abs(target.right) > 1.1 && target.range > 280 && view.edge > 1550) {
    levelUntil = view.time + 3.7
  }
  const open = room && view.time < levelUntil
  const smooth = !open && !low && !pass && !crowded && Math.abs(target.right) < .46
  return {
    pointer: smooth ? {right: target.right, up: target.up} : undefined,
    right: low ? 0 : pass ? 1 : crowded || open ? 0 : Math.max(-limit, Math.min(limit, target.right * 2.4)),
    up: low ? 1 : pass || crowded ? .26 - self.pitch : open ? -self.pitch : target.up * 2.6,
    thrust: open ? 1 : recover ? 0.35 : target.range > 900 ? 0.45 : -0.2 + 0.1 * Math.sin(self.z / 240),
    boost: open || target.range > 1800,
    roll: 0,
    missile: view.locked,
    flare: view.incoming,
    fire: view.inRange
  }
}

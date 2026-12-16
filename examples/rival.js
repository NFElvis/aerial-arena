// 示例 B 在长时间盘旋时短暂拉平，给飞机留出恢复速度的时间。
function pilot(view) {
  const { time, self, other, target, clearance, terrainAhead } = view
  const change = time > 18 && Math.abs(self.recentTurn) > 1.9 && self.straightTime < 1.6 &&
    self.hitAge > 8 && other.hitAge > 8 && Math.abs(target.right) > 1.4
  // 高速下降时，把下一秒可能损失的高度计入余量。
  const sinking = Math.max(0, -self.vy)
  const low = clearance < 230 + 1.8 * sinking || self.y - terrainAhead < 280 + 1.8 * sinking
  if (!view.visible) {
    // 失去视野后沿原航线飞行，爬高后缓慢转弯。
    const high = self.y > 1760
    return {
      right: high ? 0.32 : 0,
      up: low ? 1 : (high ? 0 : 0.55) - self.pitch,
      thrust: 0.45
    }
  }
  const limit = self.sustained > 0.4 || self.speed < 150 ? 0.78 : 1
  // 预留一条不和另一架飞机重叠的航线。先顾地形，再改变高度。
  const speed = Math.hypot(self.vx-other.vx, self.vy-other.vy, self.vz-other.vz)
  const closing = ((self.vx-other.vx)*(other.x-self.x) + (self.vy-other.vy)*(other.y-self.y)
    + (self.vz-other.vz)*(other.z-self.z)) / Math.max(1, target.range)
  const gap = target.range * Math.sqrt(Math.max(0, 1 - (closing / Math.max(speed, 1)) ** 2))
  const pass = self.realistic && closing > 20 && gap < 76 && target.range < 80 + speed * 1.55
  const crowded = self.realistic && target.range < 120
  const move = (self.y > other.y + 25 || clearance < 510 ? .4 : -.23) - self.pitch
  const smooth = !low && !pass && !crowded && Math.abs(target.right) < .52
  return {
    pointer: smooth ? {right: target.right, up: target.up} : undefined,
    right: low || change || crowded ? 0 : pass ? .72 : Math.max(-limit, Math.min(limit, target.right * 2.2)),
    up: low ? 1 : pass || crowded ? move : change ? -self.pitch * 0.8 : target.up * 2.7,
    thrust: self.speed < 160 ? 0.4 : -0.1,
    boost: change && self.speed < 215,
    roll: 0,
    missile: view.locked,
    flare: view.incoming,
    fire: view.inRange
  }
}

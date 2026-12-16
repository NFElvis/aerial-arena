// 示例 B 在长时间盘旋时短暂拉平，给飞机留出恢复速度的时间。
function pilot(view) {
  const { time, self, other, target, clearance, terrainAhead } = view
  const change = time > 5 && time % 6 < 2.1 &&
    self.hitAge > 2 && other.hitAge > 2
  // 高速下降时，把下一秒可能损失的高度计入余量。
  const sinking = Math.max(0, -self.vy)
  const low = clearance < 230 + sinking || self.y - terrainAhead < 280 + sinking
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
  return {
    right: change ? 0 : Math.max(-limit, Math.min(limit, target.right * 2.2)),
    up: low ? 1 : change ? -self.pitch * 0.8 : target.up * 2.7,
    thrust: self.speed < 160 ? 0.4 : -0.1,
    boost: change && self.speed < 215,
    roll: self.hitAge < 0.2 ? 1 : 0,
    missile: view.locked,
    flare: view.incoming,
    fire: view.inRange
  }
}

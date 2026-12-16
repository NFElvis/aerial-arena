// 每秒调用 10 次。正值向右、向上，范围 -1 到 1。
function pilot(view) {
  const { self, target, clearance, terrainAhead } = view
  const low = clearance < 210 || self.y - terrainAhead < 260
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
  return {
    right: Math.max(-limit, Math.min(limit, target.right * 2.4)),
    up: low ? 1 : target.up * 2.6,
    thrust: recover ? 0.35 : target.range > 900 ? 0.45 : -0.2 + 0.1 * Math.sin(self.z / 240),
    boost: target.range > 1800,
    roll: 0,
    missile: view.locked,
    flare: view.incoming,
    fire: view.inRange
  }
}

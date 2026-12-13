// 每秒调用 10 次。正值向右、向上，范围 -1 到 1。
function pilot(view) {
  const { self, target, clearance, terrainAhead } = view
  const low = clearance < 210 || self.y - terrainAhead < 260
  return {
    right: target.right * 2.4,
    up: low ? 1 : target.up * 2.6,
    thrust: target.range > 900 ? 0.45 : -0.2 + 0.1 * Math.sin(self.z / 240),
    boost: target.range > 1800,
    roll: 0,
    missile: view.locked,
    flare: view.incoming,
    fire: view.inRange
  }
}

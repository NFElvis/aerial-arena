// 示例 B 在僵持时改变高度，展示如何用比赛时钟控制节奏。
function pilot(view) {
  const { time, self, other, target, clearance, terrainAhead } = view
  const change = time > 5 && time % 6 < 2.1 &&
    self.hitAge > 2 && other.hitAge > 2
  const low = clearance < 210 || self.y - terrainAhead < 260
  const wave = Math.sin(time * 0.8) - self.pitch * 0.4
  return {
    right: target.right * (change ? 0.17 : 2.2),
    up: low ? 1 : change ? wave : target.up * 2.7,
    thrust: self.speed < 160 ? 0.4 : -0.1,
    boost: change && self.speed < 215,
    roll: self.hitAge < 0.2 ? 1 : 0,
    missile: view.locked,
    flare: view.incoming,
    fire: view.inRange
  }
}

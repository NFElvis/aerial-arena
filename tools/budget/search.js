// 只用当前视野，粗略推演不同杆量的转向、爬升和离地余量。
const choices = []
for (let i = -10; i <= 10; i++) {
  for (let j = -6; j <= 6; j++) {
    choices.push({ right: i / 10, up: j / 6 })
  }
}

function pilot(view) {
  const { self, target, terrainAhead, clearance } = view
  const floor = Math.max(terrainAhead, self.y - clearance) + 230
  const turn = view.visible || view.lastSeen ? target.right : 0.3
  const climb = view.visible || view.lastSeen ? target.up : 0.12 - self.pitch
  let best, cost = Infinity
  for (const action of choices) {
    let yaw = 0, pitch = 0, height = self.y, penalty = 0
    // 2 秒，每步 0.05 秒。低空优先留出余量，偏转过大也会增加代价。
    for (let k = 0; k < 40; k++) {
      yaw += action.right * 0.014
      pitch += action.up * 0.012
      height += self.speed * 0.05 * Math.sin(self.pitch + pitch)
      penalty += Math.max(0, floor - height) * 0.002
    }
    const score = penalty + (turn - yaw) ** 2 + (climb - pitch) ** 2
      + 0.03 * (action.right ** 2 + action.up ** 2)
    if (score < cost) {
      cost = score
      best = action
    }
  }
  return { ...best, thrust: 0.4 }
}

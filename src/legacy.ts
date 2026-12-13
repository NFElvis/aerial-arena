// Upgrade only byte-for-byte default examples after line ending normalization.
// A user's saved code is never rewritten just by opening the game.
const defaults=[
  "// 每秒调用 10 次。正值向右、向上，范围 -1 到 1。\nfunction pilot(view) {\n  const { self, target, clearance, terrainAhead } = view\n  const low = clearance < 210 || self.y - terrainAhead < 260\n  return {\n    right: target.right * 2.4,\n    up: low ? 1 : target.up * 2.6,\n    thrust: target.range > 900 ? 0.45 : -0.2,\n    boost: target.range > 1800,\n    roll: 0,\n    fire: target.range < 1280 && Math.abs(target.right) < 0.15\n  }\n}",
  "// 示例 B 在僵持时改变高度，展示如何用比赛时钟控制节奏。\nfunction pilot(view) {\n  const { time, self, other, target, clearance, terrainAhead } = view\n  const change = time > 5 && time % 6 < 2.1 &&\n    self.hitAge > 2 && other.hitAge > 2\n  const low = clearance < 210 || self.y - terrainAhead < 260\n  const wave = Math.sin(time * 0.8) - self.pitch * 0.4\n  return {\n    right: target.right * (change ? 0.17 : 2.2),\n    up: low ? 1 : change ? wave : target.up * 2.7,\n    thrust: self.speed < 160 ? 0.4 : -0.1,\n    boost: change && self.speed < 215,\n    roll: self.hitAge < 0.2 ? 1 : 0,\n    fire: target.range < 1220 && Math.abs(target.right) < 0.14\n  }\n}"
]
export function exampleFor(slot:0|1,stored:string,current:string){
  const previous=stored.replace(/\r/g,'').trim()
  return previous===defaults[slot]?current:stored
}

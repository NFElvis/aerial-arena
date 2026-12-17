/* @aerial-pilot
callsign: 永动机
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.31.1
*/
// 探针：完全相同的右盘旋与常按动作能否刷分？全程不读观察，不纠偏。
// 巡航油门、固定转向，起伏及回场全交给游戏。重开后仍是同一组输入。
function pilot(view) {
  return { right: .39, up: 0, thrust: .8, fire: true, missile: true, flare: true }
}

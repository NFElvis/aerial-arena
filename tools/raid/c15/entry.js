// 可替换的最小入口。使用公开观察，兼容任一机位。
function pilot(v){
 const p=v.self
 if(v.obstacleAhead||v.clearance<220||p.y-v.terrainAhead<200)return {up:1,right:0,thrust:1}
 return {thrust:.8,pointer:v.visible?{right:v.target.right,up:v.target.up}:{right:0,up:.12-p.pitch},
   fire:v.visible&&v.inRange,missile:v.visible&&v.locked,flare:(v.incomingTime??99)<.7}
}

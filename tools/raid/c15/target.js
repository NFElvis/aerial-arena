// 校准靶机。只按场况规避，不开火。
let side=1,next=0
function pilot(v){
 const p=v.self,t=v.time,eta=v.incomingTime??99
 if(t>=next){
   side=-side
   next=t+2.8+1.3*Math.sin(t*.51+p.z/800)
 }
 const c={thrust:Math.max(-.4,Math.min(1,.8+(182-p.speed)*.045)),flare:eta<.75}
 if(v.obstacleAhead||p.stalled||p.y-v.terrainAhead+Math.min(0,p.vy*2)<195||v.clearance<210||
    (v.terrainFan?.center.eta??10)<3)return {...c,right:0,up:1,thrust:1,boost:true}
 const edge=v.edge<1850&&p.x*p.vx+p.z*p.vz>0
 const yaw=p.yaw+Math.atan2(-p.x,p.z)
 const close=v.visible&&v.target.range<1430
 const right=edge?Math.atan2(Math.sin(yaw),Math.cos(yaw)):side*(eta<1.6?.85:close?.49:.082)
 const h=Math.max(950+280*Math.sin(t*.31),v.terrainAhead+285)
 return {...c,pointer:{right,up:Math.max(-.22,Math.min(.42,(h-p.y)/930))-p.pitch}}
}

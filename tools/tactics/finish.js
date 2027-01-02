// Symmetric trial. Neither program receives changes until the opposing
// formation has lost one plane. Only seat two is assigned the second pass.
let insideAt,releaseAt=0,waitUntil=0,fromYaw=0
function pilot(v){
 const cmd=basicPilot(v)
 if(v.id!==2||v.enemies.length!==1||!v.allies.length)return cmd
 const p=v.self,b=v.allies[0],q=v.enemies[0],t=v.time
 if(!q.visible||q.range>1375||Math.hypot(q.x-b.x,q.y-b.y,q.z-b.z)>1480||!b.visible){
   insideAt=undefined
   return cmd
 }
 insideAt??=t
 if(cmd.fire||cmd.missile||p.stalled||v.obstacleAhead||v.clearance<225||v.edge<1150||
    (v.incomingTime??99)<2.6||q.range<240||p.speed<120)return cmd
 if(t>waitUntil&&t-insideAt>5&&p.boost>5&&Math.abs(q.right)>.47&&Math.abs(q.up)<.53&&
    (q.vx*(p.x-q.x)+q.vy*(p.y-q.y)+q.vz*(p.z-q.z))<q.speed*q.range*.78){
   waitUntil=t+15;releaseAt=t+3.4;fromYaw=p.yaw
 }
 if(t>=releaseAt)return cmd
 const d=p.yaw-fromYaw,out=releaseAt-t>1.25,clamp=(n,s)=>Math.max(-s,Math.min(s,n))
 const right=out?Math.atan2(Math.sin(d),Math.cos(d)):q.right
 return {pointer:{right:clamp(right,1),up:clamp(out?.57-p.pitch:q.up+.08,1)},
  thrust:1,boost:true,flare:!!cmd.flare,radio:{intent:'flank',tag:'二次切入'}}
}

// Optional experiment on top of any pilot returning a pointer.
// Keep decisions to fire, dodge, use flares and select targets with the pilot.
let priorCue
function pilot(v){
 const cmd=basicPilot(v),q=v.target,p=v.self,old=priorCue
 if(!v.visible||!q||q.range>1500||v.clearance<210||v.obstacleAhead||v.edge<800||
    (v.incomingTime??99)<1.8||cmd.targetId!=null&&cmd.targetId!==v.targetId){
   priorCue=undefined
   return cmd
 }
 const x=q.right-p.yaw,y=q.up+p.pitch
 priorCue={x,y,id:v.targetId,t:v.time}
 const dt=old?v.time-old.t:0
 if(!cmd.pointer||!old||old.id!==v.targetId||dt<=0||dt>.15||
    Math.hypot(q.right,q.up)>.57||Math.hypot(cmd.pointer.right,cmd.pointer.up)>.7)return cmd
 const dx=Math.atan2(Math.sin(x-old.x),Math.cos(x-old.x))/dt,dy=(y-old.y)/dt
 if(Math.abs(dx)>1.5||Math.abs(dy)>1.5)return cmd
 const k=.21*Math.min(1,Math.max(0,(1400-q.range)/600))
 cmd.pointer.right+=k*Math.min(.58,Math.max(-.58,dx))
 cmd.pointer.up+=k*Math.min(.46,Math.max(-.46,dy))
 return cmd
}

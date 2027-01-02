// The covering aircraft volunteers first. Breaking off is optional and short.
// The four-number channel and all measurements are available in normal R15B.
let nextRelay=0,untilRelay=0
function pilot(v){
 const a=v.self,b=v.allies[0],t=v.time,foes=v.enemies.filter(o=>o.visible)
 if(!b||t<9||!foes.length||v.obstacleAhead||v.clearance<195||v.edge<980||
   a.stalled||(v.incomingTime??99)<1.8)return basicPilot(v)
 const dist=(o,p)=>Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z)
 const aimed=(p,q)=>((q.x-p.x)*p.vx+(q.y-p.y)*p.vy+(q.z-p.z)*p.vz)/Math.max(1,p.speed*dist(p,q))
 const pursuing=(x,y)=>dist(x,y)<1780&&aimed(x,y)>.77&&aimed(y,x)<-.25
 const threat=foes.find(o=>pursuing(o,a))
 const viable=foes.find(o=>pursuing(o,b)&&o.range<2600&&Math.hypot(o.right,o.up)<.94)
 const current=foes.find(o=>o.id===v.targetId)
 const change=viable&&viable!==current&&(!current||Math.hypot(current.right,current.up)>.47||current.range>2700)&&!v.locked
 const cmd=basicPilot(change?{...v,enemies:[viable]}:v)
 if(viable&&(change||viable===current)&&!(threat&&threat.range<670)){
   if(change&&!cmd.fire&&!cmd.missile)cmd.targetId=viable.id
   if((cmd.targetId??v.targetId)===viable.id){
     cmd.radio={intent:'cover',tag:'能接应',data:[viable.id,t]}
     return cmd
   }
 }
 const s=b.radio
 if(!threat||cmd.missile||cmd.fire||s?.tag!=='能接应'||s.data?.[0]!==threat.id||
    !(t-s.data[1]<1.1)||dist(a,b)<610||dist(b,threat)>2530||aimed(b,threat)<.56||
    (v.terrainFan?.center?.eta??20)<3.3||v.clearance<260)return cmd
 if(t>nextRelay){nextRelay=t+8;untilRelay=t+2.6}
 if(t>=untilRelay)return cmd
 const yaw=Math.atan2(b.x-a.x+b.vx,-b.z+a.z-b.vz)+a.yaw
 const clamp=(x,k)=>Math.max(-k,Math.min(k,x))
 return {...cmd,pointer:{right:clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw)),.50),
   up:clamp((b.y-a.y+(a.y>b.y?210:-210))/820,.28)-a.pitch},
   thrust:1,boost:a.boost>4,radio:{intent:'bait',tag:'带过来',data:[threat.id,t]},request:'help'}
}

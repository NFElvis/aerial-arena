// 掠阵。只使用公开观察。机位独立运行，友机缺席时仍能自行接战。
const weave=true
const separatePass=true
const help=true
const clamp=(x,k=1)=>Math.max(-k,Math.min(k,x))
const norm=x=>Math.atan2(Math.sin(x),Math.cos(x))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const points=(a,b)=>((b.x-a.x)*a.vx+(b.y-a.y)*a.vy+(b.z-a.z)*a.vz)/Math.max(1,distance(a,b)*a.speed)
const angle=(a,x,y,z)=>({right:norm(a.yaw+Math.atan2(x,-z)),up:Math.atan2(y,Math.hypot(x,z))-a.pitch})
const mag=q=>Math.hypot(q.right,q.up)
let course,orbit,until=0,ready=0,exitYaw,report=-5,wasNear=-10,breakTo=0,rest=0,bank=0
const previous={}
function pilot(v){
 const a=v.self,t=v.time,eta=v.incomingTime??90,flat=v.terrainFan?.center
 const c={thrust:1,boost:a.speed<255&&a.boost>5,flare:eta<.74&&a.flares>0,pod:true}
 const mates=v.allies,m=mates.find(b=>b.id===v.leaderId)||mates[0]
 const altitude=a.y+Math.min(0,a.vy)*2.1-Math.max(v.terrainAhead,flat?.near??0,a.y-v.clearance)
 course??=a.yaw
 if(v.obstacleAhead||altitude<184||(flat?.eta??9)<2.7||a.stalled){
   until=0
   return {up:a.stalled&&altitude>225?0:1,right:0,thrust:1,boost:true,flare:c.flare}
 }
 if(v.edge<1210&&a.x*a.vx+a.z*a.vz>0){
   until=0
   return {...c,pointer:angle(a,-a.x,Math.max(a.y,1200)-a.y,-a.z)}
 }
 const engage=(q,h=0)=>{
   let x=q.x-a.x,y=q.y-a.y,z=q.z-a.z
   const vx=q.vx-a.vx,vy=q.vy-a.vy,vz=q.vz-a.vz,k=v.muzzleSpeed
   let dt=0
   if(k)for(let i=0;i<3;i++)dt=Math.min(1.1,Math.hypot(x+vx*dt,y+vy*dt,z+vz*dt)/k)
   const q0=previous[q.id],f=q0&&t>q0.t&&t-q0.t<.21?.5*dt*dt/(t-q0.t):0
   const acc=u=>f?clamp((q[u]-q0[u])*f,42):0
   return angle(a,x+vx*(dt+h)+acc('vx'),y+vy*(dt+h)+acc('vy')+4.9*dt*dt,z+vz*(dt+h)+acc('vz'))
 }
 let best=-1e4,b,escort=false,chase
 for(const q of v.enemies){
   if(!q.visible)continue
   const hunt=help&&m&&mag(q)<1.25&&distance(m,q)<1690&&points(q,m)>.76&&points(m,q)<-.16
   const score=-(q.range/1300)-mag(q)*1.42+(v.targetId===q.id?.63:0)+(hunt?1.45:0)+(mag(q)<.17&&q.range<1150?1.95:0)+(q.life<35?.45:0)
   if(score>best){b=q;best=score;escort=hunt}
   if(q.range<1700&&points(q,a)>.78&&points(a,q)<-.25)chase=q
 }
 const side=v.id%2?1:-1
 let cursor={right:norm(a.yaw-course),up:clamp((980-a.y)/2200,.16)-a.pitch}
 if(!b){
   orbit=undefined;until=0
   const q=v.enemies.find(e=>e.shared)?.shared
   if(q)cursor=angle(a,q.x-a.x,Math.max(q.y-a.y,180),q.z-a.z)
   else if(t>11)cursor=angle(a,-a.x,Math.max(300,1460-a.y),-a.z)
 }else{
   const d=b.range,look=mag(b),axis=engage(b)
   cursor=engage(b,.19*Math.max(0,Math.min(1,(1390-d)/590)))
   previous[b.id]={vx:b.vx,vy:b.vy,vz:b.vz,t}
   if(v.mode==='battle')c.targetId=b.id
   const safe=mates.every(o=>{
     const path=angle(a,o.x-a.x,o.y-a.y,o.z-a.z)
     return distance(a,o)>d+70||mag(path)>.04+38/Math.max(30,distance(a,o))
   })
   const r=v.loadout.remaining
   if(d>2550&&r.horizon)c.select='horizon'
   else if(d<1560&&r.swift)c.select='swift'
   else if(r.comet)c.select='comet'
   else if(r.twin)c.select='twin'
   else if(r.standard)c.select='standard'
   c.missile=b.id===v.targetId&&safe&&v.locked&&!a.recycle&&d>110&&look<.32
   c.fire=b.id===v.targetId&&safe&&d<1250&&mag(axis)<(a.gun==='heavy'?.014:.047)+10/Math.max(80,d)
   c.reload=!c.fire&&a.ammo<v.loadout.clip*.28&&look>1.3
   const paired=m&&m.visible&&m.targetId===b.id&&distance(b,m)<1520&&d<1430
   if(!paired)orbit=undefined
   else orbit??=t
   if(d<880)wasNear=t
   const room=v.clearance>355&&altitude>275&&v.edge>1850&&a.boost>6&&a.speed>130&&eta>3
   const split=paired&&v.enemies.length===1&&v.id!==v.leaderId&&v.id===Math.max(v.id,...mates.map(o=>o.id))&&t-orbit>4.6
   const overshoot=a.speed>245&&look>1.96&&t-wasNear<1.6&&t>14&&points(b,a)<-.14&&d>460&&v.enemies.length>1
   if(separatePass&&room&&t>ready&&look>.48&&d>225&&!c.fire&&!c.missile&&!escort&&(split||overshoot)){
     exitYaw=a.yaw;until=t+(split?3.35:2.85);ready=t+13
   }
   if(v.edge<1130||altitude<225||v.clearance<255||eta<2||c.fire||c.missile||d<205)until=0
   if(t<until){
     const away=until-t>1.1
     cursor=away?{right:norm(a.yaw-exitYaw),up:.51-a.pitch}:{right:clamp(b.right),up:b.up+.08}
     c.boost=true;c.radio={intent:'flank',tag:'换向切入',data:[b.id]}
   }else if(escort&&m&&look<1.05&&d<2500&&eta>2){
     c.radio={intent:'cover',tag:'已接应',data:[b.id,t]}
   }else if(help&&chase&&m&&room&&!c.fire&&!c.missile&&m.radio?.tag==='已接应'&&
        m.radio.data?.[0]===chase.id&&t-m.radio.data[1]<1.1&&distance(a,m)>640&&points(m,chase)>.45){
     const q=angle(a,m.x+m.vx-a.x,m.y-a.y+side*170,m.z+m.vz-a.z)
     cursor={right:clamp(q.right,.48),up:clamp(q.up,.25)}
     c.radio={intent:'bait',tag:'带过来',data:[chase.id]};c.request='help';c.boost=true
   }else if(m&&t-report>2.4){
     c.radio={intent:'engage',data:[b.id]};report=t
   }
   if(weave&&t>rest&&points(b,a)>.968&&look<.25&&d<1080&&d>580&&v.clearance>280&&v.edge>1700){
     breakTo=t+.95;rest=t+8
     bank=m?Math.sign((a.x-m.x)*Math.cos(a.yaw)-(a.z-m.z)*Math.sin(a.yaw))||side:side
   }
   if(t<breakTo&&d>355&&look<1.05&&!c.missile){
     cursor={right:bank*.66,up:.16-a.pitch};c.boost=true;c.fire=false
   }
   if(eta<.88&&!c.fire){cursor={right:(Math.abs(a.bank)>.25?-Math.sign(a.bank):side)*.97,up:.06-a.pitch};c.boost=true}
   if(t>=until&&t>=breakTo&&!c.boost&&d<1400&&look>.8)c.thrust=clamp(.7+(185-a.speed)*.04)
 }
 if(mates.some(o=>{
   const x=o.x-a.x,y=o.y-a.y,z=o.z-a.z,u=o.vx-a.vx,w=o.vy-a.vy,h=o.vz-a.vz
   const dt=Math.max(0,Math.min(1.6,-(x*u+y*w+z*h)/Math.max(1,u*u+w*w+h*h)))
   return Math.hypot(x+dt*u,y+dt*w,z+dt*h)<85
 })){
   cursor={right:side*.55,up:(side>0||altitude<420?.38:-.18)-a.pitch}
   c.fire=c.missile=false
 }
 const lane=v.terrainFan?.[cursor.right<-.15?'left':cursor.right>.15?'right':'center']
 if(lane&&((lane.eta??10)<3||lane.near+195>a.y))return {right:0,up:1,thrust:1,boost:true,flare:c.flare}
 if(lane&&lane.crest+185>a.y)cursor.up=Math.max(cursor.up,.28-a.pitch)
 c.pointer=cursor
 return c
}

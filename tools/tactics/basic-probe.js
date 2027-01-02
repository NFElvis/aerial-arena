// 单机基础攻防。两席独立追击当前目视目标，不交换攻击意图。
function pilot(v){
  const a=v.self,eta=v.incomingTime??100
  const c={thrust:.85,flare:eta<.85}
  if(v.obstacleAhead||v.clearance<200||a.y-v.terrainAhead+Math.min(0,a.vy*2)<170||
     (v.terrainFan?.center?.eta??20)<2.7||a.stalled)return {...c,thrust:1,up:1,right:0}
  if(v.edge<1500&&a.x*a.vx+a.z*a.vz>0){
    const h=a.yaw+Math.atan2(-a.x,a.z)
    return {...c,pointer:{right:Math.atan2(Math.sin(h),Math.cos(h)),up:.1-a.pitch}}
  }
  if(!v.visible)return {...c,pointer:{right:0,up:Math.max(-.12,Math.min(.15,(1050-a.y)/2000))-a.pitch}}
  const b=v.other,d=v.target.range,t=Math.min(.86,d/v.muzzleSpeed)
  const x=b.x-a.x+(b.vx-a.vx)*t,y=b.y-a.y+(b.vy-a.vy)*t,z=b.z-a.z+(b.vz-a.vz)*t
  const h=a.yaw+Math.atan2(x,-z)
  const right=Math.atan2(Math.sin(h),Math.cos(h)),up=Math.atan2(y,Math.hypot(x,z))-a.pitch
  if(eta<.96)return {...c,pointer:{right:a.bank<0?.8:-.8,up:.12-a.pitch}}
  const clear=!v.allies.some(m=>{
    const dx=m.x-a.x,dy=m.y-a.y,dz=m.z-a.z
    const along=-dx*Math.sin(a.yaw)-dz*Math.cos(a.yaw)
    return along>0&&along<d&&Math.hypot(dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw),dy-along*Math.tan(a.pitch))<55
  })
  return {...c,pointer:{right,up},boost:d>1800&&a.speed<200,missile:clear&&v.locked&&d>180,
     fire:clear&&d<990&&Math.hypot(right,up)<.062,flaps:d<850&&a.speed<184}
}

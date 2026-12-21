/* @aerial-pilot
callsign: 满油门追踪
author: Astra
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.35.4
rules: arena-1v1-r6
*/
// 仅作满油门持续追踪的对照，模拟一种输入方式，远非真人样本。
const cap = x=> Math.max(-1,Math.min(1,x))
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
function pilot(v){
  const {self:a,other:b,target:r}=v
  const flare=v.incomingTime!==null && v.incomingTime<=.55
  const down=Math.max(0,-a.vy)
  const room=Math.min(v.clearance,a.y-v.terrainAhead)
  if(room<220+down*(1.53+down/89)||v.obstacleAhead)return {up:1,thrust:1,flare}
  if(!v.visible)return {right:v.lastSeen?cap(r.right):v.edge<2000?cap(wrap(a.yaw-Math.atan2(a.x,a.z))):0,up:cap((1350-a.y)/1100-2*a.pitch),thrust:1,flare}
  const d=r.range,dt=Math.min(1.05,d/1560)+.18
  const x=b.x-a.x+b.vx*dt,z=b.z-a.z+b.vz*dt
  const u=wrap(a.yaw-Math.atan2(-x,-z))
  let h=Math.atan2(b.y-a.y+b.vy*dt,Math.hypot(x,z))-a.pitch
  const n=v.loadout.remaining
  const select=n.horizon&&d>3070?'horizon':n.swift&&d<1490?'swift':n.standard?'standard':n.swift?'swift':undefined
  if(d<235&&Math.abs(r.right)<.5&&Math.abs(r.up)<.35)h=(a.y>b.y||room<415?.43:-.44)
  if(a.y>3380)h=-.5
  return {pointer:{right:cap(u),up:cap(h)},select,flare,thrust:1,missile:true,
    fire:d<1140&&Math.abs(u)<.18&&Math.abs(h)<.14,reload:d>1550&&a.ammo<25}
}

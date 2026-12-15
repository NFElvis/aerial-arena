// Run this same probe against a working copy or an extracted, trusted release.
// Usage: node tools/input-review.mjs [path-to-release-root]
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const root=process.argv[2]??'.'
const load=file=>import(pathToFileURL(resolve(root,file)).href)
const [{create,step,HZ,toDeg},{trimStart},{FlightControls},{corner}]=await Promise.all([
  load('src/core.ts'),load('src/aero.ts'),load('src/controls.ts'),load('tools/tracking.mjs')
])
const round=n=>+n.toFixed(3)
function rig(speed,lever=speed>=250?1:0){
  const s=create(true,0,{physics:'realistic',map:'coast',blue:{jet:'falcon'}})
  const a=s.p[0],keys=new FlightControls()
  a.speed=speed
  trimStart(a)
  keys.lever=a.lever=a.throttle=lever
  return {a,keys,tick:()=>step(s,[keys.steer(a,false,[0,0]),{}])}
}
const speeds=[135,185,250,320]
const pedals=[]
for(const speed of speeds){
  const {a,keys,tick}=rig(speed)
  keys.down('yawRight',false)
  for(let t=1;t<=HZ;t++){
    tick()
    if([12,30,60].includes(t))pedals.push({kmh:speed*3.6,seconds:t/HZ,
      noseDeg:round(-a.yaw*toDeg),pathDeg:round(Math.atan2(a.vx,-a.vz)*toDeg),lateralM:round(a.x)})
  }
}
const power=[]
for(const preset of [45,100]){
  const {a,keys,tick}=rig(185,preset/50-1)
  keys.down('boost',false)
  let wait=null,first,one
  for(let i=0;i<3*HZ;i++){
    tick()
    if(!i)first=round(50+50*a.throttle)
    if(a.boosting&&wait===null)wait=round(i/HZ)
    if(i===HZ-1)one=round(a.speed*3.6)
  }
  const three=round(a.speed*3.6)
  keys.keys.delete('boost')
  tick()
  power.push({preset,first,wait,kmh1:one,kmh3:three,restored:round(50+50*a.lever)})
}
const corners=[]
for(const [dx,dy] of [[245,156],[250,320],[250,450]]){
  let n=0,miss=0,jump=0,peak=0,late=0,late42=0,retreat=0
  for(const speed of speeds)for(const sign of [-1,1]){
    let prev
    for(let lag=10;lag<=105;lag++){
      const r=corner(sign*dx,dy,speed,lag)
      n++
      if(r.settle4px===null)miss++
      if(prev)jump=Math.max(jump,round(Math.abs(r.peak-prev.peak)))
      peak=Math.max(peak,r.peak)
      late=Math.max(late,r.late)
      if(lag>=42)late42=Math.max(late42,r.late)
      retreat=Math.max(retreat,r.retreatPx)
      prev=r
    }
  }
  corners.push({dx,dy,n,miss,jump,peak,late,late42,retreat})
}
console.log(JSON.stringify({pedals,power,corners,example:corner(250,320,185,72)},null,2))

// Static queries only. Ignore transient clouds and game state.
export {Moments15c} from '../../../src/raid/moments15c.ts'
import {ground,obstacle} from '../../../src/terrain.ts'
import {roof} from '../../../src/regions.ts'
import {openView} from '../../../src/core.ts'
import {playDraw} from '../../../src/approaches.ts'
export const laneOf=seed=>1+(playDraw(seed)[0]>>>25&3)
import {arenaIds} from '../../../src/catalog.ts'
function validate(map,...p){
 if(!arenaIds.includes(map)||p.some(x=>!Number.isFinite(x)||Math.abs(x)>20000))throw Error('无效地图或坐标')
}
export function height(map,x,z){
 validate(map,x,z)
 const land=ground(x,z,map),top=map==='city'?roof(x,z,0):0
 return {land,roof:top,floor:Math.max(land,top)}
}
function point(map,p){
 if(!Array.isArray(p)||p.length!==3)throw Error('请用 [x,y,z] 米')
 validate(map,...p)
 const [x,y,z]=p
 return {map,x,y,z,clouded:false}
}
export function sight(map,from,to){
 const a=point(map,from),b=point(map,to)
 return [a,b].every(q=>q.y>ground(q.x,q.z,map)&&!obstacle(q.x,q.y,q.z,map))&&openView(a,b)
}
export function section(map,path,interval=25){
 if(!Array.isArray(path)||path.length<2||path.length>400||!(interval>=1&&interval<=500))throw Error('航线需要 2 至 400 点，采样间隔 1 至 500 米')
 let length=0,minClearance=Infinity,firstBlock=null
 const points=[]
 for(let i=1;i<path.length;i++){
   const a=point(map,path[i-1]),b=point(map,path[i]),dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
   const d=Math.hypot(dx,dy,dz),steps=Math.max(1,Math.ceil(d/interval))
   if(points.length+steps>200000)throw Error('航线过长，请分段查询')
   for(let j=i===1?0:1;j<=steps;j++){
     const k=j/steps,x=a.x+k*dx,y=a.y+k*dy,z=a.z+k*dz
     const {floor}=height(map,x,z),clearance=y-floor,at=length+d*k
     if(firstBlock===null&&(clearance<=0||obstacle(x,y,z,map)))firstBlock=at
     minClearance=Math.min(minClearance,clearance)
     points.push({at,x,y,z,floor,clearance})
   }
   length+=d
 }
 return {length,minClearance,firstBlock,points}
}

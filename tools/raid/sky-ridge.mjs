// Separate user travel, a held sky direction, projection and respawn.
// The aircraft is moved only during initial placement. After that the
// unmodified E8 free-flight solver owns terrain and respawn completely.
import {PerspectiveCamera} from 'three'
import {writeFileSync} from 'node:fs'
import {arenaIds} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {obstacle,landscapes,ground} from '../../src/terrain.ts'
import {ahead,clamp,position} from '../../src/core.ts'
import {chase,glanceFrom} from '../../src/chase.ts'
import {followSky,skyMark} from '../../src/skyView.ts'
import {steeringCue} from '../../src/steering.ts'
import {scene,deg,round} from './sky-lab.mjs'

function course(map,index,clearance){
 const points=landscapes[map].filter(([x,z])=>Math.hypot(x,z)<5400)
 points.sort((a,b)=>ground(b[0],b[1],map)-ground(a[0],a[1],map))
 const [cx,cz,sx,sz]=points[index%points.length]
 const az=(index*1.38+.19),offset=Math.min(2530,Math.max(900,Math.hypot(sx,sz)*.47))
 const x=cx+Math.cos(az)*offset,z=cz+Math.sin(az)*offset
 let y=ground(x,z,map)+clearance
 while(obstacle(x,y,z,map))y+=10
 return {map,x,y,z,heading:Math.atan2(x-cx,z-cz)*deg}
}
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export function ridge(input,trace){
 const {length=360,view='chase',dx=5,period=0,delay=0,zoom=0,dy=0,original=false}=input
 const {a,cursor,pilot,move,tick,direction,width:w,height:h}=scene({free:true,...input})
 const cam=new PerspectiveCamera(56,w/h,.35,48000)
 const first=view!=='chase',seat=view==='cockpit',mode=seat?6:first?3:0
 function project(t){
   chase(cam,a,t/60,Math.max(1,1.34/cam.aspect),false,first,seat)
   if(!original)followSky(cam,a,cursor,first)
   glanceFrom(cam,a,[0,0],first)
   cam.updateProjectionMatrix();cam.updateMatrixWorld()
   const v=position(a).addScaledVector(ahead(a),2000).project(cam)
   const nose={x:(v.x+1)*w/2,y:(1-v.y)*h/2,back:v.z>1||v.z< -1}
   if(!cursor.active)return {...nose,active:false}
   const p=original?steeringCue(a,w,h,mode,false,nose,cursor):skyMark(cam,a,cursor,w,h)
   if(!p)throw Error('指向丢失 '+JSON.stringify({input,t,x:a.x,y:a.y,z:a.z,pitch:a.pitch}))
   return {...p,x:clamp(p.x,14,w-14),y:clamp(p.y,14,h-14),active:true}
 }
 const row={...input,n:0,peak:0,peakInput:0,peakAll:0,peakReset:0,peakHeld:0,peakTravel:0,
   jumps:0,large:0,resets:0,assists:0,auto:0,steep:0,worst:0,lowest:1e5}
 let prev=project(0),scroll=0
 for(let i=0;i<length;i++){
   const ox=period?Math.round(dx*Math.sin((i+1)*Math.PI/period)):i>=delay?scroll+dx:0
   const mx=ox-scroll,my=i<10?dy/10:0;scroll=ox
   if(zoom&&i%90===0)pilot.input('Mouse2',i%180===0)
   const old=direction()
   move(mx,my,view)
   const request=project(i),before=direction(),returning=a.returnDive||!!a.returnTurn
   const cmd=tick()
   if(!a.life)break
   const next=project(i+1),after=direction()
   const reset=!!a.respawned,active=request.active&&next.active
   const inputTravel=before.angleTo(old)*deg
   const delta=gap(next,request),total=gap(next,prev),scale=1080/h
   if(!Number.isFinite(delta+total+inputTravel))throw Error('nonfinite')
   if(!returning&&!reset&&active)row.peakHeld=Math.max(row.peakHeld,before.angleTo(after)*deg)
   row.n++
   if(a.lowAssist)row.assists++
   if(returning)row.auto++
   if(reset){row.resets++;row.peakReset=Math.max(row.peakReset,delta*scale)}
   if(Math.abs(a.pitch)>1)row.steep++
   row.lowest=Math.min(row.lowest,a.y-ground(a.x,a.z,a.map))
   row.peakTravel=Math.max(row.peakTravel,inputTravel)
   row.peakInput=Math.max(row.peakInput,gap(prev,request)*scale)
   if(delta*scale>60)row.jumps++
   if(total*scale>60)row.large++
   if(delta*scale>row.peak)row.peak=delta*scale
   if(total*scale>row.peakAll){row.worst=i;row.peakAll=total*scale}
   if(trace)trace({i,a,cmd,next,request,prev,mx,my,inputTravel,reset,returning})
   prev=next
 }
 for(const k of ['peak','peakInput','peakAll','peakReset','peakHeld','peakTravel','lowest'])row[k]=round(row[k])
 return row
}
export function ridgeSet(deep=false){
 const list=[]
 for(const map of arenaIds)for(const jet of jetIds)for(let k=0;k<(deep?8:4);k++){
   const route=course(map,k,[80,210,45,360][k%4])
   const v=k%2?265:185
   for(const dx of [2,-6,13])list.push({...route,jet,v,dx,protect:false})
   if(deep)for(const view of ['chase','hud','cockpit']){
     list.push({...route,v,jet,view,protect:true,dx:k%2?-9:13})
     list.push({...route,v,jet,view,protect:false,period:[24,80,46,32][k%4],dx:k%2?-350:120,
        dy:k%2?80:-90,zoom:k%3===0,width:k%2?1366:1920,height:k%2?768:1080})
   }
 }
 for(const jet of jetIds)for(const dx of [8,13,21]){
   list.push({x:180,z:-7720,y:1200,jet,v:265,dx,protect:false})
   list.push({x:2050,z:-470,y:510,jet,v:265,dx,protect:true})
 }
 return list
}
if(import.meta.main){
 const tests=ridgeSet(process.argv.includes('--deep')),out=[],subset=(x,mode)=>
   x.filter(r=>mode==='edge'?r.auto:mode==='on'?r.protect:!r.protect&&!r.auto)
 for(const p of tests)out.push(ridge(p))
 for(const mode of ['on','off','edge']){
   const a=subset(out,mode)
   const sum=k=>a.reduce((n,r)=>n+r[k],0),max=k=>Math.max(...a.map(t=>t[k]))
   console.log(mode,a.length,'frames',sum('n'),'resets',sum('resets'),'assist',sum('assists'),'auto',sum('auto'),
    'jumps',sum('jumps'),'large',sum('large'),'peak',max('peak'),'input',max('peakInput'),'total',max('peakAll'),'reset',max('peakReset'),'fixed',max('peakHeld'))
 }
 if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(out))
}

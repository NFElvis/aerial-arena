// Search only public map height. The two starting areas are near a landmark,
// but the intended tracks meet beside it. Neither side has a prescribed turn.
import {ground} from '../../src/terrain.ts'
import {roof} from '../../src/regions.ts'
import {writeFileSync} from 'node:fs'
const rocks={coast:[[2500,-2300],[-2600,-300]],canyon:[[-1100,600],[1000,-800],[-600,-1000]],fjord:[[-1600,2000],[1600,-2500],[-2200,-100],[2100,-200]],city:[[1700,2500],[2500,1400],[2350,2040]],caldera:[[2100,-1000],[-2500,1600]],pillars:[[0,0],[-2100,-200],[1700,-200]]}
const result={}
for(const [map,points] of Object.entries(rocks)){
 const all=[]
 const h=(x,z)=>Math.max(ground(x,z,map),map==='city'?roof(x,z,20):0)
 for(const [cx,cz] of points)for(let k=0;k<32;k++)for(const side of [-1,1]){
  const a=k*Math.PI/32,s=Math.sin(a),c=Math.cos(a)
  const x=cx+side*c*100,z=cz-side*s*100
  const ends=[-1,1].map(j=>[x+j*s*3480,z+j*c*3480])
  if(ends.some(([x,z])=>Math.hypot(x,z)>6000))continue
  let top=0
  for(let l=-1100;l<=1100;l+=40)top=Math.max(top,h(x+l*s,z+l*c))
  if(top<350)continue
  for(const offset of [660,1120,1580]){
   const pair=ends.map(([px,pz])=>{
     const yaw=Math.atan2(px-x-side*offset*c,pz-z+side*offset*s)
     const u=Math.sin(yaw),v=Math.cos(yaw)
     let high=0,shoulder=0,far=0
     for(let t=-1050;t<=2700;t+=75)for(const w of [-560,-280,0,280,560]){
       const y=h(px-t*u+w*v,pz-t*v-w*u)
       if(t<=1450){
        if(!w&&t>=-120)high=Math.max(high,y)
        else shoulder=Math.max(shoulder,y)
       }else far=Math.max(far,y)
     }
     return {x:px,z:pz,yaw,high,shoulder,far}
   })
   const y=Math.round(Math.max(215,Math.min(top*.4,530),...pair.map(p=>Math.max(p.high+185,p.shoulder+90))))
   const clear=top-y
   const over=Math.max(...pair.map(p=>p.far-y))
   if(clear<45)continue
   const score= Math.min(clear,580)-Math.max(0,over)*1.3-y*.2+Math.min(0,clear-200)*.7-Math.abs(offset-1120)*.1
   all.push({pair:pair.map(({x,z,yaw})=>[Math.round(x),Math.round(z),+yaw.toFixed(4)]),y,k,side,offset,score:Math.round(score),clear:Math.round(clear),over:Math.round(over)})
  }
 }
 const picked=[]
 for(const p of all.sort((a,b)=>b.score-a.score)){
   if(picked.every(q=>q.pair.every(([x,z])=>Math.hypot(p.pair[0][0]-x,p.pair[0][1]-z)>1000)))picked.push(p)
   if(picked.length===4)break
 }
 if(!picked.length)throw Error(map)
 console.log(map,picked.map(x=>[x.k,x.y,x.clear,x.over,x.offset].join('/')).join(' '))
 result[map]=picked
}
writeFileSync('.cache/study/lanes.json',JSON.stringify(result,null,2))

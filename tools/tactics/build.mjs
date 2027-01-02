import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
import {raidPhysics} from '../raid/physics-plugin.mjs'
const lanes=readFileSync('.cache/study/lanes.json','utf8')
const point='const [lead,boss]=start(0).p,p=[boss,lead]'
const injection=`
 const mode=(config as any).study
 const lane=typeof mode==='string'&&['bend','cedar','open','ramp'].includes(mode)
 const routes=${lanes}
 const route=routes[map][(playDrawStudy(config.seed)[0]>>>25)%routes[map].length]
 function moveStudy(a:typeof lead,blue:boolean){
   if(!lane)return a
   const draws=playDrawStudy(config.seed),salt=draws[blue?0:1]
   const end=Number(blue)!==(draws[0]>>>24&1)?1:0
   const [x,z,yaw]=route.pair[end]
   const dx=((salt&255)/255-.5)*180,dz=(((salt>>>8)&255)/255-.5)*120
   const direction=mode==='open'?Math.atan2(x-route.pair[1-end][0],z-route.pair[1-end][1]):yaw
   Object.assign(a,{x:x+dx,y:route.y+(mode==='open'?route.clear+270:0),z:z+dz,yaw:direction+(((salt>>>16)&255)/255-.5)*.05})
   practiceStep.trim!(a)
   return a
 }
 moveStudy(lead,true);moveStudy(boss,false)
`
const signal=`if(['angle','cedar','ramp'].includes((s.config as any).study)&&a.lock>oldLock&&oldLock<missiles[a.missile].lock-1){
    const dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z,d=Math.hypot(dx,dy,dz)
    const toward=(b.vx*dx+b.vy*dy+b.vz*dz)/Math.max(1,d*b.speed)
    const edge=Math.max(0,Math.min(1,(toward-.45)/.5))
    const range=Math.max(0,Math.min(1,(d-750)/1150))
    const pace=1-.76*edge*edge*(3-2*edge)*range
    a.lock=oldLock+(a.lock-oldLock)*pace
  }
  if(a.tactical15&&a.lock>oldLock&&a.lock<missiles[a.missile].lock)`
const porch=`
 // Reserve aircraft selects a covered lane using own position and public heights.
 // Candidate is measured against a fan of generic approach lines, never a real opponent.
 function shoulder(a:typeof lead,w:typeof lead){
   const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
   let chosen,cost=Infinity
   for(const across of [-730,730,-1350,1350,-1950,1950])for(const back of [350,810]){
     const yaw=a.yaw+Math.atan(across/4900)*.62
     const t={...w,x:a.x+across*c+back*s,z:a.z-across*s+back*c,yaw,y:Math.max(210,a.y-465)}
     if(Math.hypot(t.x,t.z)>6970)continue
     practiceStep.trim!(t);clearLane(t);practiceStep.trim!(t)
     let score=t.y*.0008+Math.abs(across)*.00013+back*.0001
     for(const distance of [6100,4150]){
       for(const shift of [0,-510,510]){
         const goal={...a,x:a.x-distance*s+c*shift,z:a.z-distance*c-s*shift}
         if(!sightStudy(t,goal))score-=distance===4150?.68:.4
       }
     }
     let ahead=0
     for(let dt=4;dt<=8;dt+=.25){
       const x=t.x+t.vx*dt,z=t.z+t.vz*dt
       ahead=Math.max(ahead,ground(x,z,map),map==='city'?roof(x,z,15):0)
     }
     score+=Math.max(0,ahead+130-t.y)*.0017
     if(score<cost){cost=score;chosen=t}
   }
   if(chosen)Object.assign(w,chosen)
 }
 if((config as any).studyBlue)shoulder(p[1],p[2])
 if((config as any).studyRed)shoulder(p[0],p[3])
`
const patch={name:'isolated-tactical-layout',setup(b){
 b.onLoad({filter:/[\\/]raid[\\/]physicsCombat\.ts$/},args=>{
  const c=readFileSync(args.path,'utf8')
  const anchor='if(a.tactical15&&a.lock>oldLock&&a.lock<missiles[a.missile].lock)'
  if(!c.includes(anchor))throw Error('锁定接入点变动')
  return {contents:c.replace(anchor,signal),loader:'ts'}
 })
 b.onLoad({filter:/[\\/]raid[\\/]sim\.ts$/},args=>{
  let s=readFileSync(args.path,'utf8')
  if(!s.includes(point))throw Error('布局接入点变动')
  s="import {playDraw as playDrawStudy} from '../approaches.ts'\n"+s.replace(point,point+injection)
    .replace('map((_,i)=>start(i+1).p[0])','map((_,i)=>moveStudy(start(i+1).p[0],true))')
    .replace('map(r=>start(0,r).p[1])','map(r=>moveStudy(start(0,r).p[1],false))')
  s="import {openView as sightStudy} from '../core.ts'\n"+s.replace('const s:World={config:settings',porch+'\n  const s:World={config:settings')
  return {contents:s,loader:'ts'}
 })
}}
const r=await build({stdin:{loader:'ts',resolveDir:process.cwd(),contents:"export {createRaid,senseRaid,stepRaid} from './src/raid/sim.ts';export {Recorder,Projection} from './src/raid/tape.ts';export {rookiePilot} from './src/raid/rookiePilot.ts'"},plugins:[patch,raidPhysics],bundle:true,write:false,format:'esm',target:'es2022',minify:true})
if(!r.outputFiles[0].text.includes('cedar')||!r.outputFiles[0].text.includes('"angle"'))throw Error('未激活实验布局')
writeFileSync('.cache/study/sim.mjs',r.outputFiles[0].contents)

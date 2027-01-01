// Use the shipped E8 airframe graph (including the raid plugin) and the
// actual human command path, with no adversary or weapons contaminating
// flight measurements. Set up the aircraft once, then only send controls.
import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
import {raidPhysics} from './physics-plugin.mjs'
import {loadEngine} from './train.mjs'
import {spherePoint,skyFrom} from '../../src/skyDirection.ts'
import {Human} from '../../src/raid/human.ts'
import {ahead,angle,orientation} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {ground} from '../../src/terrain.ts'

export const rad=Math.PI/180,deg=1/rad,round=n=>+n.toFixed(3)
export const median=xs=>quantile(xs,.5)
export function quantile(xs,p){
 const a=[...xs].sort((a,b)=>a-b)
 if(!a.length)return null
 const index=(a.length-1)*p,lo=Math.floor(index)
 return +(a[lo]+(a[Math.ceil(index)]-a[lo])*(index-lo)).toFixed(6)
}

const module=await build({stdin:{contents:`export {create,fly} from 'arena:e8'
export {trimStart} from 'arena:e8-aero'
export {createRaid,stepRaid} from './src/raid/sim.ts'`,loader:'ts',resolveDir:process.cwd()},
  bundle:true,write:false,plugins:[raidPhysics],format:'esm',target:'es2022',minify:true})
export const engine=await loadEngine(module.outputFiles[0].contents)
export function scene({jet='raven',pack='PPDDSSFF',map='coast',original=false,v=185,y=1500,seed=3214106,
                  x=0,z=0,bank=0,heading=0,pitch=0,boost=false,protect=false,full=false,free=false,
                  width=1920,height=1080,throttle=0,view='chase'}={}){
 const kit={jet,gun:'classic',pack,missile:'swift'}
 const s=full?engine.createRaid({seed,boss:'ace',limit:14400,rules:'R12',team:[kit]}):
              engine.create(true,seed,{physics:'realistic',blue:kit,red:kit,map})
 const a=s.p[full?1:0]
 if(!full){
   Object.assign(a,{speed:v,x,y,z,bank:bank*rad,yaw:heading*rad})
   engine.trimStart(a)
   a.pitch+=pitch*rad
   a.vy=v*Math.sin(pitch*rad);a.vx*=Math.cos(pitch*rad);a.vz*=Math.cos(pitch*rad)
 }
 const pilot=new Human(!original)
 pilot.enter(a);pilot.pilot.lever=throttle
 if(pilot.sky)pilot.sky.protect=protect
 if(boost)pilot.input('ShiftLeft',true)
 const cursor=pilot.pilot.cursor
 const direction=()=>cursor.active?skyFrom(cursor.yaw,cursor.pitch):ahead(a)
 const move=(dx,dy,view='chase')=>{
   globalThis.innerWidth=width;globalThis.innerHeight=height
   pilot.move(a,dx,dy,view)
 }
 const tick=()=>{
   const cmd=pilot.command(a)
   if(original)cmd.lowAssist=protect
   if(full)engine.stepRaid(s,[{},cmd])
   else{
     const prev=free?{...a}:undefined
     engine.fly(a,cmd,free)
     if(free&&a.respawned)cursor.rebase(prev,a,width,height,view==='cockpit'?6:view==='hud'?3:0,false)
     s.tick++
   }
   return cmd
 }
 return {s,a,pilot,move,tick,cursor,direction,width,height}
}

// 'pixels' means identical physical travel into both builds. 'angle' sets
// the very same direction on the sky independently of screen sensitivity.
export function flight(input,trace){
 const {a,pilot,move,tick,cursor,direction}=scene(input)
 const {clock=5,pixels=280,duration=10,angle:arc,time=5,settle=1.67}=input
 const th=clock*Math.PI/6,dx=Math.sin(th),dy=-Math.cos(th)
 const base=orientation(a,a.horizon)
 let first=null,held=null,stable=0,miss=180,maxBank=0,roll=0,stall=0,assist=0,peakAfter=0,worst=0,reason='',goal=0,closest=180,at1=0
 const start=ahead(a)
 for(let i=1;i<=time*60;i++){
   if(i<=duration){
     if(arc===undefined)move(dx*pixels/duration,dy*pixels/duration)
     else{
       const d=spherePoint(base,dx*arc*rad*i/duration,-dy*arc*rad*i/duration)
       cursor.active=true;cursor.yaw=Math.atan2(-d.x,-d.z);cursor.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z))
     }
   }
   const d=direction()
   if(i===duration)goal=start.angleTo(d)*deg
   const cmd=tick()
   if(a.stalled)stall++
   if(a.lowAssist)assist++
   if(a.returnTurn||a.returnDive||!a.life){reason=!a.life?'ground':a.returnDive?'ceiling':'edge';break}
   const error=ahead(a).angleTo(d)*deg
   if(i===60)at1=error
   if(i>=duration){
     if(error<=settle){first??=i;stable++}else stable=0
     if(stable>=12)held??=i-11
     if(held)peakAfter=Math.max(peakAfter,error)
     if(i>duration)worst=Math.max(worst,error-miss)
     closest=Math.min(closest,error)
   }
   roll+=Math.abs(a.rollVelocity)*deg/60
   maxBank=Math.max(maxBank,Math.abs(a.bank*deg))
   miss=error
   if(trace)trace({i,error,a,cmd,d,pilot})
   if(held&&i>held+60)break
 }
 const seconds=n=>n==null?null:round(n/60)
 return {first:seconds(first),held:seconds(held),at1:round(at1),closest:round(closest),error:round(miss),
   peakAfter:round(peakAfter),worst:round(worst),goal:round(goal),stall,assist,bank:round(maxBank),roll:round(roll),reason}
}

export function pan(input,trace){
 const {a,move,tick,direction}=scene(input)
 const {rate=7,fps=60,length=150}=input
 const scale=1080/1.24
 let last=0,travel=0,net=0,reversals=0,sign=0
 const errors=[],overs=[],rolls=[]
 for(let i=0;i<length*2+90;i++){
   const sampled=Math.floor(i*fps/60)
   const sec=Math.min(length/60,Math.max(0,length/60-Math.abs(length/60-(sampled+1)/fps)))
   const px=Math.round(sec*scale*rate*rad)
   const delta=px-last;last=px;move(delta,0)
   tick()
   const miss=ahead(a).angleTo(direction())*deg,r=a.rollVelocity*deg
   if(i>=72&&i<length){
     errors.push(miss);rolls.push(r)
     travel+=Math.abs(r)/60;net+=r/60
     if(sign*r<0&&Math.abs(r)>3)reversals++
     if(Math.abs(r)>3)sign=Math.sign(r)
   }
   if(i>=2*length+24)overs.push(miss)
   if(a.lowAssist||a.returnTurn||a.returnDive||!a.life)throw Error('追瞄工况中断')
   if(trace)trace({i,a,miss,r,delta})
 }
 return {mean:round(errors.reduce((a,b)=>a+b)/errors.length),peak:round(Math.max(...errors)),
   backtrack:round(travel-Math.abs(net)),reversals,stop:round(Math.max(...overs)),peakRate:round(Math.max(...rolls.map(Math.abs)))}
}

function summary(rows){
 const yes=rows.filter(r=>r.held!==null)
 return {n:rows.length,held:yes.length,median:median(yes.map(x=>x.held)),p90:quantile(yes.map(x=>x.held),.9),
    loss:rows.filter(x=>!!x.reason).length,stall:rows.filter(x=>x.stall>=12).length,breaks:yes.filter(x=>x.peakAfter>4).length}
}
if(import.meta.main){
 const output=process.argv[2],fresh=process.argv.includes('--holdout')
 const lines=[],panels=[],rear=[],summaryRows=[]
 for(const jet of jetIds){
   const pack=jet==='raven'?'PPDDSSFF':'MMMMSSLB'
   for(const original of [true,false]){
     for(const v of fresh?[172,209,277]:[185,225,255])for(const duration of fresh?[8,15,21]:[6,12,18])
       for(const clock of [3,4,5,6,7,8])for(const pixels of fresh?[214,267,320]:[225,280,335]){
         const p={jet,pack,v,duration,clock,pixels,original,y:fresh?1860:1500}
         lines.push({...p,...flight(p)})
       }
     for(const v of fresh?[161,208,268]:[174,228,290])for(const fps of [12,20,30,60])for(const rate of [3,5,7,9,12]){
       const p={jet,pack,v,fps,rate,original,y:fresh?1310:1580}
       panels.push({...p,...pan(p)})
     }
     const r=lines.filter(x=>x.jet===jet&&x.original===original)
     const g=panels.filter(x=>x.jet===jet&&x.original===original)
     const s={jet,original,diag:summary(r.filter(x=>x.clock===5||x.clock===7)),all:summary(r),
       pan:[median(g.map(x=>x.mean)),quantile(g.map(x=>x.mean),.90),median(g.map(x=>x.backtrack)),quantile(g.map(x=>x.backtrack),.9),quantile(g.map(x=>x.stop),.90)]}
     console.log(JSON.stringify(s));summaryRows.push(s)
   }
   for(const v of fresh?[193,239]:[185,225])for(const angle of fresh?[120,154,168]:[105,135,170])for(let clock=1;clock<=12;clock++){
     const p={jet,pack,v,angle,clock,y:2200,duration:1,boost:true,throttle:1,time:16,settle:3}
     rear.push({...p,...flight(p)})
   }
   console.log(jet,'rear',JSON.stringify(summary(rear.filter(x=>x.jet===jet))))
 }
 if(output)writeFileSync(output,JSON.stringify({lines,panels,rear,summaryRows}))
}

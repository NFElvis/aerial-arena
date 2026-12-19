// Fixed, unarmed flight exercises. Only the signed seat worker imports
// this module. No official draw, saved program, opponent or score is used.
import {register,programSeat} from '../../src/contest.ts'
import {ahead,step,sense} from '../../src/core.ts'
import {decodeAction,PilotError} from '../../src/programAction.ts'
import {HZ,BRAIN,edition} from '../../src/contestRules.ts'
import {recordSight} from '../../src/sight.ts'
import {trimStart} from '../../src/aero.ts'
import {start,practiceDraw} from '../invite/physics.mjs'
import {fileText} from '../invite/practice.mjs'

const round=(x,p=2)=>Number(x.toFixed(p))
const deg=angle=>round(angle*180/Math.PI)
const rate=HZ/BRAIN
const base={map:'coast',seed:35104,lane:2}
const draw=practiceDraw(base.map,base.seed,base.lane)
const errors=e=>String(e.message??e).slice(0,200)
const banks=[0,-90,90,180]

// All initial conditions are public. The two quarter-roll probes and
// inverted probe differ from level only by bank, never by target bearing.
function arrange(kit,{x,y=0,z,yaw=0,speed=185,bank=0,fixed=false}){
  const s=start({...base,blue:kit})
  const [a,b]=s.p
  Object.assign(a,{x:0,y:2450,z:550,yaw:0,speed,bank:bank*Math.PI/180})
  Object.assign(b,{x,y:a.y+y,z:a.z+z,yaw,speed:185})
  trimStart(a);trimStart(b)
  // Same horizontal nose and velocity for the static sensor probes.
  if(fixed)a.pitch=a.alpha=0
  s.sight=null
  recordSight(s)
  if(!sense(s,0).visible)throw Error('自测固定开局未能目视参考机')
  return s
}
function bearing(s){
  const [a,b]=s.p
  const dir=ahead(a)
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const d=Math.hypot(dx,dy,dz)
  return Math.acos(Math.max(-1,Math.min(1,(dx*dir.x+dy*dir.y+dz*dir.z)/Math.max(1e-9,d))))*180/Math.PI
}
function fly(s,input){
  // Validate the whole action before suppressing ordnance. Keep aircraft,
  // mass, throttle lag, collision, visibility and normal instructor limits.
  const {fire,missile,reload,pod,flare,select,...control}=input
  const pair=[control,{level:true}]
  for(let k=0;k<BRAIN&&s.winner===null;k++)step(s,pair)
}
function reference(kit){
  const timeline=(speed,inputs)=>{
    const s=arrange(kit,{x:1300,z:-1600,speed})
    const list=[]
    for(const input of inputs){
      fly(s,decodeAction(JSON.stringify(input),sense(s,0),true))
      const a=s.p[0]
      list.push({t:s.tick/HZ,flaps:a.flaps,flapPosition:round(a.flapPosition,4),throttle:round(a.throttle,4)})
    }
    return list
  }
  const request={flaps:true,thrust:1}
  return {
    pulse145:timeline(145,[request,{},{},{},{},{}]),
    hold145:timeline(145,Array(6).fill(request)),
    hold245:timeline(245,Array(6).fill(request))
  }
}
function pose(right,up,bank){
  const x=1250*Math.tan(right),z=-1250
  return {x,z,y:Math.hypot(x,z)*Math.tan(up),bank,fixed:true}
}
function summarize(c){
  const mode=c.level?'level':c.manual?'manual':c.bodyAxes?'bodyAxes':
    c.cursorX!==undefined?'pointer':'assist'
  const p=c.cursorX!==undefined
  return {mode,right:round(p?c.cursorX:c.right??0,4),up:round(p?c.cursorY:c.up??0,4),
    bankKey:c.bankKey??0,rudder:c.rudder??0,roll:c.roll??0,
    flaps:c.flaps===true,thrust:c.thrust??0,boost:c.boost===true,lowAssist:c.lowAssist!==false}
}
const moves=[
  {id:'crossL',name:'从左横穿',x:-610,z:-1350,yaw:-Math.PI/2,seconds:6},
  {id:'crossR',name:'从右横穿',x:610,z:-1350,yaw:Math.PI/2,seconds:6},
  {id:'rearL',name:'左后方参考机',x:-430,z:860,yaw:Math.PI,speed:145,seconds:12},
  {id:'rearR',name:'右后方参考机',x:430,z:860,yaw:Math.PI,speed:145,seconds:12},
  {id:'passL',name:'左侧交会',x:-120,z:-1200,yaw:Math.PI,seconds:16,pass:true},
  {id:'passR',name:'右侧交会',x:120,z:-1200,yaw:Math.PI,seconds:16,pass:true}
]
function sensor(v){
  const a=v.self
  return {t:round(v.time,3),visible:v.visible,
    target:v.visible?{right:round(v.target.right,4),up:round(v.target.up,4),range:round(v.target.range)}:null,
    yawDeg:deg(a.yaw),pitchDeg:deg(a.pitch),bankDeg:deg(a.bank),speed:round(a.speed),
    clearance:round(v.clearance),stalled:a.stalled,flaps:a.flaps,flapPosition:round(a.flapPosition,4),
    throttle:round(a.throttle,4),boosting:a.boosting,lowAssist:a.lowAssist,
    boundary:!!(a.returnTurn||a.returnDive)}
}
function exercise(s,scene,pilot,trace){
  const {id,name,seconds}=scene
  const samples=[],modes={}
  let v=sense(s,0),lastAngle=null,closest=null,seen=0,minAngle=null,startAngle=null
  let entered=false,exit=null,reacquired=null,peakPitch=0,peakFlap=0,low=Infinity,stalled=0
  let flapRuns=0,shortRuns=0,run=0,longest=0,off=0,on=0
  const decisions=seconds*rate
  const started=sensor(v)
  for(let n=0;n<=decisions;n++){
    const a=v.self
    lastAngle=v.visible?bearing(s):null
    if(n===0)startAngle=lastAngle
    if(v.visible){
      seen++
      const d=v.target.range
      closest=Math.min(closest??Infinity,d)
      minAngle=Math.min(minAngle??Infinity,lastAngle)
      if(d<400)entered=true
      if(entered&&d>=400&&exit===null)exit=v.time
      if(exit!==null&&lastAngle<=20&&reacquired===null)reacquired=v.time
    }
    peakPitch=Math.max(peakPitch,Math.abs(a.pitch))
    peakFlap=Math.max(peakFlap,a.flapPosition)
    low=Math.min(low,v.clearance)
    const done=s.winner!==null||n===decisions
    const input=done?null:pilot.tick(v)
    const action=input&&summarize(input)
    if(trace)samples.push({...sensor(v),angleDeg:lastAngle===null?null:round(lastAngle),action})
    if(done)break
    modes[action.mode]=(modes[action.mode]??0)+1
    if(action.flaps){
      if(!run)flapRuns++
      run++;longest=Math.max(longest,run);on++
    }else{
      if(run===1)shortRuns++
      run=0;off++
    }
    if(a.stalled)stalled++
    fly(s,input)
    v=sense(s,0)
  }
  const row={id,name,seconds:round(s.tick/HZ,3),startSpeed:started.speed,decisions:on+off,modes,
    visibleSamples:seen,closestM:closest===null?null:round(closest),startDeg:round(startAngle),
    bestDeg:minAngle===null?null:round(minAngle),endDeg:lastAngle===null?null:round(lastAngle),
    maxPitchDeg:deg(peakPitch),minClearanceM:round(low),stallSamples:stalled,
    flaps:{on,runs:flapRuns,singles:shortRuns,longest,peak:round(peakFlap,4)},
    ...(scene.pass?{exitSec:exit,backSec:reacquired===null?null:round(reacquired-exit)}:{}),
    end:s.winner===null?'duration':s.reason}
  return {row,samples}
}

// These are observations, not a pass mark. An entrant may deliberately
// use a different steering mode, ignore a target or pulse an actuator.
function observations(poses,flights){
  const notes=[]
  for(const set of poses){
    const p=set.probes.filter(r=>r.mode==='pointer')
    if(p.length<2)continue
    const span=axis=>Math.max(...p.map(r=>r[axis]))-Math.min(...p.map(r=>r[axis]))
    if(Math.max(span('right'),span('up'))>.1){
      notes.push({code:'pointerSpread',message:'参考方向相同，改变滚转角后 pointer 输出有变化。请核对是否符合本意，角度定义见 CONTROLS.md。'})
      break
    }
  }
  const runs=flights.reduce((n,r)=>n+r.flaps.runs,0)
  const singles=flights.reduce((n,r)=>n+r.flaps.singles,0)
  if(!runs)notes.push({code:'noFlaps',message:'六段试飞中未请求襟翼，无法从这次试飞判断使用方式。'})
  else if(singles>=4&&singles>=.8*runs)notes.push({code:'shortFlaps',message:'多数襟翼请求仅维持一次决策。请区分请求值和实际行程，核对是否符合本意。'})
  if(flights.some(r=>r.maxPitchDeg>=85))
    notes.push({code:'nearVertical',message:'试飞中曾接近垂直姿态。此时航向角可能跳变，机头偏角为三维夹角。'})
  return notes
}

export async function selftest({file,trace=false},beat=()=>{}){
  let entry
  try{entry=await register(fileText(file))}
  catch(e){return {valid:false,step:'file',problem:errors(e)}}
  const {kit,sha256}=entry.card
  const poses=[],flights=[],series={}
  let active,state
  // The regular contest interpreter enforces the same observation projection,
  // action grammar, per-decision budget and per-flight memory isolation.
  async function run(id,setup,read){
    active=id
    state=arrange(kit,setup)
    const pilot=await programSeat(entry.source,draw,0)
    try{return read(pilot)}finally{pilot.dispose();beat()}
  }
  try{
    for(const side of [1,-1]){
      const probes=[]
      let target
      for(const bank of banks){
        const init=pose(side*.3,side*.1,bank)
        await run('bank'+(side>0?'R':'L')+bank,init,pilot=>{
          const v=sense(state,0)
          target=sensor(v).target
          const c=pilot.tick(v)
          probes.push({bankDeg:bank,...summarize(c)})
        })
      }
      poses.push({target,probes})
    }
    for(const scene of moves){
      const {row,samples}=await run(scene.id,scene,pilot=>exercise(state,scene,pilot,trace))
      flights.push(row)
      if(trace)series[scene.id]=samples
    }
  }catch(e){
    if(!(e instanceof PilotError)&&(!e.event||e.event.type==='host_abort'))throw e
    return {valid:false,step:'flight',scene:active,tick:state.tick,code:e.kind??e.event.type,problem:errors(e)}
  }
  return {valid:true,format:'duet-flight-1',engine:edition,kit,sha256,decisionHz:rate,
    reference:reference(kit),poses,flights,observations:observations(poses,flights),...(trace?{series}:{})}
}

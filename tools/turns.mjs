import {create,step,angle,HZ,toDeg} from '../src/core.ts'
import {fleet,jetIds} from '../src/fleet.ts'
import {EASE_LIMIT,liftLimit,MIN_SPEED} from '../src/flight.ts'

// Replay the same level turn with the actual engine, drag and control lag.
// Input changes use simulation ticks. No speed or attitude resets after spawn.
export function turnRun(jet='falcon',right=1,throttle=.5,initial=666,seconds=24){
  const s=create(true,0,{map:'coast',blue:{jet}}),a=s.p[0]
  Object.assign(a,{speed:initial/3.6,y:2100,throttle:2*throttle-1,lever:2*throttle-1})
  const samples=[]
  let peak=0,degrees=0,half=0,full=0,secondLap=0,afterHalf=0,afterFull=0
  for(let i=0;i<seconds*HZ;i++){
    const before=a.yaw
    const steer=typeof right==='function'?right(i/HZ):{right}
    step(s,[{lever:2*throttle-1,lowAssist:false,...steer},{}])
    const change=Math.abs(angle(a.yaw-before))*toDeg
    degrees+=change
    peak=Math.max(peak,change*HZ)
    if(!half&&degrees>=180){half=(i+1)/HZ;afterHalf=a.speed*3.6}
    if(!full&&degrees>=360){full=(i+1)/HZ;afterFull=a.speed*3.6}
    if(!secondLap&&degrees>=720)secondLap=(i+1)/HZ-full
    if((i+1)%HZ===0)samples.push({sec:(i+1)/HZ,kmh:a.speed*3.6,rate:change*HZ,alt:a.y,stall:a.stall,degrees})
  }
  return {samples,peak,half,full,afterHalf,afterFull,secondLap,first:samples[0].degrees,end:samples.at(-1)}
}

// A bench measurement only. Compensate speed and sinking each tick while
// letting steering, bank and lift settle. A real flight uses turnRun above.
export function fixedRate(kmh){
  const s=create(true),a=s.p[0],speed=kmh/3.6
  let input=speed,rate=0
  for(let i=0;i<24*HZ;i++){
    const yaw=a.yaw
    Object.assign(a,{speed:input,pitch:0,vy:0,y:2100})
    step(s,[{right:1,lowAssist:false},{}])
    input+=speed-a.speed
    rate=Math.abs(angle(a.yaw-yaw))*toDeg*HZ
  }
  if(Math.abs(a.speed-speed)>1e-6)throw Error('Speed did not converge at '+kmh)
  return {rate,stall:a.stall,threshold:3.6*liftLimit(a)}
}

function speedTable(){
  const speeds=[MIN_SPEED*3.6,fleet.falcon.top*3.6,561.6]
  for(let i=Math.ceil(speeds[0]);i<speeds[1];i++)speeds.push(i)
  const header='初始或固定速度 (km/h),定速稳定转向 (度/秒),定速转180度 (秒),定速转360度 (秒),首秒转角 (度),1秒后速度 (km/h),实际转180度 (秒),转180度后速度 (km/h),实际转360度 (秒),转360度后速度 (km/h),定速时升力损失 (0至1),定速时开始失速的速度 (km/h)'
  const rows=speeds.sort((a,b)=>a-b).map(v=>{
    const {rate,stall,threshold}=fixedRate(v)
    const {first,samples,half,afterHalf,full,afterFull}=turnRun('falcon',1,.5,v,10)
    if(!full)throw Error('Incomplete turn at '+v)
    return [v,rate,180/rate,360/rate,first,samples[0].kmh,half,afterHalf,full,afterFull,stall,threshold]
      .map(n=>+n.toFixed(5)).join(',')
  })
  return '\ufeff'+[header,...rows].join('\r\n')+'\r\n'
}

if(import.meta.main&&process.argv[2]==='--csv')process.stdout.write(speedTable())
else if(import.meta.main){
  const rows=[]
  function add(jet,right,throttle,label=right){
    const {first,peak,half,full,samples,end}=turnRun(jet,right,throttle)
    const f=v=>+v.toFixed(2)
    rows.push({jet,right:label,power:throttle,first:f(first),peak:f(peak),half:f(half),full:f(full),
      kmh8:f(samples[7].kmh),rate8:f(samples[7].rate),kmh24:f(end.kmh),rate24:f(end.rate),alt24:f(end.alt)})
  }
  for(const jet of jetIds)add(jet,1,.5)
  add('falcon',t=>({right:t<1?1:EASE_LIMIT}),.5,'1 → 0.8')
  for(const right of [.6,.7,.75,.8,.85,.9])add('falcon',right,.5)
  for(const throttle of [.6,.7,.8,1])add('falcon',1,throttle)
  add('falcon',.975,1)
  console.table(rows)
}

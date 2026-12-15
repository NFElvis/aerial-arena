// Compare the requested cursor position (after edge clipping) with the
// projected ring one physics tick later. Deliberate fast input is not drift.
import {PerspectiveCamera} from 'three'
import {ahead,create,HZ,position,step,toDeg} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {chase} from '../src/chase.ts'
import {FlightControls} from '../src/controls.ts'
import {steeringCue} from '../src/steering.ts'

const centre={x:0,y:0},w=1280,h=720
function sight(cam,a,t){
  chase(cam,a,t/HZ,1,false,false)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  const p=position(a).addScaledVector(ahead(a),2000).project(cam)
  return {x:p.x*w/2,y:-p.y*h/2}
}

export function ridgeTrial(map='fjord',heading=60,kmh=1000,amplitude=170,halfPeriod=5,offset=0){
  const s=create(true,0,{map,physics:'realistic',blue:{jet:'falcon'}}),a=s.p[0]
  const c=new FlightControls(),cam=new PerspectiveCamera(56,w/h,.35,48000)
  a.y=890;a.yaw=-heading/toDeg;a.speed=kmh/3.6
  c.lever=a.lever=a.throttle=1
  trimStart(a)
  let prev=0,nose=sight(cam,a,0)
  const ring=()=>c.cursor.active?steeringCue(a,w,h,0,false,centre,c.cursor):centre
  const results={resets:0,spikes:0,peak:0,resetPeak:0,assisted:false}
  while(s.tick<15*HZ){
    const y=offset+amplitude*Math.sin(Math.PI*s.tick/halfPeriod)
    c.pointer(a,0,y-prev,h,1,0,false,true,w)
    prev=y
    const before={...a},input=ring()
    step(s,[c.steer(a,false,[0,0]),{}])
    if(a.returnTurn||a.returnDive)break
    // The fallback allows running this same probe against the 0.22.0 archive.
    const reset=a.respawned??Math.abs(before.y-a.y)>60
    if(reset){
      if(c.cursor.rebase)c.cursor.rebase(before,a,w,h,0,false)
      else c.cursor.reset()
      results.resets++
    }
    const after=ring(),next=sight(cam,a,s.tick)
    const extra=Math.hypot(after.x-input.x+next.x-nose.x,after.y-input.y+next.y-nose.y)
    if(extra>60)results.spikes++
    results.peak=Math.max(results.peak,extra)
    if(reset)results.resetPeak=Math.max(results.resetPeak,extra)
    results.assisted||=a.lowAssist
    nose=next
  }
  return results
}

if(import.meta.main){
  console.log('reference',ridgeTrial())
  for(const map of ['fjord','coast']){
    const rows=[]
    for(const heading of [0,35,60,90,-45,-75])for(const speed of [666,1000])
      for(const amplitude of [80,170,300])for(const half of [5,10,18])for(const offset of [-50,0,50])
        rows.push(ridgeTrial(map,heading,speed,amplitude,half,offset))
    const sum=key=>rows.reduce((n,r)=>n+Number(r[key]),0)
    const max=key=>Math.max(...rows.map(r=>r[key])).toFixed(2)
    console.log({map,n:rows.length,assisted:sum('assisted'),resets:sum('resets'),
      spikes:sum('spikes'),peak:max('peak'),resetPeak:max('resetPeak')})
  }
}

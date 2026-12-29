// node tools/envelope/e84-trigger.mjs --out .cache/e84-trigger-before.json
// Fixed inputs, not kill probabilities. Both aircraft fly freely after frame 0.
import assert from 'node:assert/strict'
import {constants,setPriority} from 'node:os'
import {writeFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {Vector3} from 'three'
import {ahead,HZ,toDeg} from '../../src/core.ts'
import {FlightControls} from '../../src/controls.ts'
import {muzzle} from '../../src/gunMount.ts'
import {recordSight} from '../../src/sight.ts'
import {primaryIds} from '../../src/payload.ts'

const {values:{out}}=parseArgs({options:{out:{type:'string'}}})
setPriority(constants.priority.PRIORITY_BELOW_NORMAL)
process.env.GOMAXPROCS='1'
const {e8Step:fly}=await import('./physical.mjs')
const round=x=>+x.toFixed(3)
const mean=(xs,key)=>round(xs.reduce((n,x)=>n+x[key],0)/xs.length)
const lever=.26,speed=215
const kit=gun=>({jet:'falcon',gun,missile:'standard',pack:'PP------'})

// Sample the live projectile speed so an E8-only ballistics change does
// not silently leave the benchmark aiming with the first cup's figures.
const muzzleSpeed={}
for(const gun of primaryIds.filter(id=>id!=='laser')){
  const s=fly.create(true,92,{physics:'realistic',map:'coast',blue:kit(gun)})
  while(!muzzleSpeed[gun]&&s.tick<HZ){
    fly(s,[{fire:true,gunAssist:false,pod:true,lever},{}])
    for(const p of s.projectiles)if(p.born===s.tick)muzzleSpeed[p.gun]=p.pace*HZ
  }
  assert.ok(muzzleSpeed[gun]>speed&&muzzleSpeed.pod>speed)
}

// At the trigger instant, project the target's initial velocity onto the
// firing axis. A round must cover the starting depth plus the distance
// travelled by the target during flight. No future poses or pilot inputs
// enter this estimate. A beam uses present bearing. All errors are fixed
// at spawn, including trigger timing error on a crossing.
function setup({gun,distance,cross,aim,x,y,early}){
  const s=fly.create(false,92,{physics:'realistic',map:'coast',blue:kit(gun),red:kit('classic')})
  const [a,b]=s.p
  for(const p of s.p){
    Object.assign(p,{x:0,y:1900,z:2400,yaw:p===a?0:-cross/toDeg,speed,throttle:lever,lever})
    fly.trim(p)
  }
  const axis=ahead(a),v=new Vector3(b.vx,b.vy,b.vz)
  const leadGun=aim==='pod'?'pod':gun
  const pace=aim==='direct'||leadGun==='laser'?Infinity:muzzleSpeed[leadGun]
  const time=distance/(pace-v.dot(axis))
  const origin=muzzle(a,-1,leadGun)
  if(aim==='pod')origin.lerp(muzzle(a,-2,leadGun),.5)
  const target=origin.addScaledVector(axis,distance+time*v.dot(axis)).addScaledVector(v,-time)
  target.x+=distance*Math.tan(x/toDeg)-early*v.x/HZ
  target.y+=distance*Math.tan(y/toDeg)
  b.x=target.x;b.y=target.y;b.z=target.z
  fly.trim(b)
  s.sight=null
  recordSight(s)
  assert.ok(a.flightModel==='E8'&&a.gun===gun&&a.podLinked)
  return {s,leadM:round(v.x*time),flightMs:round(time*1000)}
}

// Same fire binding and steer() path as manualInput(). Trigger windows
// are [start, end) at 60 Hz, observations are numbered from frame 1.
function run(options){
  const cfg={distance:300,cross:0,aim:'main',x:0,y:0,early:0,linked:false,windows:[[0,18]],...options}
  const {s,leadM,flightMs}=setup(cfg),[a,b]=s.p,controls=new FlightControls()
  controls.lever=lever
  const end=cfg.windows.at(-1)[1]
  const main=[],pod=[],lock=[],resume=[],reload=[],refill=[],podReload=[],podRefill=[]
  let mainHits=0,podHits=0,mainPower=0,podPower=0,firstHit=null,firstDamage=null,firstFlash=null
  let firstMainHit=null,secondMainHit=null,firstPodHit=null,atRelease=null
  let peakHeat=0,releaseHeat=0,fullSpin=null,mainFlashTicks=0,podFlashTicks=0,feedbackTicks=0
  while(s.winner===null&&(s.tick<end||s.projectiles.length||a.podBurst)){
    assert.ok(s.tick<end+5*HZ)
    const pressed=cfg.windows.some(([lo,hi])=>s.tick>=lo&&s.tick<hi)
    if(pressed)controls.down('fire',false)
    else controls.keys.delete('fire')
    const cmd=controls.steer(a,false,[0,0])
    cmd.fire=controls.keys.has('fire')
    cmd.gunAssist=false
    if(!s.tick)cmd.pod=cfg.linked
    const before=a.shots-a.podShots,pods=a.podShots,hot=a.overheat,loading=a.reload,podLoading=a.spareReload
    fly(s,[cmd,{lever}])
    const t=s.tick
    assert.ok(!a.gunAssist&&!a.crashed&&!b.crashed&&!s.collision)
    if(a.shots-a.podShots>before)main.push(t)
    if(a.podShots>pods)pod.push(t)
    if(a.flash){firstFlash??=t;mainFlashTicks++}
    if(a.podFlash)podFlashTicks++
    if(a.tagged){firstHit??=t;feedbackTicks++}
    if(b.life<100)firstDamage??=t
    for(const c of s.contacts)if(c.owner===0&&c.part){
      if(c.gun==='pod'){
        firstPodHit??=t
        podHits++;podPower+=c.power
      }else{
        if(mainHits===0)firstMainHit=t
        if(mainHits===1)secondMainHit=t
        mainHits++;mainPower+=c.power
      }
    }
    if(!hot&&a.overheat)lock.push(t)
    if(hot&&!a.overheat)resume.push(t)
    if(!loading&&a.reload)reload.push(t)
    if(loading&&!a.reload)refill.push(t)
    if(!podLoading&&a.spareReload)podReload.push(t)
    if(podLoading&&!a.spareReload)podRefill.push(t)
    peakHeat=Math.max(peakHeat,a.heat)
    if(t===end){releaseHeat=round(a.heat);atRelease=100-b.life}
    if(a.spinUp>=12)fullSpin??=t
  }
  if(!cfg.linked)assert.equal(a.podShots,0)
  assert.equal(a.hits,mainHits+podHits)
  assert.equal(a.podShots,pod.length*2)
  assert.equal(100-b.life,Math.min(100,mainPower+podPower))
  return {...cfg,leadM,flightMs,main:main.length,pod:a.podShots,first:main[0]??null,second:main[1]??null,
    firstFlash,mainFlashTicks,podFlashTicks,firstHit,firstDamage,feedbackTicks,
    firstMainHit,secondMainHit,firstPodHit,mainHits,podHits,mainPower,podPower,atRelease,
    damage:100-b.life,fullSpin,peakHeat:round(peakHeat),releaseHeat,
    mainTicks:main,podPairTicks:pod,lock,resume,reload,refill,podReload,podRefill}
}

const aim=[],summary=[],windows=[],timing=[],cycles=[],repress=[],crossing=[]
const offsets=[[0,0],[.2,0],[-.2,0],[0,.2],[0,-.2]]
for(const gun of primaryIds){
  for(const distance of [300,700])for(const cross of [0,30])for(const linked of [false,true]){
    const samples=offsets.map(([x,y])=>run({gun,distance,cross,linked,x,y}))
    aim.push(...samples)
    const c=samples[0]
    summary.push({gun,distance,cross,linked,leadM:c.leadM,firstHit:c.firstHit,firstDamage:c.firstDamage,
      center:c.damage,offsetMean:mean(samples.slice(1),'damage'),hitsOf5:samples.filter(x=>x.damage).length,
      mainMean:mean(samples,'mainPower'),podMean:mean(samples,'podPower')})
  }
  for(const ticks of [1,6,18,30,42,45,60])for(const linked of [false,true])
    for(const distance of ticks===60?[300,700]:[300])
      windows.push(run({gun,distance,linked,windows:[[0,ticks]]}))
  for(const cross of [-30,30])for(const early of [-3,0,3])for(const method of ['main','direct','pod'])
    crossing.push(run({gun,distance:700,cross,early,linked:true,aim:method}))
  // A second three-tick click at a fixed interval, not one timed to CD.
  for(const gap of [12,24,30,36,42,45,48]){
    const r=run({gun,linked:true,windows:[[0,3],[gap,gap+3]]})
    repress.push({...r,gap,secondMain:r.mainTicks.find(t=>t>gap)??null,
      secondPair:r.podPairTicks.find(t=>t>gap)??null})
  }
  // Deliberately aim clear of the target so the first kill cannot hide
  // heat lockout, independent pod reloads or subsequent firing cycles.
  for(const pattern of ['hold','burst']){
    const periods=pattern==='hold'?[[0,12*HZ]]:Array.from({length:12},(_,i)=>[i*HZ,i*HZ+30])
    const r=run({gun,linked:true,x:6,windows:periods})
    assert.equal(r.damage,0)
    cycles.push({pattern,...r})
    timing.push({gun,pattern,main:r.main,pod:r.pod,first:r.first,second:r.second,
      hot:r.lock[0]??null,again:r.mainTicks.find(t=>t>r.lock[0])??null,
      reload:r.reload[0]??null,refill:r.refill[0]??null,secondPod:r.podPairTicks[3]??null,
      peak:r.peakHeat})
  }
}
const notes={
  geometry:'Falcon vs Falcon, 215 m/s, 1900 m, coast, same PP------ on both. Fixed initial lead only. Level stick, no bot, no gun assist.',
  units:'60 Hz. First trigger tick = 1. Ranges are forward depth in metres. Angles in degrees. Early is crossing timing error in ticks.',
  aim:'0.30 s trigger. Center and four separate offsets. The offset mean excludes center. Hits of 5 counts cases with positive damage.',
  crossing:'700 m linked, both crossing directions. Main lead, direct aim and pod lead. Three ticks early or late = 50 ms.',
  events:'Laser counts emission frames, not shells. firstHit is tagged, firstDamage is lost life. Main and pod power before clipping. atRelease excludes late impacts. damage includes rounds landing after release.',
  cycles:'12 s hold or twelve 0.5 s bursts one second apart. Off-axis to avoid kills. No second click queued. Per-tick data are simulation feedback, not rendered or audio timings.'
}
console.log('0.30 s，300 / 700 米，0° 尾追和 30° 横穿，四个偏移均值不含正中')
console.table(summary)
console.log('连续按住及半秒打、半秒停，计时单位为模拟帧。星弦按出光帧计')
console.table(timing)
console.log('尾追 300 米，主武器单独开火，计入松开后命中')
console.table(windows.filter(r=>!r.linked&&r.distance===300).map(r=>({gun:r.gun,ticks:r.windows[0][1],
  first:r.first,second:r.second,shots:r.main,hits:r.mainHits,atRelease:r.atRelease,damage:r.damage})))
if(out)await writeFile(out,JSON.stringify({hz:HZ,muzzleSpeed,notes,summary,timing,aim,windows,crossing,repress,cycles},null,2)+'\n')

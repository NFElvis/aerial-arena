// Sustained stern-chase survey. The only flight input path is the real mouse/keyboard
// controller. Statistics may inspect a run, but observations drive a separate pilot.
// node tools/raid/chase-survey.mjs --rules R8 --team 2 --boss ace --games 12 --seed 31500 --kit1 raven:classic:PPDDSSFF --out .cache/chase9/summary.json
// Optional --trace <seed> --save <file.raid.json>, --engine <snapshot.mjs>, --cadence 6, --gap 370
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {once} from 'node:events'
import {buildEngine,loadEngine,settings} from './train.mjs'
import {talonTrials} from './talon-lab.mjs'
import {FlightControls} from '../../src/controls.ts'
import {pointerBank} from '../../src/steering.ts'
import {crossfire} from '../../src/raid/pursuit.ts'
import {guns} from '../../src/e8/weapons.ts'
import {pilotView} from './pilot.mjs'

const round=x=>Math.round(x*100)/100
const rad=x=>x*Math.PI/180
const clamp=(x,k=1)=>Math.max(-k,Math.min(k,x))
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const sum=(arr,key)=>arr.reduce((a,b)=>a+(b[key]??0),0)
const add=(a,k,x=1)=>a[k]=(a[k]??0)+x
const dot=(a,x,y,z)=>-Math.cos(a.pitch)*(x*Math.sin(a.yaw)+z*Math.cos(a.yaw))+Math.sin(a.pitch)*y
const time=t=>round(t/60)
const defaultGap=370

// Decide only from the public seat and the pilot's own mouse destination.
// The controller moves in pixel increments. Translating these deltas and held
// controls to the actual flight commands stays with FlightControls below.
function decide(v,cursor,gap,bank){
  const a=v.self,b=v.visible?v.other:v.lastSeen,d=v.target.range
  const eta=v.incomingTime??Infinity
  let yaw=a.yaw-.33,pitch=.04,fire=false,missile=false,boost=false
  let throttle=.68,flaps=false
  if(b){
    const axis=Math.hypot(v.target.right*Math.cos(a.pitch),v.target.up)
    const follow=v.visible&&dot(b,b.x-a.x,b.y-a.y,b.z-a.z)>.48*d
    const targetSpeed=axis>.88?155:!follow?d>2400?217:174:Math.min(274,Math.max(125,b.speed+(d-gap)*.22))
    const delta=targetSpeed-a.speed
    throttle=clamp(.43+.033*delta+.28*a.load)
    boost=delta>19&&a.boost>(a.boosting?1:18)
    flaps=axis>.63&&a.speed<182&&!a.stalled
    const lag=axis>.5?.41:axis>.15?.24:.145
    const lead=d/(v.inheritsVelocity?(v.muzzleSpeed||Infinity):gunSpeed(a.gun))
    const off=(k,dt)=>b[k]-a[k]+b['v'+k]*(dt+lead)-a['v'+k]*(dt+(v.inheritsVelocity?lead:0))
    const x=off('x',lag),y=off('y',lag),z=off('z',lag)
    yaw=Math.atan2(-x,-z);pitch=Math.atan2(y,Math.hypot(x,z))
    const shot=Math.hypot(angle(Math.atan2(-off('x',.02),-off('z',.02))-a.yaw)*Math.cos(a.pitch),
      Math.atan2(off('y',.02),Math.hypot(off('x',.02),off('z',.02)))-a.pitch)
    fire=v.visible&&d<guns[a.gun].range&&shot<(a.gun==='laser'?.044:.088)+7/d&&
      (a.heat<75||shot<.013||!!a.overheat)
    missile=v.visible&&v.locked&&d>140&&d<(a.missile==='horizon'?3300:a.missile==='swift'?1130:follow?2100:1500)&&axis<.24
  }
  const burst=v.bursts?.some(p=>{
    const sec=p.ticks/60
    return Math.hypot(p.x-a.x-a.vx*sec,p.y-a.y-a.vy*sec,p.z-a.z-a.vz*sec)<p.radius+14
  })
  if(v.warning?.kind==='lance'&&v.warning.ticks<=41||burst||eta<.93&&(!a.flares||a.flareCD)){
    yaw=a.yaw+(a.bank>0?1:-1)*.58
    pitch=burst?.73:a.y>1490?-.33:.33
    throttle=1
  }
  if(v.obstacleAhead||Math.min(v.clearance,a.y-v.terrainAhead)<205+Math.max(0,-a.vy)*2){
    pitch=Math.max(.54,pitch);yaw=a.yaw;throttle=1;fire=missile=false
  }
  const u=clamp(angle((cursor.active?cursor.yaw:a.yaw)-yaw),1.35)*Math.max(.54,Math.cos(a.pitch))*560
  const w=clamp((cursor.active?cursor.pitch:a.pitch)-pitch,.95)*560
  const c=Math.cos(bank),s=Math.sin(bank)
  const dx=Math.round(clamp(u*c-w*s,213)),dy=Math.round(clamp(u*s+w*c,160))
  return {dx,dy,throttle,boost,flaps,fire,missile,flare:eta<.53&&a.flares>0&&!a.flareCD,
    reload:a.gun!=='laser'&&a.ammo<guns[a.gun].clip*.24&&d>1530}
}
function gunSpeed(gun){return gun==='laser'?Infinity:gun==='heavy'?1290:gun==='burst'?1680:1560}

function pilot(engine,s,opt){
  const controls=new FlightControls()
  controls.resumePower(s.p[1]);controls.cursor.resume(s.p[1])
  let held
  return ()=>{
    const a=s.p[1]
    if(!a.life)return
    if(!held||s.tick%opt.cadence===0){
      held=decide(pilotView(engine.senseRaid(s,1),s.config.rules),controls.cursor,opt.gap,pointerBank(a,0,false))
      controls.pointer(a,held.dx,held.dy,720,1,pointerBank(a,0,false),false,true,1280)
      for(let k=0;k<4&&Math.abs(held.throttle-controls.lever)>.05;k++)controls.wheel(Math.sign(controls.lever-held.throttle))
      if(held.boost)controls.down('boost',false)
      else controls.keys.delete('boost')
    }
    const cmd=controls.steer(a,false,[0,0])
    const {flaps,fire,missile,flare,reload}=held
    if(a.pack?.includes('P')&&!a.podLinked)cmd.pod=true
    return {...cmd,flaps,fire,missile,flare,reload}
  }
}

// Measure R8's dominant vetoes only at the normal 10 Hz decision clock.
// These reasons overlap. They describe the previous state, before target
// selection and evaluation of the next run. Never pass them to the pilot.
function vetoes(engine,s,d,closing,aligned){
  const a=s.p[0],t=a.tactics,v=engine.senseRaid(s,0)
  return {
    other:s.target[0]!==1,run:!!a.run,active:!!t.mode,cooldown:s.tick<t.next-86,
    reload:(t.cobraUntil??0)>s.tick,weapon:!!a.arsenal,shoulder:!!a.shoulder?.locking,vent:!!a.vent,
    incoming:(v.incomingTime??9)<1.04,
    bracket:s.p.length>2&&Math.abs(crossfire(s))>=.54,
    vector:!!a.modules?.vector.disabled||a.engine>=.56,energy:a.boost<=14,
    slow:a.speed<=130,fast:a.speed>=228,pitch:Math.abs(a.pitch)>=.67,
    safety:a.returnTurn||a.returnDive||a.lowAssist||a.stalled||v.obstacleAhead||v.clearance<=520||
      a.y>=3080||a.y-v.terrainAhead<=255+Math.max(0,-a.vy)*1.8||v.edge<=1160,
    geometry:d<=112||!(closing>65&&d<840||aligned>.31&&(d<370||d<575&&closing>23))
  }
}
function geometry(s){
  const [a,b]=s.p,dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z,d=Math.max(1,Math.hypot(dx,dy,dz))
  const tail=dot(a,dx,dy,dz)/d,pursuit=dot(b,dx,dy,dz)/d
  const closing=((b.vx-a.vx)*dx+(b.vy-a.vy)*dy+(b.vz-a.vz)*dz)/d
  const aligned=(a.vx*b.vx+a.vy*b.vy+a.vz*b.vz)/Math.max(1,a.speed*b.speed)
  const chase=b.life>0&&s.tracks[1].sight?.tick===s.tick&&d<950&&tail>Math.cos(rad(48))&&pursuit>Math.cos(rad(20))
  return {d,tail,pursuit,aligned,closing,chase}
}
// Record what could end the manoeuvre, without replacing any flight logic.
function interrupted(a){
  if(!a.life)return 'destroyed'
  if(a.returnTurn||a.returnDive)return 'boundary'
  if(a.lowAssist)return 'ground'
  if(a.modules?.vector.disabled||a.engine>=.65)return 'vector'
  if(a.boost<=0)return 'boost'
  return 'released'
}

function testFlight(engine,config,opt,save){
  const s=engine.createRaid(config),command=pilot(engine,s,opt)
  const [a,p]=s.p,rec=save?new engine.Recorder(config):null
  const damageTaken={},threats=[],forks=opt.react?talonTrials(engine,opt):null
  const phases=[],cobras=[],veto={},weapons={},specials={},wings=[],maneuvers={}
  let chaseTicks=0,run=0,longest=0,close=0,tailHits=0,hitBefore=0,eligible=0,perfect=0
  let death,shotDownBy,entered,active,firstTail,longestStart,healthAtStage2,lastTail
  const initialLife=a.life
  while(!s.winner){
    const before=geometry(s)
    const exit=active&&interrupted(a)
    const phase=a.stage
    const preLife=a.life,prePlayer=p.life,phaseStart=s.phase?.since??0
    if(before.chase){
      firstTail??=time(s.tick)
      chaseTicks++;run++;lastTail=s.tick
      if(run>longest){longest=run;longestStart=time(s.tick-run+1)}
      if(before.d<575)close++
      if(s.tick%6===0&&config.rules==='R8'&&phase>1&&before.d<575){
        eligible++
        const gates=vetoes(engine,s,before.d,before.closing,before.aligned)
        for(const [key,flag] of Object.entries(gates))if(flag)add(veto,key)
        if(!Object.values(gates).some(Boolean))perfect++
      }
    }else run=0
    if(opt.wing==='rookie'&&s.tick%6===0)for(let id=2;id<s.p.length;id++)
      if(s.p[id].life)wings[id-2]=engine.rookiePilot(engine.senseRaid(s,id),config.rules)
    engine.stepRaid(s,[undefined,command(),...wings]);rec?.append(s)
    forks?.afterStep(s)
    if(phase!==a.stage){
      const node={start:time(s.tick),stage:a.stage,hp:preLife,player:prePlayer,fromDuration:time(s.tick-1-phaseStart)}
      if(a.stage===2)healthAtStage2=preLife
      if(a.stage===3){
        entered=s.tick
        node.ratio=round(preLife/initialLife)
        node.deltaHP=round(healthAtStage2-preLife)
      }
      phases.push(node)
    }
    if(!p.life&&!death)death=time(s.tick)
    for(const e of s.events){
      if(e.target===1&&!e.actor&&e.type==='hit')add(damageTaken,e.weapon,e.value)
      if(e.target===1&&(e.type==='kill'||e.type==='crash'||!e.actor&&['burst','warning'].includes(e.type)))threats.push([e.tick,e.type,e.weapon??e.detail,a.stage,e.value])
      if(e.actor===0&&e.type==='launch')add(specials,e.detail)
      if(e.actor===0&&e.type==='maneuver')add(maneuvers,e.detail)
      if(e.actor===0&&e.type==='maneuver'&&e.detail?.includes('眼镜蛇')){
        active={at:time(s.tick),target:e.target,behind:before.chase,peak:0,ticks:0,lastTail:lastTail===undefined?null:time(s.tick-lastTail),initialSpeed:Math.round(a.speed),reserve:round(a.boost),range:Math.round(before.d),aspect:Math.round(Math.acos(clamp(before.tail))*180/Math.PI)}
        cobras.push(active)
      }
      if(e.target===0&&e.type==='kill')shotDownBy=e.actor
      if(e.target===0&&e.type==='hit'){
        if(!entered)hitBefore+=e.value
        if(e.actor===1){
          add(weapons,e.weapon,e.value)
          if(before.chase)tailHits+=e.value
        }
      }
    }
    if(active){
      if(a.tactics.mode===13){
        active.ticks++
        active.peak=Math.max(active.peak,round(a.alpha*180/Math.PI))
        if(!active.seen&&s.tracks[1].sight?.tick===s.tick&&p.life&&a.alpha>Math.PI/2){
          const sight=geometry(s)
          if(sight.d<1150&&sight.pursuit>Math.cos(rad(32)))active.seen=true
        }
      }else{active.exit=exit;active=undefined}
    }
  }
  if(active)active.exit='ended'
  const trial={seed:config.seed,win:s.winner==='team',winner:s.winner,finish:time(s.tick),death,shotDownBy,longestStart,
     phases,cobras,maneuvers,firstTail,chase:time(chaseTicks),longest:time(longest),close:time(close),eligible,veto,perfect,
     damageTaken,threats,...(forks?{windows:forks.windows,rails:forks.rails}:{}),tailHits,hitBefore,weapons,specials,damage:round(s.damage[1]),wing:round(s.damage[2]??0),bossHP:round(a.life)}
  return {trial,tape:rec?.finish(s)}
}
// Distances are metres, durations are seconds. Reported triples are the
// lower 10th, 50th and 90th percentiles, taken over available observations.
// 'seen' approximates a camera cone; it does not inspect rendered pixels.
// 'sixResponse' is a full cobra targeting the lead during the stern chase
// or within one second of it. 'direct' is an initial event, even if aborted.
function summary(rows){
  const actions=rows.flatMap(r=>r.cobras)
  const n=fn=>rows.filter(fn).length
  function dist(values){
    if(!values.length)return []
    values.sort((a,b)=>a-b)
    return [.1,.5,.9].map(q=>values[Math.floor((values.length-1)*q)])
  }
  const merged=key=>rows.reduce((p,r)=>{for(const [k,v] of Object.entries(r[key]))add(p,k,v);return p},{})
  return {games:rows.length,wins:n(r=>r.win),leadKills:n(r=>r.shotDownBy===1),leadAlive:n(r=>r.win&&r.death==null),
    damage:round(sum(rows,'damage')/rows.length),wing:round(sum(rows,'wing')/rows.length),
    weapons:merged('weapons'),tailDamage:sum(rows,'tailHits'),tailTotal:round(sum(rows,'chase')),
    closeTotal:round(sum(rows,'close')),twoSecTail:n(r=>r.longest>=2),maxTail:dist(rows.map(r=>r.longest)),
    phase2:dist(rows.flatMap(r=>r.phases[0]?.start??[])),phase3:dist(rows.flatMap(r=>r.phases[1]?.start??[])),
    stalledBefore3:n(r=>!r.phases[1]),phase3By30:n(r=>r.phases[1]?.start<=30),
    hpAt3:dist(rows.flatMap(r=>r.phases[1]?.ratio??[])),seconds:dist(rows.map(r=>r.finish)),cobraGames:n(r=>r.cobras.length),
    genuine:n(r=>r.cobras.some(c=>c.peak>=90)),seen:n(r=>r.cobras.some(c=>c.seen)),
    actions:actions.length,aborted:actions.filter(c=>c.peak<90).length,direct:actions.filter(c=>c.behind&&c.target===1).length,
    sixResponse:n(r=>r.cobras.some(c=>c.peak>=90&&c.target===1&&c.lastTail!=null&&c.lastTail<=1)),
    specials:merged('specials'),maneuvers:merged('maneuvers'),closeSamples:sum(rows,'eligible'),veto:merged('veto'),perfect:sum(rows,'perfect')}
}

async function saveFile(file,data){
  await mkdir(dirname(file),{recursive:true})
  await writeFile(file,JSON.stringify(data,null,2))
}
if(isMainThread){
  const args=process.argv.slice(2)
  function consume(key,val){
    const i=args.indexOf('--'+key)
    if(i===-1)return val
    if(!args[i+1]||args[i+1].startsWith('--'))throw Error('缺少 --'+key+' 参数值')
    return args.splice(i,2)[1]
  }
  const path=consume('engine',null)
  const opt={wing:consume('wing','benchmark'),gap:Number(consume('gap',defaultGap)),cadence:Number(consume('cadence',6))}
  const react=Number(consume('react',0))
  if(!Number.isInteger(react)||react<0||react>85)throw Error('--react 需要 1–85 步，0 关闭短扫分支实验')
  if(react){
    opt.react=react
    const elite=args.includes('elite'),current=args.includes('R12')
    opt.commit=Number(consume('commit',current?(elite?52:64):(elite?32:38)))
    if(!Number.isInteger(opt.commit)||opt.commit<1||opt.commit>98)throw Error('无效的贯星锁线时间')
    if(consume('evasion','off')==='keys')opt.evasion=true
  }
  const trace=consume('trace',undefined)
  if(trace!==undefined)args.push('--replay',trace)
  if(!args.includes('--rules'))args.push('--rules','R8')
  if(!args.includes('--workers'))args.push('--workers','2')
  if(!args.includes('--kit1'))args.push('--kit1','raven:classic:PPDDSSFF')
  const {config,games,workers,out,save,replay,pilots}=await settings(args)
  if(!['rookie','benchmark'].includes(opt.wing)||!['R8','R9','R10','R11','R12'].includes(config.rules)||config.boss==='spar'||pilots.length||!Number.isInteger(opt.cadence)||opt.cadence<1||
    opt.cadence>30||!Number.isFinite(opt.gap)||opt.gap<80||opt.gap>1500)throw Error('需要 R8–R12 王牌或极限难度，cadence 1..30，gap 80..1500')
  const bundle=path?await readFile(path):await buildEngine(),rows=[]
  let next=0,tape
  await Promise.all(Array.from({length:Math.min(6,workers)},async()=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{bytes:bundle,opt,replay}})
    function send(){w.postMessage(next<games?{...config,seed:config.seed+next++}:null)}
    w.on('message',data=>{rows.push(data.trial);if(data.tape)tape=data.tape;send()})
    send()
    if((await once(w,'exit'))[0])throw Error('模拟异常')
  }))
  if(games!==rows.length)throw Error('样本不全')
  rows.sort((a,b)=>a.seed-b.seed)
  const report=summary(rows)
  console.log(config.rules,config.boss,config.team.length,config.team[0],JSON.stringify(report))
  if(out)await saveFile(out,{config,opt,report,rows})
  if(save){
    const engine=await loadEngine(bundle),film=new engine.Projection(tape)
    if(!film.index())throw Error('录像无法复算')
    await saveFile(save,tape)
  }
}else{
  const engine=await loadEngine(workerData.bytes)
  parentPort.on('message',cfg=>cfg?parentPort.postMessage(testFlight(engine,cfg,workerData.opt,cfg.seed===workerData.replay)):parentPort.close())
}

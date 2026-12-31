import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {shoulderWarning} from '../../src/raid/shoulder.ts'

const engine=await loadEngine(await buildEngine())
const cfg=async(rules='R8',team=1,seed=7157)=>(await settings(['--rules',rules,'--team',String(team),
  '--seed',String(seed),'--boss','ace','--seconds',rules==='R8'?'240':'150'])).config
const straight={right:0,up:0,thrust:.42}

// Only the initial condition is staged. The boss then flies on its own;
// changing the chase pilot uses only recorded controls and normal flares.
function setup(config,range,bossSpeed,chaseSpeed,stage){
  const s=engine.createRaid(config)
  s.phase.index=stage-1
  s.p[0].stage=stage;s.p[0].sweep=.78
  for(const [i,p] of s.p.entries()){
    const v=i?chaseSpeed:bossSpeed
    Object.assign(p,{x:i?2:0,y:1810,z:i?range:0,speed:v,vx:0,vy:0,vz:-v,yaw:0,pitch:.035,
      bank:0,rollVelocity:0,pitchVelocity:0,yawVelocity:0,alpha:.035,beta:0,surge:1})
  }
  return s
}

test('R8 · 眼镜蛇以失速减速诱使直追者冲前，恢复后真正开火命中，损毁矢量喷口则禁止',async()=>{
  for(const stage of [2,3]){
    const config=await cfg(),s=setup(config,320,164,203,stage),[a,b]=s.p
    let peak=0,minimum=Infinity,crossed=0,hit=0,started=0
    while(!s.winner&&s.tick<390){
      const {x,y,z}=a
      engine.stepRaid(s,[undefined,straight])
      if(s.events.some(e=>e.detail==='眼镜蛇反咬'))started=s.tick
      assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<5,'位移超出当前速度')
      peak=Math.max(peak,a.alpha);minimum=Math.min(minimum,a.speed)
      if(!crossed&&b.z<a.z)crossed=s.tick
      if(!hit&&s.events.some(e=>e.type==='hit'&&e.actor===0&&e.target===1))hit=s.tick
    }
    assert.ok(started&&peak>Math.PI/2&&peak<Math.PI*.83)
    assert.ok(minimum<105&&minimum>45)
    assert.ok(crossed>started&&hit>crossed,'反咬应在超越后造成真实命中')
    const broken=setup(config,320,164,203,stage)
    broken.p[0].modules.vector.disabled=true
    for(let k=0;k<120;k++){
      engine.stepRaid(broken,[undefined,straight])
      assert.notEqual(broken.p[0].tactics.mode,13)
    }
    console.log('眼镜蛇',stage,'段，峰值迎角',Math.round(peak*180/Math.PI),'度，最低',
      Math.round(minimum),'m/s，追兵越过和反击命中在',crossed,hit,'步')
  }
})

test('R8 · 越肩霜刃前向抛出后逐步回转，命中直追者，提前横切或用诱饵可规避',async()=>{
  const config=await cfg()
  for(const mode of ['直追','横切','诱饵横切','雷达损毁']){
    const s=setup(config,625,178,212,3),a=s.p[0]
    let warning=0,launch=0,hit=0,turn=0,lured=false
    while(!s.winner&&s.tick<191){
      const t=s.tick+1
      if(mode==='雷达损毁'&&t===27)a.modules.radar.disabled=true
      const move=(mode==='横切'||mode==='诱饵横切')&&t>=36
      engine.stepRaid(s,[undefined,move?{right:1,thrust:1,flare:mode==='诱饵横切'&&t===97}:straight])
      for(const e of s.events)if(e.detail==='越肩霜刃'){
        assert.equal(e.weapon,'frost')
        if(e.type==='warning'){
          warning=s.tick
          assert.deepEqual(engine.senseRaid(s,1).warning,{kind:'frost',ticks:shoulderWarning})
        }else if(e.type==='launch')launch=s.tick
      }
      const q=s.projectiles.find(v=>v.overShoulder)
      if(q){
        assert.equal(q.special,'frost')
        if(q.born===s.tick)assert.ok(q.dz<-.3,'背部弹应继承发射时的前向速度')
        if(q.dz>0&&!turn)turn=s.tick
        assert.ok((q.arc??0)<.08)
        lured||=q.lured
      }
      if(s.contacts.some(h=>h.special==='frost'&&h.target===1&&h.power))hit=t
    }
    assert.ok(warning>0)
    if(mode==='雷达损毁'){
      assert.equal(launch,0)
      assert.equal(a.shoulder.rounds,2)
    }else{
      assert.equal(launch-warning,shoulderWarning)
      assert.ok(turn>launch+10)
      assert.equal(a.shoulder.rounds,1)
      assert.equal(hit>0,mode==='直追')
      if(mode==='诱饵横切')assert.ok(lured)
    }
    console.log(mode,'预警/发射/反向/命中',warning,launch,turn,hit)
  }
})

test('R8 · 真实自动对局的防尾追武器、矢量姿态和回放输入重演一致',async()=>{
  const config=await cfg('R8',1,7157),s=engine.createRaid(config),recorder=new engine.Recorder(config)
  const events=[]
  while(!s.winner&&s.tick<3700){
    engine.stepRaid(s);recorder.append(s);events.push(...s.events)
  }
  const movie=new engine.Projection(JSON.parse(JSON.stringify(recorder.finish(s))))
  assert.ok(movie.index())
  assert.deepEqual(movie.events,events)
  assert.deepEqual(movie.seek(s.tick).p[0].shoulder,s.p[0].shoulder)
})

// Optional, to keep the regular suite short. $env:R8_AUDIT='1' enables a
// paired six-opening comparison; all figures use time actually simulated.
if(process.env.R8_AUDIT==='1')test('R7 与 R8 同场横向操纵和特殊动作采样',async()=>{
  for(const rules of ['R7','R8']){
    const totals={rules,ticks:0,rapid:0,rapidOutsideManeuver:0,abrupt:0,cobra:0,shoulder:0}
    for(const [team,seed] of [[1,7157],[1,7116],[2,7109],[2,38206],[3,7112],[3,38200]]){
      const s=engine.createRaid(await cfg(rules,team,seed)),a=s.p[0]
      let prior=0,since=0,previous=0
      while(!s.winner&&s.tick<5400){
        engine.stepRaid(s)
        totals.ticks++
        const x=s.actions[0].cursorX??s.actions[0].right??0
        if(Math.abs(x)>.4&&Math.sign(x)!==prior){
          if(prior&&s.tick-since<=18){
            totals.rapid++
            if(!a.tactics.mode)totals.rapidOutsideManeuver++
          }
          prior=Math.sign(x);since=s.tick
        }
        if(s.tick%6===1){
          if(Math.abs(x-previous)>1.3)totals.abrupt++
          previous=x
        }
        if(s.events.some(e=>e.detail==='眼镜蛇反咬'))totals.cobra++
        if(s.events.some(e=>e.type==='launch'&&e.detail==='越肩霜刃'))totals.shoulder++
      }
    }
    console.log(JSON.stringify(totals))
  }
})

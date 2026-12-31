import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const engine=await loadEngine(await buildEngine())

test('R10 · 子系统拆件全武器平等：移除激光专属装甲门槛与气溶胶，激光与重炮均可正常累计雷达拆件伤害',()=>{
  const runGun=gun=>{
    const s=engine.createRaid({seed:2401,boss:'elite',limit:600,rules:'R10',team:[
      {jet:'falcon',gun,pack:'MMMMSSLB',missile:'standard'},
      {jet:'volt',gun:'classic',pack:'MMMMSSLB',missile:'standard'}
    ]})
    s.p[2].life=0
    let sawAerosol=false
    for(let k=0;k<70&&s.winner===null;k++){
      Object.assign(s.p[0],{x:0,y:2400,z:0,vx:0,vy:0,vz:0,speed:180,yaw:0,pitch:0,bank:0,spin:0,clouded:false})
      Object.assign(s.p[1],{x:0,y:2400,z:-210,vx:0,vy:0,vz:0,speed:180,clouded:false,overheat:0,heat:0})
      const dx=-s.p[1].x,dy=.2,dz=-8.5-s.p[1].z
      Object.assign(s.p[1],{yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),bank:0,spin:0})
      engine.stepRaid(s,[undefined,{right:0,up:0,thrust:.5,fire:k>=2},{thrust:.5}])
      if(s.events.some(e=>e.type==='burst'&&e.weapon==='aerosol')||s.p[0].aerosol)sawAerosol=true
    }
    return {damage:s.p[0].modules.radar.damage,sawAerosol}
  }
  const laserRes=runGun('laser')
  const heavyRes=runGun('heavy')
  assert.equal(laserRes.sawAerosol,false,'R10 不应再触发任何抗激光气溶胶烟幕')
  assert.equal(heavyRes.sawAerosol,false)
  assert.ok(laserRes.damage>2&&heavyRes.damage>8,`激光与重炮均应正常累计拆件伤害：laser=${laserRes.damage}, heavy=${heavyRes.damage}`)
})

test('R10 · 定向热诱饵判别：同向来弹被诱偏，90° 侧翼交叉导弹免疫欺骗',()=>{
  const s=engine.createRaid({seed:2401,boss:'elite',limit:1200,rules:'R10',team:[
    {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
    {jet:'volt',gun:'classic',pack:'MMMMSSLB',missile:'standard'}
  ]})
  Object.assign(s.p[0],{x:0,y:2500,z:0,vx:0,vy:0,vz:-180,speed:180,yaw:0,pitch:0,bank:0,spin:0,flares:4,flareCD:0})
  // 在不同方向构造两枚已进入制导期的来袭导弹（1 号机正后方来弹，2 号机 +X 90° 侧翼来弹）
  s.projectiles.push(
    {id:9001,owner:1,target:0,card:'standard',beat:1,kind:'chaser',lane:0,born:-25,
      x:0,y:2500,z:700,dx:0,dy:0,dz:-1,remaining:200,pace:16,power:40,lured:false,closest:700,steered:false},
    {id:9002,owner:2,target:0,card:'standard',beat:1,kind:'chaser',lane:0,born:-25,
      x:900,y:2500,z:0,dx:-1,dy:0,dz:0,remaining:200,pace:16,power:40,lured:false,closest:900,steered:false}
  )
  // 余烬抛洒诱饵（仅针对更近更紧迫的正后方 9001 来弹定向）
  for(let k=0;k<6;k++){
    engine.stepRaid(s,[{thrust:.6,flare:k===0},{thrust:.6},{thrust:.6}])
  }
  const mSame=s.projectiles.find(q=>q.id===9001)
  const mCross=s.projectiles.find(q=>q.id===9002)
  assert.ok(mSame&&mCross)
  assert.equal(mSame.lured,true,'同方向来弹应被诱饵欺骗')
  assert.equal(mCross.lured,false,'90° 侧翼交叉导弹不应被同向诱饵欺骗')
})

test('R10 · 纯行为交叉破招与蓄力协同打断（全武器平等按有效伤害累计打断）',()=>{
  // A. 同向单线追尾允许眼镜蛇，90° 交叉封锁禁止眼镜蛇
  const testCobra=crossfire=>{
    const s=engine.createRaid({seed:2401,boss:'elite',limit:1200,rules:'R10',team:[
      {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
      {jet:'volt',gun:'classic',pack:'MMMMSSLB',missile:'standard'}
    ]})
    s.phase.index=1;s.p[0].stage=2;s.p[0].sweep=.55
    for(const [id,p] of s.p.entries()){
      if(id===0)Object.assign(p,{x:0,y:1800,z:0,speed:180,vx:0,vy:0,vz:-180,yaw:0,pitch:.03,bank:0,rollVelocity:0,pitchVelocity:0,yawVelocity:0,alpha:.03,beta:0,surge:1,clouded:false})
      else if(id===1)Object.assign(p,{x:0,y:1800,z:350,speed:180,vx:0,vy:0,vz:-180,yaw:0,pitch:.03,bank:0,clouded:false})
      else Object.assign(p,{x:crossfire?520:25,y:1800,z:crossfire?0:480,speed:180,vx:crossfire?-180:0,vy:0,vz:crossfire?0:-180,yaw:crossfire?Math.PI/2:0,pitch:.03,bank:0,clouded:false})
    }
    s.p[0].powerUnit.ready=400
    let cobras=0
    for(let k=0;k<120;k++){
      engine.stepRaid(s,[undefined,{thrust:.42},{thrust:.42}])
      if(s.events.some(e=>e.type==='maneuver'&&e.detail==='眼镜蛇反咬'))cobras++
    }
    return cobras
  }
  assert.ok(testCobra(false)>=1,'同线堆叠追尾时余烬应拉出眼镜蛇反咬')
  assert.equal(testCobra(true),0,'90° 交叉压制下应锁死眼镜蛇反咬')

  // B. 蓄力打断：侧翼激光与重炮集火均应按有效压制累计打断贯星与赤潮蓄力
  for(const kind of ['lance','salvo']){
    for(const gun of ['laser','heavy']){
      const s=engine.createRaid({seed:2401,boss:'elite',limit:1200,rules:'R10',team:[
        {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
        {jet:'volt',gun,pack:'MMMMSSLB',missile:'standard'}
      ]})
      let interrupted=false
      for(let k=0;k<80&&!interrupted;k++){
        Object.assign(s.p[0],{x:0,y:2500,z:0,vx:0,vy:0,vz:0,speed:180,yaw:0,pitch:0,bank:0,spin:0,clouded:false,stage:3})
        s.p[0].arsenal??={
          kind,age:10,charge:95,duration:30,target:1,side:1,fired:0,
          origin:[0,2500,0],end:[0,2500,-1200],aim:[0,2500,-800],axis:[1,0,0],velocity:[0,0,0]
        }
        Object.assign(s.p[1],{x:0,y:2500,z:-800,vx:0,vy:0,vz:0,speed:180,yaw:Math.PI,pitch:0,bank:0,spin:0,clouded:false})
        Object.assign(s.p[2],{x:25,y:2500,z:-140,vx:0,vy:0,vz:0,speed:180,clouded:false,overheat:0,heat:0})
        const dx=-s.p[2].x,dy=.2,dz=-9.5-s.p[2].z
        Object.assign(s.p[2],{yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),bank:0,spin:0})
        engine.stepRaid(s,[undefined,{thrust:.6},{thrust:.6,fire:k>=2}])
        if(s.events.some(e=>e.type==='burst'&&e.weapon==='interrupt'&&e.actor===2)){
          interrupted=true
          assert.equal(s.p[0].arsenal,undefined)
          assert.ok(s.p[0].vent>0)
        }
      }
      assert.equal(interrupted,true,`${kind} / ${gun} 侧翼持续集火应能打断蓄力`)
    }
  }
})

test('R10 · 拆件 36 ticks 失稳与含 flareDir 的 AA-R10 录像逐帧一致',async()=>{
  const s=engine.createRaid({seed:2401,boss:'ace',limit:1200,rules:'R10',team:[
    {jet:'falcon',gun:'heavy',pack:'MMMMSSLB',missile:'standard'},
    {jet:'volt',gun:'heavy',pack:'MMMMSSLB',missile:'standard'}
  ]})
  s.p[0].modules.radar.damage=44
  let modBroken=false,stunTick=-1
  for(let k=0;k<30&&s.winner===null;k++){
    const b=s.p[0]
    Object.assign(b,{x:0,y:2500,z:0,vx:0,vy:0,vz:0,speed:180,yaw:0,pitch:0,bank:0,spin:0,clouded:false})
    Object.assign(s.p[1],{x:25,y:2500,z:-140,vx:0,vy:0,vz:0,speed:180,clouded:false})
    const dx=b.x-s.p[1].x,dy=b.y+.2-s.p[1].y,dz=b.z-9.5-s.p[1].z
    Object.assign(s.p[1],{yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),bank:0,spin:0})
    const cmdBoss=modBroken?{thrust:.6,fire:true,missile:true,vector:13}:undefined
    engine.stepRaid(s,[cmdBoss,{thrust:.6,fire:k>=2&&!modBroken},{thrust:.6}])
    if(s.events.some(e=>e.type==='module'&&e.weapon==='radar')){
      modBroken=true;stunTick=s.tick
      assert.equal(s.p[0].modules.radar.disabled,true)
      assert.ok(s.p[0].moduleStun>=35)
    }else if(modBroken&&s.tick-stunTick<15){
      assert.equal(s.actions[0].fire,false)
      assert.equal(s.actions[0].vector,0)
    }
  }
  assert.equal(modBroken,true)

  const {config:c}=await settings(['--rules','R10','--boss','elite','--team','2','--seed','87161'])
  const sReal=engine.createRaid(c)
  sReal.p[0].flareDir=[0,0,1]
  const sFresh=engine.createRaid(c)
  const rec=new engine.Recorder(sFresh.config)
  for(let k=0;k<360&&sFresh.winner===null;k++){
    engine.stepRaid(sFresh,[])
    rec.append(sFresh)
  }
  const tape=rec.finish(sFresh)
  const proj=new engine.Projection(tape)
  assert.ok(proj.index())
  assert.deepEqual(proj.state.p[0].flareDir,sFresh.p[0].flareDir)
})

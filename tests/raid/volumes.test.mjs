import assert from 'node:assert/strict'
import test from 'node:test'
import {Quaternion,Vector3 as V} from 'three'
import {box,cast,cell,compile,applyModule} from '../../src/raid/volumes.ts'
import {advancePhase,friendly,objectives} from '../../src/raid/mission.ts'
import {trace,interceptorShape,hitRadius} from '../../src/raid/hitProfile.ts'
import {muzzle} from '../../src/gunMount.ts'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const pose=(x=0,y=0,z=0,q=new Quaternion())=>({x,y,z,inverse:q.clone().invert()})
const zero=pose()
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)

test('通用碰撞体 · 树节点跨越大尺度部件，最近表面优先，空隙不会挡弹',()=>{
  const cells=[box('rear',[180,0,14],[6,4,2]),box('front',[180,0,-3],[6,4,2]),
    box('nose',[0,0,-10],[10,10,10]),box('left',[-180,0,0],[6,4,2]),box('keel',[0,-9,0],[4,4,10])]
  for(const order of [cells,cells.slice().reverse()]){
    const shape=compile(order)
    assert.ok(shape.radius>180)
    const ray=(x,a,b,pad=0)=>cast(shape,new V(x,0,a),new V(x,0,b),zero,zero,pad)
    const hit=ray(180,-20,20)
    assert.equal(hit.part,'front');near(hit.time,.4);near(hit.point.z,-4)
    assert.equal(ray(180,20,-20).part,'rear')
    assert.equal(ray(90,-20,20).part,undefined)
    assert.equal(ray(180,-3,20).time,0)
    assert.equal(ray(183.04,-20,20).part,undefined)
    assert.equal(ray(183.04,-20,20,.05).part,'front')
  }
  assert.throws(()=>compile([]))
  assert.throws(()=>box('bad',[0,0,0],[1,0,1]))
  assert.throws(()=>cell('bad',[new V(),new V()],[]))
})

test('通用碰撞体 · 旋转局部坐标与移动薄板，两端都在外部也能命中',()=>{
  const q=new Quaternion().setFromAxisAngle(new V(0,1,0),Math.PI/2)
  const panel=compile([box('plate',[0,0,0],[.02,8,12])])
  const moving=cast(panel,new V(),new V(),pose(-10),pose(10))
  assert.equal(moving.part,'plate');near(moving.time,.4995);near(moving.point.x,.01)
  const local=pose(110,500,-440,q)
  const hit=cast(panel,new V(110,500,-450),new V(110,500,-430),local,local)
  assert.equal(hit.part,'plate');near(hit.time,moving.time);near(hit.point.x,.01)
  const rotated=compile([box('mounted',[0,0,0],[.02,8,12],q)])
  near(cast(rotated,new V(0,0,-10),new V(0,0,10),zero,zero).time,moving.time)
})

test('折锋三维剖面 · 机鼻、两侧翼尖、空隙、发动机与垂尾分区',()=>{
  const xf={aceMark:2,jet:'raven'}
  assert.equal(hitRadius(xf),interceptorShape.radius)
  const through=(x,z)=>trace(xf,new V(x,12,z),new V(x,-12,z),zero,zero,0)
  for(const side of [-1,1]){
    const wing=through(side*9.3,4)
    assert.equal(wing.hit,'wing');assert.equal(wing.side,side)
    assert.equal(through(side*4,8.5).hit,'tail')
    assert.equal(through(side*9.3,1).hit,undefined)
  }
  assert.equal(through(0,8.5).powerBay,true)
  assert.equal(through(0,-8).powerBay,false)
  assert.equal(through(0,-8).hit,'body')
})

test('通用模块 · 装甲抵扣、独立累计、超过容量的伤害不重复结算',()=>{
  const spec={capacity:12,armor:3},first={damage:0,disabled:false},second={...first}
  assert.equal(applyModule(spec,first,2),0)
  assert.equal(applyModule(spec,first,8),5)
  assert.deepEqual(first,{damage:5,disabled:false})
  assert.equal(applyModule(spec,first,100),7)
  assert.deepEqual(first,{damage:12,disabled:true})
  assert.equal(applyModule(spec,first,100),0)
  assert.deepEqual(second,{damage:0,disabled:false})
})

test('通用阶段与任务 · 按顺序进入，等待时间从上一阶段计算，守住或全灭均有判定',()=>{
  const clock={index:0,since:0},rules=[{name:'start',minTicks:0,enter:()=>true},
    {name:'break',minTicks:4,enter:v=>v.damage>0},{name:'end',minTicks:2,enter:v=>v.ready}]
  const tick=(n,damage=1)=>advancePhase(clock,rules,n,{damage,ready:true})
  assert.equal(tick(3),undefined);assert.equal(tick(5,0),undefined)
  assert.equal(tick(6),'break');assert.equal(tick(7),undefined)
  assert.equal(tick(8),'end');assert.equal(tick(9),undefined)
  assert.deepEqual(clock,{index:2,since:8})
  const raid={sides:[9,7,7,9]}
  assert.ok(friendly(raid,0,3));assert.ok(friendly(raid,1,2));assert.ok(!friendly(raid,1,3))
  for(const expired of [false,true]){
    const winner=(...ids)=>objectives(new Set(ids),7,9,expired)
    assert.equal(winner(7,9),expired?9:null)
    assert.equal(winner(7),7);assert.equal(winner(9),9);assert.equal(winner(),-1)
  }
})

const {createRaid,stepRaid}=await loadEngine(await buildEngine())
const {config}=await settings(['--team','1','--rules','R2','--kit1','falcon:laser:FFBB----'])
function setup(rules='R2'){
  const s=createRaid({...config,rules})
  for(const [i,p] of s.p.entries())Object.assign(p,{x:i*300,y:1500,z:i*700,vx:0,vy:0,vz:-185,
    speed:185,bank:0,pitch:0,yaw:0})
  return s
}

test('R2 弹丸穿越真实部位，三个模块分别只报告一次失效',()=>{
  for(const [x,z,key] of [[0,-24,'radar'],[0,24,'vector'],[4,24,'control']]){
    const s=setup(),a=s.p[0],events=[]
    for(let i=0;i<2;i++){
      s.projectiles.push({id:i,owner:1,target:0,x,y:a.y+(x ? .24 : 0),z:a.z+z,
        dx:0,dy:0,dz:-Math.sign(z),power:60,pace:26,remaining:100,kind:'bolt',gun:'classic',
        lane:-1,born:s.tick,closest:45})
      stepRaid(s,[{},{}])
      events.push(...s.events.filter(e=>e.type==='module'))
    }
    assert.deepEqual(events.map(e=>e.weapon),[key])
    assert.deepEqual(Object.keys(a.modules).filter(k=>a.modules[k].disabled),[key])
  }
})

test('R2 接入 · 激光能打到独立翼尖，机体相撞使用新机鼻，R1 仍走原剖面',()=>{
  for(const rules of ['R1','R2']){
    const s=setup(rules),a=s.p[1],origin=muzzle(a,-1,'laser')
    a.x+=9.3-origin.x;a.y+=1500.42-origin.y;a.z=150
    stepRaid(s,[{},{fire:true}])
    assert.equal(a.laserBeam.hit,rules==='R2')
    if(rules==='R2')assert.equal(s.contacts[0].part,'starboard')
    const t=setup(rules)
    Object.assign(t.p[1],{x:0,y:1499.92,z:-30,vz:185,yaw:Math.PI})
    const init=t.p[0].life
    stepRaid(t,[{},{}])
    assert.equal(t.p[0].life<init,rules==='R2')
  }
})

test('R2 星弦按真实射手的视线衰减，不继承折锋与另一架飞机间的云层',async()=>{
  const {config}=await settings(['--rules','R2','--team','2','--kit2','falcon:laser:FFBB----'])
  function dose(target){
    const s=createRaid(config),wing=s.p[2]
    for(const [i,a] of s.p.entries())Object.assign(a,{x:-3500,y:1500,z:[-3200,1600,-3050][i],
      vx:0,vy:0,vz:-185,speed:185,pitch:0,yaw:0,bank:0})
    wing.x+=s.p[0].x-muzzle(wing,-1,'laser').x
    // Between decisions, control which of the two planes the boss tracks.
    s.tick=1;s.target[0]=target
    stepRaid(s,[{},{},{fire:true}])
    assert.equal(s.tracks[1].clouded,true)
    assert.equal(s.tracks[2].clouded,false)
    assert.equal(s.p[0].clouded,target===1)
    assert.ok(wing.laserBeam.hit&&wing.laserDose>0)
    return wing.laserDose
  }
  near(dose(1),dose(2))
})

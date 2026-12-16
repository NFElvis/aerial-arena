import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EDGE,HZ,clone,step} from '../src/core.ts'
import {boundaryLabel,boundaryState,drawBoundaryChart} from '../src/boundary.ts'
import {BoundaryFence} from '../src/boundaryFence.ts'
import {flightRoute,flyTour} from '../src/tour.ts'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`)
const direct=(meters,v=250)=>boundaryState({x:0,z:meters-EDGE,vx:0,vz:-v})

test('直飞预警按水平速度给出十秒、四秒和最后一秒，垂直速度不提前触发',()=>{
  for(const v of [125,250,1000/3.6,380]){
    assert.equal(direct(10*v+1,v).approaching,false)
    assert.equal(direct(10*v-.01,v).approaching,true)
    assert.equal(direct(4*v+1,v).urgent,false)
    assert.equal(direct(4*v-.01,v).urgent,true)
  }
  assert.equal(boundaryLabel(direct(2500)),'前方边界  2.50 公里  ·  约 10 秒')
  assert.equal(direct(1000).urgent,true)
  assert.match(boundaryLabel(direct(217)),/217 米  ·  不足 1 秒/)
  assert.equal(direct(0).outside,false)
  assert.equal(direct(0).seconds,0)
  assert.equal(direct(900).turn,0)
  assert.equal(boundaryLabel(boundaryState({x:0,z:-6850,vx:0,vz:0,vy:340})),'')
  assert.equal(direct(EDGE).opacity,0)
})

test('斜穿、切线和各方位的预报都落在同一个七公里圆周上，转回时撤销预警',()=>{
  for(const inset of [30,600,2450])for(const deg of [0,30,75,90]){
    for(const angle of [0,.42,1.57,3.4,5.7])for(const sign of [-1,1]){
      const heading=angle+sign*deg*Math.PI/180
      const a={x:(EDGE-inset)*Math.cos(angle),z:(EDGE-inset)*Math.sin(angle),
        vx:300*Math.cos(heading),vz:300*Math.sin(heading)}
      const b=boundaryState(a)
      close(Math.hypot(a.x+a.vx*b.seconds,a.z+a.vz*b.seconds),EDGE)
      close(b.distance,b.seconds*300)
      assert.ok(b.distance>=inset-1e-6)
      if(b.approaching&&deg>0)assert.equal(b.turn,sign)
    }
  }
  assert.equal(boundaryLabel(direct(150,-200)),'')
  const grazing=boundaryState({x:EDGE-5,z:0,vx:-3,vz:300})
  assert.ok(grazing.inbound&&grazing.urgent)
  close(Math.hypot(EDGE-5-3*grazing.seconds,300*grazing.seconds),EDGE)
  assert.equal(boundaryLabel(direct(-120,-200)),'界外  120 米')
  assert.equal(direct(-120,-200).inbound,true)
  assert.equal(direct(-120,200).inbound,false)
})

test('小地图随朝向旋转，朝西时正西边线和预报交点都在正上方',()=>{
  const a={x:1600-EDGE,z:0,yaw:Math.PI/2,vx:-250,vz:0}
  const arcs=[],lines=[]
  let rotation=0
  const project=(x,y)=>[x*Math.cos(rotation)-y*Math.sin(rotation),x*Math.sin(rotation)+y*Math.cos(rotation)]
  const g={save(){},restore(){},translate(){},rotate(angle){rotation+=angle},clip(){},
    beginPath(){},rect(){},fill(){},stroke(){},fillRect(){},strokeRect(){},moveTo(){},setLineDash(){},
    arc(x,y,r){arcs.push([...project(x,y),r])},lineTo(x,y){lines.push(project(x,y))}}
  drawBoundaryChart(g,a,boundaryState(a),0,0,66,3300,'#fff')
  const [cx,cy,r]=arcs.at(-1)
  close(cx,0);close(cy-r,-32)
  close(lines[0][0],0);close(lines[0][1],-32)
})

test('飞行标线与边界同半径，近处保留遮挡，离开和隐藏界面时消失',()=>{
  const guide=new BoundaryFence()
  const a={x:0,z:-5600,vx:0,vz:-245,y:1100}
  guide.update(a,true)
  assert.ok(guide.visible&&guide.material.depthTest&&!guide.material.depthWrite)
  assert.equal(guide.position.y,a.y)
  assert.equal(guide.geometry.parameters.radiusTop,EDGE)
  assert.equal(guide.geometry.parameters.radiusBottom,EDGE)
  guide.update(a,false)
  assert.equal(guide.visible,false)
  guide.update({...a,z:0},true)
  assert.equal(guide.visible,false)
  guide.geometry.dispose();guide.material.dispose()
})

const {frames,chapters}=flyTour(flightRoute('boundary'),{})
test('隼影试飞从正常飞行进入预警、转向、越界与回场，跳转回放不改变读数',()=>{
  const [notice,turn,out,inside]=chapters
  const state=t=>boundaryState(frames[t].p[0])
  assert.ok(notice>0&&notice<turn&&turn<out&&out<inside)
  assert.ok(!state(notice-1).approaching&&state(notice).approaching)
  assert.ok(!state(turn-1).urgent&&state(turn).urgent)
  assert.ok(!state(out-1).outside&&state(out).outside)
  assert.ok(state(inside-1).outside&&!state(inside).outside)
  assert.ok(frames.slice(out,inside).some(f=>f.p[0].returnTurn))
  assert.ok(!frames.some(f=>f.p[0].returnDive||f.p[0].respawned))
  const snap=clone(frames[turn]),before=state(turn)
  assert.equal(boundaryLabel(state(inside)),'')
  assert.deepEqual(state(turn),before)
  assert.deepEqual(frames[turn],snap)
})

test('同帧接管隼影，预警时两侧都有余量，临界时朝建议方向仍能留在场内',()=>{
  const [notice,turn]=chapters
  const fly=(at,right)=>{
    const s=clone(frames[at])
    let room=Infinity
    for(let i=0;i<10*HZ;i++){
      step(s,[{lever:1,right},{}])
      room=Math.min(room,boundaryState(s.p[0]).clearance)
    }
    return room
  }
  const suggested=boundaryState(frames[turn].p[0]).turn
  assert.equal(suggested,-1)
  assert.ok(fly(notice,suggested)>1000&&fly(notice,-suggested)>1000)
  assert.ok(fly(turn,suggested)>300)
  assert.ok(fly(turn,-suggested)<0)
})

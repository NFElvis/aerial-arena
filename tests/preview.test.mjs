import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {create,clone,step,position,openView,HZ} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {gunIds} from '../src/catalog.ts'
import {exhibition} from '../src/exhibition.ts'
import {chase} from '../src/chase.ts'
import {leadCue,previewFrame} from '../src/lead.ts'
import {travel} from '../src/projectiles.ts'
import {crossing} from '../src/terrain.ts'
import {passMix} from '../src/sound.ts'

function pair(gun='classic'){
  const s=create(false,17,{blue:{gun}})
  Object.assign(s.p[0],{x:0,y:1620,z:600,yaw:0})
  Object.assign(s.p[1],{x:0,y:1620,z:80,yaw:0})
  return s
}
function view(s,mode=0){
  const c=new PerspectiveCamera(55,16/9,.35,48000)
  chase(c,s.p[0],s.tick/HZ,1,false,mode!==0,mode===6)
  c.updateProjectionMatrix();c.updateMatrixWorld()
  return {width:1280,height:720,glance:false,project(p){
    const q=p.project(c)
    return {x:(1+q.x)*640,y:(1-q.y)*360,back:q.z>1}
  }}
}

test('五种机炮的绿框随横穿和升降方向移动，纵向飞行时回到十字附近',()=>{
  for(const gun of gunIds)for(const side of [-1,1]){
    const s=pair(gun),[a,b]=s.p
    const leadX=520/travel[gun]*185/HZ
    Object.assign(b,{x:-leadX*side,yaw:-Math.PI/2*side})
    step(s,[{},{}])
    const keep=clone(s)
    const scale=26/travel[gun]
    for(const mode of [0,3,6]){
      const v=view(s,mode),cue=leadCue(a,b,v,mode,false)
      assert.ok(cue)
      assert.ok((cue.mark.x-cue.target.x)*side>46*scale)
      assert.ok(Math.abs(cue.mark.x-640)<26)
    }
    assert.deepEqual(s,keep)
    Object.assign(b,{x:0,vx:0,vy:0})
    const v=view(s),centered=leadCue(a,b,v,0,false)
    assert.ok(Math.abs(centered.mark.x-640)<3)
    b.vy=side*115
    const cue=leadCue(a,b,v,0,false)
    assert.ok((centered.mark.y-cue.mark.y)*side>26*scale)
  }
})

test('画面外、遮挡、射程外、已出局、俯视和环视均隐藏预瞄框',()=>{
  const s=pair(),[a,b]=s.p,v=view(s)
  assert.ok(leadCue(a,b,v,0,true))
  for(const mode of [1,2,4,5])assert.equal(leadCue(a,b,v,mode,true),undefined)
  assert.equal(leadCue(a,b,{...v,glance:true},0,false),undefined)
  for(const patch of [{z:-2000},{z:850},{life:0},{x:760},{y:850}])
    assert.equal(leadCue(a,{...b,...patch},v,0,false),undefined)
  Object.assign(a,{z:crossing.z+200,y:crossing.deck})
  Object.assign(b,{z:crossing.z-200,y:crossing.deck})
  assert.ok(!openView(a,b))
  assert.equal(previewFrame(a,b),undefined)
  a.y=b.y=crossing.deck+110
  assert.ok(openView(a,b)&&previewFrame(a,b))
})

test('分享的预瞄演示帧无须读取之后的比赛，预瞄位置和目标明显分开',()=>{
  const frames=exhibition(1237)
  const minSep=Math.floor(54*26/travel.classic)-4
  const hit=frames.map(f=>{
    const s=clone(f),c=leadCue(...s.p,view(s),0,true)
    return c&&Math.abs(c.target.x-c.mark.x)>minSep&&c.mark.y>180&&c.mark.y<360?c:undefined
  }).find(Boolean)
  assert.ok(hit&&Math.abs(hit.target.x-hit.mark.x)>minSep)
  assert.ok(hit.mark.y>180&&hit.mark.y<360)
})

test('逐帧运动不跨格跳变，预瞄估算不改写飞机或弹体状态',()=>{
  const s=pair(),[a,b]=s.p
  b.vx=180
  let prev=previewFrame(a,b)
  for(let k=1;k<420;k++){
    b.z=80+k*.1
    const next=previewFrame(a,b)
    assert.ok(next.distanceTo(prev)<.11)
    prev=next
  }
  assert.deepEqual(s.projectiles,[])
})

test('滚转逐步建立，松开后短暂保留，五种机型都能再次平稳接管',()=>{
  const angle=[]
  for(const jet of jetIds){
    const s=create(true,6,{blue:{jet}}),a=s.p[0]
    step(s,[{bankKey:1},{}])
    const start=a.rollInput
    for(let k=0;k<12;k++)step(s,[{bankKey:1},{}])
    angle.push(a.bank)
    const peak=a.rollInput
    step(s,[{},{}])
    assert.ok(start>0&&start<.6&&peak>start&&a.rollInput>0&&a.rollInput<peak)
    assert.ok(a.rollHold>0)
    for(let k=0;k<80;k++)step(s,[{},{}])
    assert.equal(a.rollInput,0);assert.equal(a.rollHold,0)
    assert.ok(Math.abs(a.bank)<.02)
  }
  assert.ok(Math.max(...angle)-Math.min(...angle)>.08)
})

test('模拟接触映射到对应机翼、尾翼或机身，回放重算分区损伤一致',()=>{
  for(const [x,y,part] of [[-5,.16,'port'],[5,.16,'starboard'],[2.6,2.4,'tail'],[0,0,'engine']]){
    const s=pair(),b=s.p[1]
    step(s,[{fire:true},{}])
    Object.assign(s.projectiles[0],{x,y:b.y+y,z:b.z+15})
    const again=clone(s)
    step(s,[{},{}]);step(again,[{},{}])
    assert.deepEqual(s,again)
    assert.equal(b.hitPart,part);assert.equal(b.life,98);assert.equal(s.contacts[0].side,x<0?-1:1)
    for(const key of ['port','starboard','tail','engine'])assert.equal(b[key]>0,key===part)
    assert.equal(b.wing,b.port+b.starboard)
  }
})

test('局部损伤只影响对应一侧的倾斜趋势，尾翼损伤会影响手动俯仰',()=>{
  const s=pair(),left=clone(s),right=clone(s),tail=clone(s)
  Object.assign(left.p[0],{wing:.8,port:.8});Object.assign(right.p[0],{wing:.8,starboard:.8})
  tail.p[0].tail=.75
  for(let j=0;j<34;j++){
    for(const state of [left,right])step(state,[{},{}])
    for(const state of [tail,s])step(state,[{up:1,bodyAxes:true},{}])
  }
  assert.ok(left.p[0].bank*right.p[0].bank<0)
  assert.ok(Math.abs(left.p[0].bank+right.p[0].bank)<1e-6)
  assert.ok(s.p[0].pitch>tail.p[0].pitch+.035)
})

test('擦身声只来自当前画面附近的对方物件，切换观察方向和回放不残留',()=>{
  const s=pair(),b=s.p[1]
  assert.equal(passMix(s,1).volume,0)
  step(s,[{fire:true},{}]);assert.equal(passMix(s,1).volume,0)
  const p=s.projectiles[0]
  Object.assign(p,position(b));p.x+=24
  const right=passMix(s,1)
  assert.ok(right.volume>0&&right.pan>0)
  assert.equal(passMix(s,0).volume,0)
  p.x-=48
  const left=passMix(s,1)
  assert.equal(left.pan,-right.pan);assert.equal(left.volume,right.volume)
  assert.deepEqual(passMix(clone(s),1),left)
  s.projectiles=[];assert.equal(passMix(s,1).volume,0)
})

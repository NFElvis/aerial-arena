import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import * as T from 'three'
import {box,compile} from '../../src/raid/volumes.ts'
import {registerProfile,separationRange,trace} from '../../src/raid/hitProfile.ts'
import {outcome} from '../../src/raid/mission.ts'
import {sampleZones,zoneShape,freshZones,strikeZone,remainingObjective} from '../../src/raid/zones.ts'
import {channel} from '../../src/raid/channel.ts'

test('目标任务只计算指定目标，护航者幸存不会拖延结算',()=>{
  const s={p:[{life:30},{life:20},{life:100},{life:2}],sides:[0,1,0,0],objectives:[0,3]}
  assert.equal(outcome(s,false),null)
  assert.equal(outcome(s,true).winner,'boss')
  s.p[0].life=0
  assert.equal(outcome(s,false),null)
  s.p[3].life=0
  assert.equal(outcome(s,false).winner,'team')
  s.p[1].life=0
  assert.equal(outcome(s,false).winner,'draw')
  s.p[0].life=1
  assert.equal(outcome(s,false).reason,'编队全灭')
})

test('工作台只读转换 · 分区坐标独立于装配位置，炮管转动后可导出纯数据',()=>{
  const target={}
  target.window=target
  runInNewContext(readFileSync(new URL('../../examples/boss-lab/行岳.js',import.meta.url),'utf8'),target)
  const model=target.createXingYue(T)
  const sample=yaw=>{
    model.pose({time:1,yaw,pitch:.1,recoil:0,broken:{}})
    return JSON.parse(JSON.stringify(sampleZones(model)))
  }
  const initial=sample(0)
  model.root.position.set(23,11,100)
  model.root.rotation.y=1
  const moved=sample(0)
  for(const [i,v] of initial.entries()){
    const a=new T.Vector3(...moved[i].center),b=new T.Vector3(...v.center)
    assert.ok(a.distanceTo(b)<1e-6)
  }
  const posed=sample(.7),hull=zoneShape(posed)
  assert.ok(hull.radius>0)
  assert.equal(hull.cells.length,model.boxes.length)
  assert.ok(new Set(hull.cells.map(c=>c.part)).size>=10)
})

test('载具分区只把关键部位计入进度，装甲、过量伤害和重放互相独立',()=>{
  const spec={deck:{capacity:30},power:{capacity:26,armor:4,critical:true}}
  const a=freshZones(spec),b=structuredClone(a)
  assert.deepEqual(strikeZone(spec,a,'deck',45),{damage:30,disabledNow:true,objectiveDamage:0})
  assert.equal(remainingObjective(spec,a),26)
  assert.equal(strikeZone(spec,a,'power',14).objectiveDamage,10)
  assert.equal(strikeZone(spec,a,'power',90).objectiveDamage,16)
  assert.equal(strikeZone(spec,a,'power',90).disabledNow,false)
  assert.equal(remainingObjective(spec,a),0)
  assert.equal(remainingObjective(spec,b),26)
})

test('接触距离随模型尺寸变动，翼外 180 米可命中，普通战机维持旧筛选',()=>{
  const s={jet:'raven',profile:'test-shape',speed:230}
  registerProfile(s.profile,compile([box('starboard',[180,0,0],[12,.7,8])]))
  const small={jet:'falcon',speed:210}
  assert.ok(separationRange(s,small,true)>180)
  assert.ok(separationRange(s,small,false)>180)
  assert.equal(separationRange(small,small,true),48)
  assert.equal(separationRange(small,small,false),27)
  const pose={x:0,y:0,z:0,inverse:new T.Quaternion()}
  assert.equal(trace(structuredClone(s),new T.Vector3(180,3,0),new T.Vector3(180,-5,0),pose,pose,0).hit,'wing')
})

test('战场频道按事件抢占与胜负收尾，倒回同一刻不重复喊话',()=>{
  const s={phase:{index:0},tick:1,p:[{life:55},{life:100},{life:2}],events:[],config:{limit:9000}}
  channel(s);assert.equal(s.radio.cue,'contact')
  s.tick=750;s.events=[{type:'phase',value:2}];channel(s)
  assert.equal(s.radio.cue,'cross')
  const last=structuredClone(s)
  s.tick++;channel(s)
  assert.deepEqual(s.radio,last.radio)
  for(const [winner,cue] of [['team','win'],['boss','timeout'],['draw','draw']]){
    const result={...structuredClone(last),winner}
    channel(result);assert.equal(result.radio.cue,cue)
  }
  s.winner='boss';s.p[1].life=s.p[2].life=0
  channel(s);assert.equal(s.radio.cue,'fail')
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BRAIN,EDGE,HZ,bot,clone,create,openView,relative,sense,step} from '../src/core.ts'
import {aboveSkyline,ground,obstacle,skyline} from '../src/terrain.ts'
import {buildings} from '../src/regions.ts'
import {inSight,lastContact,memorySeconds,recordSight,sightRange} from '../src/sight.ts'
import {followVisible} from '../src/controls.ts'
import {defaults,legends} from '../src/bindings.ts'
import {Hud} from '../src/hud.ts'

const game=(map='coast')=>create(false,0,{map,physics:'realistic'})

test('城区和峰林的高度缓存只跳过空白区域，包含楼顶、格子边界和场外的参考路线逐项一致',()=>{
  function original(a,b,step=8){
    const city=a.map==='city',low=!city||Math.min(a.y,b.y)<780
    const n=low?Math.max(15,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/(city?step:15))):15
    for(let j=1;j<n;j++){
      const f=j/n,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f,y=a.y+(b.y-a.y)*f
      if(ground(x,z,a.map)>y||low&&obstacle(x,y,z,a.map))return false
    }
    return true
  }
  let seed=731
  const sample=radius=>radius*((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1)
  for(const map of ['pillars','city']){
    const cells=skyline(map)
    assert.equal(skyline(map),cells)
    for(let i=0;i<1300;i++){
      const a={map,x:sample(3400),z:sample(5400),y:Math.abs(sample(2400))}
      const b={map,x:i%7?sample(5100):128*(i%177-88),z:sample(8200),y:Math.abs(sample(2100))}
      const visible=openView(a,b),sampled=original(a,b)
      if(map==='city'){
        assert.equal(visible,openView(b,a),'双向视线 #'+i)
        // A narrow wall or aerial can fit between legacy samples. For
        // disagreements require corroboration by dense independent checks.
        if(visible!==sampled){
          assert.equal(visible,false,'不可漏判旧版能检出的遮挡 #'+i)
          assert.equal(original(a,b,.035),false,'窄轮廓参考路线 #'+i)
        }
      }else assert.equal(visible,sampled,map+' #'+i)
    }
    assert.equal(aboveSkyline(cells,12500,3500,0),false)
  }
  const city=skyline('city')
  for(const b of buildings())for(const sign of [-1,1]){
    const x=b.x+sign*(b.w/2+4.99),z=b.z+sign*(b.d/2+4.99)
    assert.equal(aboveSkyline(city,x,b.h+4.99,z),false)
  }
  // The coast now skips empty cells too, but never either bridge tower.
  assert.equal(aboveSkyline(skyline('coast'),470,296,-1680),false)
})
const keys=['x','y','z','vx','vy','vz','speed','bank','yaw','pitch','rockets','channel']
const hidden=(s,seat)=>{
  const o=sense(s,seat)
  assert.equal(o.visible,false)
  for(const k of keys)assert.equal(o.other[k],null,k)
  assert.deepEqual(o.observed,{arc:0,recent:0})
  assert.equal(followVisible(s.p[seat],s.p[1-seat]),undefined)
  assert.ok(!o.locked&&!o.inRange)
  return o
}

test('石峰开局两侧都没有对手坐标，换一条山后航线也不会改变任何一档电脑的选择',()=>{
  const s=game('pillars')
  assert.equal(s.sight,null)
  for(const seat of [0,1]){
    const o=hidden(s,seat)
    assert.equal(o.lastSeen,null)
    assert.deepEqual(o.target,{right:0,up:0,range:2*EDGE})
    const fork=clone(s),b=fork.p[1-seat]
    Object.assign(b,{x:b.x+32,yaw:.2,vx:150,bank:.8,turnArc:4,style:.99,lookX:1,rockets:0,port:.6})
    const altered=hidden(fork,seat)
    assert.deepEqual(altered,o)
    for(const skill of ['rookie','hunter','ace'])assert.deepEqual(bot(altered,skill),bot(o,skill))
  }
})

test('看得见也读不到对手的输入和内部记忆，外部程序修改观测不会污染比赛',()=>{
  const s=game(),before=sense(s,0)
  assert.ok(before.visible)
  for(const k of keys)assert.equal(before.other[k],s.p[1][k])
  Object.assign(s.p[1],{lookY:.5,rudder:.6,turnArc:-6,style:.7,mouseAim:true,recentTurn:-2.4})
  const o=sense(s,0)
  for(const k of ['lookY','rudder','turnArc','style','mouseAim','recentTurn'])assert.ok(!(k in o.other))
  assert.deepEqual(o,before)
  Object.assign(o.other,{x:0,life:0})
  o.observed.recent=2.7
  assert.deepEqual(sense(s,0),before)
})

test('双方在可见边缘共享同一规则，丢失后固定世界坐标，4 秒后不保留方位',()=>{
  const s=game(),[a,b]=s.p
  a.y=3600 // isolate the 8 km boundary from intervening headlands
  Object.assign(b,{x:a.x+sightRange,y:a.y,z:a.z})
  recordSight(s)
  assert.ok(inSight(a,b)&&inSight(b,a)&&sense(s,1).visible)
  assert.ok(followVisible(a,b))
  const frozen=clone(s)
  for(const tick of [1,63,memorySeconds*HZ,memorySeconds*HZ+1]){
    s.tick=tick
    a.x=-tick;b.x+=300;b.vz=32
    recordSight(s)
    for(const id of [0,1]){
      const o=hidden(s,id)
      if(tick>memorySeconds*HZ){
        assert.equal(s.sight,null)
        assert.equal(o.lastSeen,null)
        assert.equal(o.target.range,2*EDGE)
      }else{
        const {x,y,z,vx,vy,vz}=frozen.p[1-id]
        assert.deepEqual(o.lastSeen,{x,y,z,vx,vy,vz,age:tick/HZ})
        assert.deepEqual(o.target,relative(s.p[id],o.lastSeen))
        o.lastSeen.x=7
        assert.equal(lastContact(s,id).x,x)
      }
    }
  }
})

test('从连续可见的运动读出转弯，重见时不把失联期间的航向差算作转弯',()=>{
  const s=game(),b=s.p[1]
  const rotate=t=>Object.assign(b,{vx:b.speed*Math.cos(t),vz:b.speed*Math.sin(t),turnArc:-4,recentTurn:-4})
  rotate(0);recordSight(s)
  for(let i=1;i<=240;i++){s.tick=i;rotate(i*.01);recordSight(s)}
  const {arc,recent}=sense(s,0).observed
  assert.ok(Math.abs(arc-2.4)<1e-10&&recent>1.9)
  const x=b.x
  s.tick++;b.x=11900;recordSight(s)
  hidden(s,0)
  const fork=clone(s)
  fork.sight.p[1].recent=817
  assert.equal(s.sight.p[1].recent,recent)
  s.tick++;rotate(4.9);b.x=x;recordSight(s)
  const back=sense(s,0)
  assert.ok(back.visible&&!back.lastSeen)
  assert.equal(s.sight.since,s.tick)
  const fade=Math.exp(-2/HZ/7)
  assert.equal(back.observed.arc,arc*fade)
  assert.equal(back.observed.recent,recent*fade)
  s.tick++;b.x=11900;recordSight(s)
  s.tick+=5*HZ;b.x=x;recordSight(s)
  assert.deepEqual(sense(s,0).observed,{arc:0,recent:0})
})

test('一段石峰对局从观测快照重算，额外读视野与交换读取顺序都不影响结果',()=>{
  const s=game('pillars')
  let lost=false,found=false
  function fly(state,reversed){
    let command
    for(let i=0;i<12*HZ&&state.winner===null;i++){
      if(i%BRAIN===0){
        if(reversed){sense(state,1);sense(state,0)}
        command=[bot(sense(state,0),'hunter'),bot(sense(state,1),'ace')]
        if(!sense(state,0).visible)lost=true
        else found=true
      }
      step(state,command)
    }
  }
  const fork=clone(s)
  for(let i=0;i<3;i++){
    fly(s,false);fly(fork,true)
    assert.deepEqual(s,fork)
  }
  assert.ok(lost&&found)
})

function instruments(s,camera=0,watch=false){
  const marks=[],labels=[],gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    fillText:(...t)=>labels.push(t),arc:(...xy)=>marks.push(xy)},{get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>ctx},legends(defaults()))
  const view={width:1280,height:720,goal:null,glance:false,project:()=>({x:640,y:317,back:false})}
  hud.draw(s,view,0,camera,['你','对手'],watch,watch,false,[],false,0,false)
  return {marks,labels}
}

test('改变看不到的对手时仪表和小地图逐项相同，最后位置提示随记忆一起消失',()=>{
  const s=game(),a=clone(s),b=clone(s)
  a.tick=b.tick=HZ
  a.p[1].x=9600;b.p[1].x=-9600
  recordSight(a);recordSight(b)
  const shown=instruments(a)
  assert.deepEqual(shown,instruments(b))
  assert.ok(shown.labels.some(([t])=>t.includes('失去视野')))
  assert.ok(shown.marks.some(([, ,r])=>r===6))
  a.tick=5*HZ;recordSight(a)
  const gone=instruments(a)
  assert.ok(gone.labels.some(([t])=>t==='未发现对手'))
  assert.ok(gone.marks.length<shown.marks.length)
})

test('同框观战 · 外部镜头不把石柱后的目标重新标成可见，遮挡不混淆云和超距',()=>{
  const s=game('canyon'),[a,b]=s.p
  Object.assign(a,{x:335,y:810,z:910})
  Object.assign(b,{x:335,y:810,z:320})
  recordSight(s)
  assert.ok(inSight(a,b))
  const tags=()=>instruments(s,9,true).labels.map(([text])=>text)
  assert.ok(tags().some(t=>t.startsWith('对手 ')))
  a.y=b.y=323
  s.tick=20
  recordSight(s)
  assert.equal(inSight(a,b),false)
  const lost=tags()
  assert.ok(lost.some(t=>t.includes('地形遮挡')))
  assert.ok(!lost.some(t=>t.startsWith('对手 ')))
  a.clouded=b.clouded=true
  assert.ok(tags().some(t=>t.includes('云中视距不足')))
  b.z=-9000
  recordSight(s)
  assert.ok(!tags().some(t=>t.includes('地形遮挡')))
})

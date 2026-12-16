import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {angleNear,orbitRadius,preset,OrbitBudget,WakeBudget} from '../src/hangarCamera.ts'
import {HangarControls} from '../src/hangarControls.ts'
import {loadout,linkedDraft} from '../src/loadout.ts'
import {differences} from '../src/performancePanel.ts'
import {readout} from '../src/ratings.ts'
import {fleet,jetIds} from '../src/fleet.ts'
import {configure} from '../src/catalog.ts'

const tau=Math.PI*2
function controls(reduce=false){
  const timers=new Map(),classes=new Set()
  let serial=0,now=10000
  Object.defineProperty(globalThis,'performance',{value:{now:()=>now},configurable:true})
  globalThis.matchMedia=()=>({matches:reduce})
  globalThis.document={addEventListener(){}}
  globalThis.window={addEventListener(){},setTimeout(fn,delay){timers.set(++serial,{fn,due:now+delay});return serial},clearTimeout(id){timers.delete(id)}}
  const canvas={
    clientWidth:1000,setPointerCapture(){},classList:{contains:()=>true},
    closest:()=>({classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}})
  }
  const camera=new HangarControls(canvas,()=>{})
  const settle=(n=55,dt=16.67)=>{for(let i=0;i<n;i++)camera.update(now+=dt)}
  const idle=()=>{for(const [id,{fn,due}] of timers){timers.delete(id);now=Math.max(now,due);fn()}settle()}
  const pointer=(verb,x,y=120,pointerId=1)=>canvas['onpointer'+verb]({pointerId,button:0,clientX:x,clientY:y})
  return {camera,canvas,settle,idle,pointer,hidden:()=>classes.has('orbiting')}
}

test('机库整圈避开墙柱、门框、移动梯与吊灯，半径在接缝处连续',()=>{
  for(const tilt of [-.069,.043,.2,.286,.396]){
    for(const edit of [0,.5,1]){
      let previous=orbitRadius(0,tilt,edit)
      for(let j=0;j<=3600;j++){
        const a=j*tau/3600
        const r=orbitRadius(a,tilt,edit)
        const x=r*Math.sin(a)*Math.cos(tilt),z=r*Math.cos(a)*Math.cos(tilt),y=2.89+Math.sin(tilt)*r
        assert.ok(z>=-15.56&&z<=23.36&&Math.abs(x)<23.36)
        assert.ok(y>1.2&&y<8.68)
        assert.ok(z> -8||Math.abs(x)<20)
        assert.ok(Math.abs(r-previous)<.026)
        previous=r
      }
      assert.ok(Math.abs(previous-orbitRadius(0,tilt,edit))<1e-9)
    }
  }
})

test('大厅和整备都能连转两圈，放开后菜单恢复，复位取短弧',()=>{
  for(const edit of [false,true]){
    const {camera,settle,pointer,hidden,idle}=controls()
    camera.move(edit)
    settle()
    const initial=camera.state.angle
    pointer('down',200);pointer('move',201)
    assert.ok(!hidden(),'a click does not suppress menus')
    pointer('up',201)
    for(let i=0;i<2;i++){
      pointer('down',980);pointer('move',10);pointer('up',10)
      assert.ok(hidden())
      settle()
      assert.ok(Math.abs(camera.state.angle-initial-tau*(i+1))<.0002)
      idle()
      assert.ok(!camera.moving&&!hidden())
    }
    pointer('down',750);pointer('move',550);pointer('up',550);idle()
    const from=camera.state.angle
    camera.reset();settle()
    assert.ok(Math.abs(camera.state.angle-from)<=Math.PI)
    assert.ok(Math.abs(angleNear(camera.state.angle,preset(edit).angle)-camera.state.angle)<.0001)
  }
})

test('单击、Esc、失去窗口焦点和环视结束都能退出无界面状态',()=>{
  const {camera,pointer,settle,idle,hidden}=controls()
  camera.tour();settle(24);assert.ok(hidden())
  assert.ok(camera.key('Escape',false))
  idle()
  assert.ok(!hidden()&&!camera.moving)
  camera.tour();pointer('down',310);pointer('up',310);idle()
  assert.ok(!hidden())
  pointer('down',50);pointer('move',230);camera.stop();idle()
  assert.ok(!hidden())
  const start=camera.state.angle
  camera.tour();settle(601);idle()
  assert.ok(!hidden()&&!camera.moving)
  assert.ok(Math.abs(camera.state.angle-start-tau)<.0001)
})

test('双指缩放可切回单指旋转，单次轻触不会误转',()=>{
  const {camera,pointer,settle,idle,hidden}=controls()
  pointer('down',300,100,1)
  pointer('down',500,100,2)
  pointer('move',600,100,2)
  settle()
  assert.equal(camera.state.zoom,1.5)
  const angle=camera.state.angle
  pointer('up',600,100,2)
  pointer('move',360,130,1)
  pointer('cancel',360,130,1)
  idle()
  assert.ok(camera.state.angle<angle)
  assert.ok(!hidden())
  camera.reset();settle()
  assert.equal(camera.state.zoom,1)
})

test('菜单淡入淡出与手动镜头解耦，连续拖动、缩放和按键不附带重构图',()=>{
  for(const reduced of [false,true])for(const edit of [false,true]){
    const {camera,pointer,canvas,hidden,idle,settle}=controls(reduced)
    camera.move(edit)
    settle()
    for(let n=0;n<4;n++){
      pointer('down',710)
      pointer('move',620)
      settle(2)
      assert.ok(hidden())
      assert.equal(camera.clear,0)
      pointer('up',620)
      idle()
      const end={...camera.state}
      settle(15)
      assert.deepEqual(camera.state,end)
      assert.ok(!hidden())
      assert.equal(camera.clear,0)
      assert.equal(camera.state.zoom,1)
    }
    camera.key('KeyQ',false)
    settle(12)
    assert.equal(camera.clear,0)
    camera.keyUp('KeyQ')
    idle()
    canvas.onwheel({deltaY:-120,deltaMode:0,preventDefault(){}})
    settle(4)
    assert.ok(camera.state.zoom>1)
    assert.equal(camera.clear,0)
    idle()
    assert.ok(!hidden()&&!camera.moving)
  }
})

test('整圈运镜静置后启动和提前退出均保持连续，正常与减少动态效果模式一致',()=>{
  for(const reduced of [false,true])for(const clipped of [false,true]){
    const {camera,settle,idle,hidden}=controls(reduced)
    camera.move(true)
    settle(60)
    camera.tour()
    settle(1,100)
    assert.ok(camera.clear<.001,'slow start must not jump into full frame')
    let maxDelta=0,peak=0
    for(let i=0;i<570;i++){
      if(i===145&&clipped)camera.key('Escape',false)
      const prev=camera.clear
      settle(1)
      peak=Math.max(peak,camera.clear)
      maxDelta=Math.max(maxDelta,Math.abs(camera.clear-prev))
    }
    assert.equal(peak,1)
    assert.ok(maxDelta<.047,'a 60Hz frame must not cross more than 4.7% of the reframe')
    assert.equal(camera.clear,0)
    idle()
    assert.ok(!hidden()&&!camera.moving)
  }
})

test('按住旋转与系统按键重复频率无关，松开和失焦都能恢复菜单',()=>{
  const run=(step,count,repeat)=>{
    const {camera,settle,idle,hidden}=controls()
    const start=camera.state.angle
    camera.key('KeyE',false)
    for(let i=0;i<count;i++){
      if(repeat)camera.key('KeyE',true)
      settle(1,step)
    }
    assert.ok(hidden())
    camera.keyUp('KeyE')
    idle()
    assert.ok(!camera.moving&&!hidden())
    const diff=camera.state.angle-start
    camera.key('KeyQ',false)
    settle(10)
    camera.stop()
    camera.key('KeyQ',true)
    idle()
    assert.ok(!hidden()&&!camera.moving)
    return diff
  }
  const normal=run(16,300,false)
  assert.ok(normal>tau)
  assert.ok(Math.abs(run(16,300,true)-normal)<.0001)
  assert.ok(Math.abs(run(8,600,false)-normal)<.0001)
})

test('机库预览失效不会让用户在空白界面里失去菜单',()=>{
  const {camera,settle,idle,hidden}=controls()
  camera.tour();settle(20);camera.disable()
  camera.tour()
  assert.ok(!camera.key('KeyQ',false))
  idle()
  assert.ok(!hidden()&&!camera.moving)
})

test('机库运镜可独立选择平滑或直达，关闭自动居中仍能完成整圈',()=>{
  const {camera,settle,idle,hidden}=controls(true)
  camera.configure('smooth',false)
  camera.move(true)
  settle(20)
  assert.ok(camera.state.edit>0&&camera.state.edit<1)
  settle()
  const start=camera.state.angle
  camera.tour()
  settle(50)
  assert.equal(camera.clear,0)
  assert.ok(hidden())
  settle(540);idle()
  assert.ok(Math.abs(camera.state.angle-start-tau)<.0001)
  camera.configure('cut',true)
  camera.move(false);settle(1)
  assert.equal(camera.state.edit,0)
  assert.equal(camera.clear,0)
})

test('画质预算只响应持续掉帧，单帧长任务不改变分辨率，停止后复原',()=>{
  const budget=new OrbitBudget()
  for(const dt of [58,130,...Array(11).fill(16.67)])assert.equal(budget.observe(dt),1)
  for(let i=0;i<11;i++)assert.equal(budget.observe(34),1)
  assert.equal(budget.observe(34),.81)
  for(let i=0;i<12;i++)budget.observe(34)
  assert.equal(budget.observe(20),.66)
  budget.reset()
  assert.equal(budget.observe(16),1)
})

test('冷启动只短暂复用近似角度的地面反射，换机、快速转头与静止时立即刷新',()=>{
  const apron=new WakeBudget()
  assert.ok(apron.refresh(10,.3,.2,true))
  assert.ok(apron.refresh(30,.34,.2,false))
  assert.equal(apron.refresh(3000,.35,.2,false),false)
  assert.equal(apron.refresh(3050,.38,.21,false),false)
  assert.ok(apron.pending)
  assert.ok(apron.refresh(3100,.38,.21,false))
  assert.ok(!apron.pending)
  assert.equal(apron.refresh(5000,.83,.21,false),false)
  assert.ok(apron.refresh(5073,.83,.21,false))
  assert.ok(apron.refresh(7200,1.48,.24,false))
  assert.ok(apron.refresh(7300,.65,.24,true))
  assert.equal(apron.refresh(9400,.67,.23,false),false)
  assert.ok(apron.refresh(9405,.67,.23,true))
  assert.ok(apron.refresh(9410,.67,.23,false))
})

test('只在静置后短暂降低三维绘制负担，230 毫秒内单调回到完整分辨率',()=>{
  const wake=new WakeBudget(),pixels=2380*1339
  wake.refresh(0,0,0,true)
  wake.refresh(100,0,0,false)
  assert.equal(wake.resolution(pixels),1)
  wake.refresh(3000,.01,0,false)
  let previous=wake.resolution(pixels)
  assert.ok(Math.abs(previous**2*pixels-610000)<1)
  assert.equal(wake.resolution(4096*2160),.42)
  assert.equal(wake.resolution(800*600),1)
  for(let dt=1;dt<=230;dt++){
    wake.refresh(3000+dt,.02,0,false)
    const ratio=wake.resolution(pixels)
    assert.ok(ratio>=previous&&ratio<=1)
    previous=ratio
  }
  assert.equal(previous,1)
  wake.refresh(6000,1,.1,true)
  assert.equal(wake.resolution(pixels),1)
})

test('地图、己方和对手分别保存，未确认更改与试飞不会污染原配置',()=>{
  const writes=[]
  const saved=configure({blue:{jet:'volt'},red:{jet:'wisp',gun:'heavy'},map:'city'})
  const store=loadout(JSON.stringify(saved),setup=>writes.push(setup))
  const draft=store.active().blue
  draft.jet='orca'
  assert.deepEqual(store.active(),saved)
  const red=store.active().red
  red.jet='raven'
  store.equip('red',red)
  assert.deepEqual(store.active(),{...saved,red})
  store.selectMap('fjord')
  store.equip('blue',draft)
  assert.deepEqual(store.active(),{map:'fjord',blue:draft,red})
  const free=store.preview('red',red,false)
  assert.equal(free.blue.jet,'raven')
  const test=store.preview('red',{...red,jet:'falcon'},true)
  assert.equal(test.blue.jet,'orca')
  assert.equal(test.red.jet,'falcon')
  assert.equal(test.physics,'realistic')
  test.blue.jet='wisp';writes.at(-1).red.jet='wisp'
  assert.deepEqual(store.active(),{map:'fjord',blue:draft,red})
  assert.equal(writes.length,3)
  assert.deepEqual(loadout('bad JSON',()=>{}).active(),configure())
  assert.deepEqual(linkedDraft(draft,new URLSearchParams('jet=wisp&gun=nope&map=coast')),{...draft,jet:'wisp'})
})

test('玩法说明的五机表与整备页使用相同的机型和拟真数值',async()=>{
  const guide=await readFile(new URL('../docs/PLAYING.md',import.meta.url),'utf8')
  const lines=guide.split('\n')
  for(const jet of jetIds){
    const {code,name}=fleet[jet]
    const entry=lines.find(line=>line.startsWith('| ['+code+' '+name+']('))
    assert.ok(entry?.includes('?hangar=jets&jet='+jet+')'),code+' 缺少整备入口')
    const values=entry.split('|').slice(3,7).map(cell=>parseFloat(cell))
    assert.deepEqual(values,readout(jet,true).map(stat=>stat.value),code)
  }
})

test('整备面板与对比图复用拟真数据，25 种成对比较的基准、单位和差值正确',()=>{
  for(const jet of jetIds)for(const ref of jetIds){
    const rows=differences(jet,ref),actual=readout(jet,true),saved=readout(ref,true)
    assert.equal(rows.length,4)
    for(const [i,row] of rows.entries()){
      assert.equal(row.unit,actual[i].unit)
      assert.equal(row.value,actual[i].value)
      assert.ok(row.ratio>0&&row.ratio<=1&&row.mark>0&&row.mark<=1)
      assert.ok(Math.abs(row.delta-(actual[i].value-saved[i].value))<1e-7)
      assert.equal(Math.sign(row.ratio-row.mark),Math.sign(row.delta))
    }
  }
})

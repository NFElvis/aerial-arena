import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {clone,create,HZ,position} from '../src/core.ts'
import {defaults,legends} from '../src/bindings.ts'
import {glyph,specials} from '../src/payload.ts'
import {guns as cupGuns} from '../src/catalog.ts'
import {guns,laser,missiles,pointsByCard,railTicks,runs} from '../src/e6/weapons.ts'
import {e6Step as fly} from '../tools/envelope/physical.mjs'
import {gunStats} from '../src/preparation.ts'
import {packDetail} from '../src/packEditor.ts'
import {leadCue,previewFrame} from '../src/lead.ts'
import {muzzle} from '../src/gunMount.ts'
import {inventory} from '../src/conditionHud.ts'
import {stageText} from '../src/duelHud.ts'
import {cockpitIndicators} from '../src/cockpitAlerts.ts'
import {Hud} from '../src/hud.ts'
import {FlightControls} from '../src/controls.ts'
import {touchFlight} from '../src/touchFlight.ts'

// Inject presentation snapshots without running the renderer or a pilot.
function fixture(){
  const s=create(false,12,{physics:'realistic',blue:{gun:'laser',missile:'horizon',pack:'PPDDMSLL'}})
  const [a,b]=s.p
  Object.assign(a,{flightModel:'E6',x:0,y:1600,z:0,yaw:0,pitch:0,bank:0,heat:64,flash:1})
  Object.assign(b,{flightModel:'E6',x:0,y:1600,z:-580,vx:160,vy:28,vz:0})
  return s
}
const view={width:1440,height:810,glance:false,rivalVisible:true,camera:new PerspectiveCamera(56,16/9),
  project:p=>({x:720+p.x*.5,y:405+(1600-p.y)*.5,back:false})}
function display(s){
  const text=[],gradient=()=>({addColorStop(){}})
  const g=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,fillText:t=>text.push(t)},
    {get:(o,k)=>o[k]??(()=>{})})
  new Hud({getContext:()=>g},legends(defaults())).draw(s,view,0,0,['蓝','红'],false,false,false,[],0,false)
  return text.join('|')
}

test('E6 · 机库按实际照射时长和导弹性能显示，首届保持脉冲、预热、补射和错拍',()=>{
  const stats=Object.fromEntries(gunStats('laser','E6'))
  assert.equal(stats.近距每秒,laser.dps+' 点')
  assert.equal(stats.持续照射,laser.ticks/HZ+' 秒')
  assert.equal(stats.过热恢复,laser.pause/HZ+' 秒')
  assert.ok(!('容量' in stats)&&!('装填' in stats)&&!('单发' in stats))
  assert.equal(Object.fromEntries(gunStats('laser',false)).容量,cupGuns.laser.clip)
  assert.equal(Object.fromEntries(gunStats('heavy','E6')).单发,guns.heavy.damage)
  for(const id of specials){
    const {type,note}=packDetail(glyph[id],'E6'),m=missiles[id]
    assert.ok(type.includes(m.tag)&&type.includes(String(pointsByCard[id])),id)
    assert.ok(note.includes(m.note)&&note.includes(m.range+' 米')&&note.includes(m.lock/HZ+' 秒'),id)
    assert.ok(note.includes(Math.round(runs[id].pace*HZ)+' 米/秒'),id)
    assert.doesNotMatch(type+note,/错拍|次枚|两拍|补射|预热 9|1500 至/)
  }
  assert.match(packDetail('L',true).note,/预热 9/)
  assert.match(packDetail('S',true).note,/补射/)
  assert.match(packDetail('D',true).type,/两拍/)
  assert.match(packDetail('D','E6').type,/每枚/)
  assert.ok(packDetail('P','E6').type.includes('每对 '+2*guns.pod.damage))
})

test('E6 · 星弦以当前炮口和目标定直射方向，双岚仍有左右两个独立提前点',()=>{
  const s=fixture(),[a,b]=s.p,copy=clone(s)
  const direct=position(b).sub(muzzle(a)).normalize()
  assert.ok(previewFrame(a,b).sub(position(a)).normalize().distanceTo(direct)<1e-10)
  const reverse={...b,vx:-b.vx,vy:-b.vy}
  for(const camera of [0,3,6]){
    const left=leadCue(a,reverse,view,camera,false),right=leadCue(a,b,view,camera,false)
    assert.deepEqual(left.mark,right.mark)
    assert.equal(left.pair.length,2)
    assert.notDeepEqual(left.pair[0],left.pair[1])
    assert.ok(left.pair.every(p=>p.x<left.mark.x)&&right.pair.every(p=>p.x>right.mark.x))
    assert.equal(leadCue({...a,podLinked:false},b,view,camera,false).pair,undefined)
  }
  assert.equal(previewFrame(a,{...b,clouded:true}),undefined)
  assert.equal(previewFrame(a,{...b,z:-guns.laser.range-30}),undefined)
  const legacy={...a,flightModel:'E5'}
  assert.ok(previewFrame(legacy,b).distanceTo(previewFrame(legacy,reverse))>5)
  assert.deepEqual(s,copy)
})

test('E6 · 星弦热量与过热读数独立于弹仓，切回旧版恢复聚焦和余弹',()=>{
  const s=fixture(),a=s.p[0]
  Object.assign(a,{ammo:17,focusHits:3,restTicks:90})
  const row=()=>inventory(a,580,true)[0]
  assert.equal(row().value,64)
  assert.equal(row().status,'照射中')
  const line=display(s)
  assert.match(line,/星弦 热量/)
  assert.match(line,/64%/)
  assert.doesNotMatch(line,/聚焦|回充|装填/)
  a.flash=0
  assert.equal(row().status,'散热中')
  a.overheat=HZ
  assert.equal(row().status,'过热 1.0s')
  Object.assign(a,{flightModel:'E5',overheat:0})
  assert.equal(row().value,17)
  assert.match(row().status,/聚焦3/)
})

test('E6 · 切组后在途弹和当前挂架各自显示，座舱按实际威胁和锁定进度告警',()=>{
  const s=fixture(),[a,b]=s.p
  const rack=()=>inventory(a,580,false)[1]
  Object.assign(a,{flight:110,recycle:HZ,warming:300,longRest:200,followUp:true})
  assert.equal(rack().status,'1.0s')
  a.recycle=0
  assert.equal(rack().status,'')
  a.lock=missiles.horizon.lock
  assert.equal(rack().status,'已锁定')
  const piece={owner:0,kind:'chaser',modern:true,card:'swift',x:0,y:1600,z:-230,dx:0,dy:0,dz:-1,pace:13,born:0}
  s.projectiles.push(piece)
  assert.match(stageText(s,0),/雨燕/)
  s.projectiles.push({...piece,card:'horizon'})
  assert.equal(stageText(s,0),'导弹 · 2 枚在途')
  assert.ok(cockpitIndicators(s,1).incoming)
  s.projectiles.length=0
  assert.ok(cockpitIndicators(s,1).locked)
  b.missile='horizon'
  s.projectiles.push({...piece,owner:1,dz:1})
  assert.match(display(s),/雨燕来袭/)
  assert.equal(inventory({...a,flightModel:'E5',flight:0},580,false)[1].status,'预热 5.0s')
})

test('E6 · 触屏开火键显示热量、隐藏装填，切回机炮时还原余弹和装填键',()=>{
  const a=fixture().p[0],nodes=new Map()
  const get=id=>{
    if(!nodes.has(id))nodes.set(id,Object.assign(new EventTarget(),{
      style:{setProperty(){}},attrs:{},setAttribute(key,value){this.attrs[key]=value},
      previousElementSibling:{style:{}},lastElementChild:{},hidden:false
    }))
    return nodes.get(id)
  }
  const controls=touchFlight(get,new FlightControls(),{pilot:()=>a,expert:()=>false})
  Object.assign(a,{flight:96,lock:missiles.horizon.lock})
  controls.sync()
  assert.equal(get('treload').hidden,true)
  assert.equal(get('tf').lastElementChild.textContent,'热量')
  assert.equal(get('roundsRead').textContent,'64%')
  assert.equal(get('tm').attrs['data-state'],'locked')
  a.overheat=10
  controls.sync()
  assert.equal(get('roundsRead').textContent,'过热')
  Object.assign(a,{gun:'classic',ammo:56,overheat:0,recycle:25})
  controls.sync()
  assert.equal(get('treload').hidden,false)
  assert.equal(get('roundsRead').textContent,'56')
  assert.equal(get('tm').attrs['data-state'],'busy')
})

test('E6 · 实飞长空离架后切叠羽，三枚共存期间独立显示星弦过热与冷却',()=>{
  const s=fly.create(false,1,{physics:'realistic',blue:{gun:'laser',missile:'horizon',pack:'DDMSLLLB'}})
  const [a,b]=s.p
  Object.assign(a,{x:0,y:1600,z:1200,yaw:0})
  Object.assign(b,{x:0,y:1600,z:-1200,yaw:0})
  fly.trim(a)
  fly.trim(b)
  const first=missiles.horizon.lock,second=first+railTicks+missiles.twin.lock
  for(let i=1;i<=laser.ticks+laser.pause;i++){
    fly(s,[{missile:i===first||i===second,fire:i<=laser.ticks,select:i>first?'twin':'horizon',reload:true},{}])
    const [beam,rack]=inventory(a,2400,true)
    assert.equal(a.reload,0)
    assert.equal(beam.value,Math.round(a.heat))
    if(i<laser.ticks)assert.equal(beam.status,'照射中')
    else if(i<laser.ticks+laser.pause)assert.match(beam.status,/过热/)
    else assert.equal(beam.status,'就绪')
    if(i===first+1){
      assert.match(stageText(s,0),/长空/)
      assert.equal(rack.name,'叠羽')
      assert.match(rack.status,/s$/)
    }
    if(i===second-1)assert.equal(rack.status,'已锁定')
    if(i===second)assert.equal(stageText(s,0),'导弹 · 3 枚在途')
  }
})

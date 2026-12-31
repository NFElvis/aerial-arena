import assert from 'node:assert/strict'
import test from 'node:test'
import {effects,pressureBed,profile} from '../../src/raid/pressureBed.ts'
import {Salvos,crossing,beamLevel} from '../../src/raid/weaponField.ts'
import {shoulderMotorDelay} from '../../src/raid/duelistGuidance.ts'

const plane=(x,z)=>({x,y:1100,z,shots:0,gun:'classic',life:100,yaw:0})
function world(){
  return {tick:800,target:[1,0,0],p:[plane(0,-1850),plane(0,0),plane(520,600)],
    events:[],contacts:[],projectiles:[]}
}
const event=(type,weapon)=>({type,weapon,actor:0,target:1,value:74})
const spawn=(s,special,rail=0)=>({...s.p[0],id:55,owner:0,target:1,born:s.tick,special,rail})
const forEachSeat=fn=>{for(let id=0;id<3;id++)fn(new Salvos(),id,world())}

test('R8 · 每个机位都能听见贯星充能、发射与近失，真实弹道在障碍物前终止',()=>{
  forEachSeat((track,id,s)=>{
    s.events=[event('warning','lance')]
    assert.equal(track.collect(s,id)[0].key,'charge')
    assert.deepEqual(track.collect(s,id),[])
    s.tick+=74;s.events=[event('launch','lance')]
    s.projectiles=[spawn(s,'lance')]
    assert.deepEqual(track.collect(s,id).map(q=>q.key),['rail'])
    s.tick++;s.events=[]
    const q=s.projectiles[0]
    Object.assign(q,{x:-25,z:90,pace:142,dx:0,dy:0,dz:1})
    const wave=track.collect(s,id)
    assert.equal(wave.length,1)
    assert.equal(wave[0].key,'crack')
    assert.ok(wave[0].weight>.2)
    if(id===1)assert.ok(wave[0].pan<-.9)
    s.tick++;q.z+=142
    assert.deepEqual(track.collect(s,id),[])
  })
  assert.equal(crossing(plane(0,0),plane(0,-50),0,0,90),undefined)
})

test('R8 · 真实赤潮齐射只开一次总声源，每枚弹独立离架，远处爆点仍可听',()=>{
  forEachSeat((track,id,s)=>{
    const marks=[]
    for(let i=0;i<6;i++){
      s.tick+=7
      s.events=i?[]:[event('launch','salvo')]
      s.projectiles=[spawn(s,'salvo',i)]
      marks.push(...track.collect(s,id))
    }
    assert.equal(marks.filter(q=>q.key==='salvo').length,1)
    assert.equal(marks.filter(q=>q.key==='salvoTube').length,6)
    s.tick+=50;s.projectiles=[]
    s.contacts=Array.from({length:5},(_,j)=>({...plane(155*j,145),airburst:true,id:j}))
    const row=track.collect(s,id)
    assert.equal(row.filter(q=>q.key==='fence').length,1)
    assert.ok(row.find(q=>q.key==='fence').weight>.28)
  })
})

test('R8 · 霜刃错拍两发与越肩弹的冷发射、延迟点火均有独立声源',()=>{
  forEachSeat((track,id,s)=>{
    s.events=[event('launch','frost')]
    s.projectiles=[{...spawn(s,'frost'),beat:1}]
    assert.deepEqual(track.collect(s,id).map(q=>q.key),['frost','salvoTube'])
    s.tick+=22;s.events=[];s.projectiles=[{...spawn(s,'frost'),beat:2}]
    assert.deepEqual(track.collect(s,id).map(q=>q.key),['salvoTube'])
    s.tick+=140;s.events=[event('launch','frost')]
    s.projectiles=[{...spawn(s,'frost'),overShoulder:true}]
    assert.deepEqual(track.collect(s,id).map(q=>q.key),['frost','railDoor'])
    s.tick+=shoulderMotorDelay;s.events=[]
    assert.deepEqual(track.collect(s,id).map(q=>q.key),['flyby'])
  })
})

test('R8 · 眼镜蛇对应真实动作，取消射击不补炮声，切镜看见正在充能时只恢复余量',()=>{
  forEachSeat((track,id,s)=>{
    s.p[0].arsenal={kind:'lance',charge:74,age:44,target:1}
    const cues=track.collect(s,id)
    assert.equal(cues[0].length,.5)
    s.tick++;delete s.p[0].arsenal
    s.events=[event('burst','abort')]
    assert.deepEqual(track.collect(s,id),[])
    s.tick++;s.events=[{...event('maneuver'),detail:'眼镜蛇反咬'}]
    assert.deepEqual(track.collect(s,id).map(q=>q.key),['cobra'])
  })
})

test('R8 · 无专属录音时七种后备用声可用且峰值有余量',()=>{
  for(const key of effects){
    const data=pressureBed(key)
    const stats=profile({sampleRate:32000,numberOfChannels:1,length:data.length,getChannelData:()=>data})
    assert.ok(stats.peak>.65&&stats.peak<.96,key)
    assert.ok(stats.rms>.10&&stats.rms<.75,key)
    assert.ok(data.every(Number.isFinite),key)
  }
})

test('R8 · 星弦在发射、受击和旁观三席连续有声，松开立刻撤掉声源',()=>{
  const s=world(),source=s.p[1]
  Object.assign(source,{gun:'laser',flash:1,laserBeam:{...s.p[0],hit:true}})
  assert.ok(beamLevel(s,1).gain>1)
  assert.ok(beamLevel(s,0).gain>beamLevel(s,1).gain)
  assert.ok(beamLevel(s,2).gain>0&&beamLevel(s,2).pan<0)
  source.flash=0
  for(let id=0;id<3;id++)assert.equal(beamLevel(s,id).gain,0)
})

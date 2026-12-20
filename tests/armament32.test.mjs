import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {create,step,clone,setupOf,sense,HZ} from '../src/core.ts'
import {maxRollRate} from '../src/aero.ts'
import {matchSetup,guns} from '../src/catalog.ts'
import {takeSlot,setStores,storeView} from '../src/stores.ts'
import {parsePack,recipes,totalStores,secondBeat,grazePoints,pointsByCard,wingOrder,wingName,reserved} from '../src/payload.ts'
import {canBegin,beginGroup,focusLevel,readyIn,rampLength,rapidGap} from '../src/armament.ts'
import {trailCamera,trailShot} from '../src/trailView.ts'
import {analyseFlight} from '../src/debrief.ts'
import {comparison} from '../tools/decoy-fixture.ts'
import {compile} from '../src/brain.ts'
import {socket} from '../src/stage.ts'
import {inventory} from '../src/conditionHud.ts'
import {jetIds} from '../src/fleet.ts'
const game=(pack,missile='standard',gun='classic',jet='falcon')=>create(false,37,matchSetup(new URLSearchParams({jet,pack,missile,gun})))
const advance=(s,n=1,c={})=>{for(let i=0;i<n;i++)step(s,[c,{}])}
const seal=(s,i=0)=>{s.projectiles[i].remaining=1;advance(s)}
test('挂载方案、翼位和三项新选择可以跨机分享，双格占位不重复计件',()=>{
  for(const p of recipes)for(const jet of jetIds){
    assert.equal(parsePack(p.pack),p.pack)
    const s=game(p.pack,p.first,'heavy',jet)
    assert.equal(s.p[0].missile,p.first)
    assert.equal(setupOf(s).blue.pack,p.pack)
    assert.equal(s.p[0].rockets,totalStores(p.pack))
  }
  for(const bad of ['D','RRR','DDDDD','R','NNN','RRRRRR','DDDDDD'])assert.equal(parsePack(bad),undefined)
  assert.equal(new Set(wingOrder.map(wingName)).size,8)
  const a=game('RRRRDDNN','comet').p[0]
  assert.equal(a.rockets,6)
  assert.equal(storeView(a).remaining.comet,2)
  assert.equal(storeView(a).remaining.twin,1)
  for(const slot of [3,4]){
    assert.equal(takeSlot(a),slot)
    assert.equal(reserved(slot),false)
  }
  assert.equal(a.stock,'DD----NN')
})
test('叠羽首拍落空也必须完成第二拍，切换排队，接管和原版互不影响',()=>{
  const s=game('DDM','twin')
  beginGroup(s,0)
  assert.equal(s.p[0].stock,'-DM-----')
  assert.equal(s.p[0].rockets,2)
  assert.equal(s.projectiles[0].beat,1)
  seal(s)
  assert.equal(s.p[0].resultTick,undefined)
  advance(s,secondBeat-2,{select:'standard'})
  const fork=clone(s),backup=clone(s)
  assert.equal(fork.p[0].salvo,1)
  assert.equal(fork.p[0].queued,'standard')
  assert.equal(inventory(fork.p[0],0,false)[1].status,'等待次枚')
  advance(fork,1,{bodyAxes:true,bankKey:1})
  const piece=fork.projectiles[0]
  assert.equal(piece.card,'twin')
  assert.equal(piece.beat,2)
  assert.equal(piece.born,secondBeat)
  assert.equal(piece.lane,1)
  assert.deepEqual([piece.x,piece.y,piece.z],socket(fork.p[0],1).toArray())
  assert.deepEqual(s,backup)
  advance(s)
  assert.equal(s.p[0].stock,'--M-----')
  assert.equal(s.p[0].rockets,1)
  assert.equal(s.p[0].missile,'twin')
  seal(s)
  assert.equal(s.p[0].resultHits,0)
  assert.equal(s.p[0].resultCard,'twin')
  advance(s)
  assert.equal(s.p[0].missile,'standard')
  assert.equal(setupOf(s).blue.missile,'twin')
})
test('岩鹰负担只由剩余库存决定，选中其他组不会卸重，离架后恢复',()=>{
  for(const jet of jetIds){
    const s=game('RRRRM','standard','classic',jet),a=s.p[0]
    const base=maxRollRate({...a,stock:'--------'})
    assert.ok(Math.abs(maxRollRate(a)/base-.95)<1e-10)
    setStores(a,{select:'comet'})
    beginGroup(s,0)
    assert.equal(a.rockets,totalStores(a.stock))
    assert.equal(a.rockets,2)
    assert.ok(Math.abs(maxRollRate(a)/base-.975)<1e-10)
    assert.equal(s.projectiles[0].power,pointsByCard.comet)
    takeSlot(a)
    assert.equal(maxRollRate(a),base)
  }
})
test('雨燕只在首次落空后允许一次补发，换组不能借用窗口，长空有独立恢复',()=>{
  const s=game('SSSM','swift'),a=s.p[0]
  beginGroup(s,0);seal(s);advance(s,rapidGap-2)
  assert.equal(canBegin(a),false)
  advance(s)
  assert.equal(canBegin(a),true)
  assert.equal(a.followUp,true)
  const b=clone(s).p[0]
  setStores(b,{select:'standard'})
  assert.equal(b.followUp,false)
  assert.ok(readyIn(b)>0)
  beginGroup(s,0);seal(s)
  assert.equal(a.followUp,false)
  assert.ok(readyIn(a)>0)
  const l=game('LLM','horizon'),p=l.p[0]
  assert.equal(readyIn(p),9*HZ)
  assert.match(inventory(p,2600,false)[1].status,/预热/)
  advance(l,9*HZ)
  assert.ok(canBegin(p))
  beginGroup(l,0);seal(l)
  assert.ok(readyIn(p)>0)
  setStores(p,{select:'standard'})
  assert.equal(readyIn(p),0)
  setStores(p,{select:'horizon'})
  assert.ok(readyIn(p)>0)
})
test('双岚和主炮同时开火，解除联动不打断已经扣下的三对，余量不串仓',()=>{
  const s=game('PPM'),a=s.p[0]
  advance(s,1,{pod:true,fire:true})
  advance(s,1,{pod:false})
  assert.equal(a.gun,'classic')
  assert.equal(a.podLinked,false)
  advance(s,5)
  assert.equal(a.shots,7)
  assert.equal(a.podShots,6)
  assert.equal(a.ammo,guns.classic.clip-1)
  advance(s)
  assert.equal(a.gun,'classic')
  assert.equal(a.ammo,guns.classic.clip-1)
  assert.equal(a.spareAmmo,guns.pod.clip-6)
})
test('流光保留短暂停顿的转速，星弦停火回充不重写旧弹，雷鸣固定火力',()=>{
  const s=game('M','standard','stream'),a=s.p[0]
  advance(s,rampLength,{fire:true})
  assert.equal(a.spinUp,rampLength)
  advance(s,5)
  assert.ok(a.spinUp<rampLength&&a.spinUp>rampLength/2)
  advance(s,121)
  assert.equal(a.spinUp,0)
  const l=game('M','standard','laser'),p=l.p[0]
  p.focusHits=8
  advance(l,1,{fire:true})
  assert.equal(l.projectiles[0].power,3)
  assert.equal(focusLevel(p),3)
  advance(l,23)
  assert.equal(p.ammo,guns.laser.clip)
  assert.equal(focusLevel(p),1)
  const h=game('M','standard','heavy')
  advance(h,1,{fire:true});advance(h,guns.heavy.beat,{fire:true})
  assert.deepEqual(h.projectiles.map(p=>p.power),[guns.heavy.damage,guns.heavy.damage])
})
test('自编程序读到的是副本，三种新选择都可提交，不修改底层库存',async()=>{
  const s=game('DDRRMNN')
  for(const select of ['twin','nova','comet']){
    const vm=await compile('function pilot(v){return {select:"'+select+'",salvo:99,rockets:99}}')
    try{assert.deepEqual(vm.tick(sense(s,0)),{select})}finally{vm.dispose()}
  }
})
test('追弹从当前帧还原，拖动前后不改原局，独立区分两拍和擦伤',async()=>{
  // Use current collisions. Swap the two seats so the shooter is blue,
  // just as in the original tracking-camera regression.
  for(const [missile,result] of [['twin','both'],['nova','graze']]){
    const clip=comparison(missile)
    const s=clone(clip.turn[0])
    s.p.reverse()
    const frames=[clone(s)],start=frames[0]
    while(s.tick<clip.turn.length-1){
      const pull=missile==='nova'&&s.tick>=clip.turnAt&&s.tick<clip.turnAt+65
      step(s,[{missile:s.tick===0},{up:pull?1:0,bodyAxes:pull}])
      frames.push(clone(s))
    }
    const end=missile==='twin'?153:168
    const mark=frames[end]
    assert.equal(mark.p[0].resultTick,end)
    assert.equal(mark.p[0].feedback,result)
    assert.equal(mark.p[0].resultCard,missile)
    if(result==='graze'){
      assert.equal(frames[mark.tick-1].p[1].life-mark.p[1].life,grazePoints)
      assert.equal(mark.contacts.some(c=>c.splash),true)
    }else assert.equal(mark.p[0].waveHits,2)
    const now=frames[mark.p[0].departure],original=clone(now)
    const cam=new PerspectiveCamera(55,16/9,.3,18000)
    const pose=frame=>{
      assert.ok(trailCamera(cam,frame,frames,0,1))
      assert.ok(Number.isFinite(cam.position.length()))
      return [...cam.position.toArray(),...cam.quaternion.toArray(),cam.fov]
    }
    const before=pose(now)
    pose(mark)
    if(result==='graze'){
      const rendering=frames[mark.tick+3]
      pose(rendering);cam.updateProjectionMatrix();cam.updateMatrixWorld()
      for(const pt of [rendering.p[1],mark.contacts.find(c=>c.splash)]){
        const pixel=new Vector3(pt.x,pt.y,pt.z).project(cam)
        assert.ok(Math.abs(pixel.x)<.94&&Math.abs(pixel.y)<.8&&pixel.z<1)
      }
    }
    assert.deepEqual(pose(now),before)
    assert.deepEqual(now,original)
    assert.ok(trailShot(mark,frames,0).tail)
    assert.ok(!trailShot(frames[start.tick],frames,0))
  }
})
test('真人收尾以最后一件真正结算为准，不计入接管前的耗尽',()=>{
  const s=game('DD','twin'),frames=[clone(s)]
  beginGroup(s,0);s.projectiles[0].remaining=1
  for(let i=1;i<=HZ;i++){
    if(i===secondBeat+1)s.projectiles[0].remaining=1
    step(s,[{fire:i>30},{}]);frames.push(clone(s))
  }
  const last=frames.at(-1)
  last.winner=2;last.reason='时间结束'
  const r=analyseFlight(frames,0,0)
  assert.equal(r.closing.tick,secondBeat+1)
  assert.equal(r.closing.opponent,100)
  assert.ok(r.closing.shots>0)
  assert.equal(analyseFlight(frames,30,0).closing,undefined)
  assert.equal(analyseFlight(frames).closing,undefined)
})

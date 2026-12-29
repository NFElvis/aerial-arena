import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Matrix4,PerspectiveCamera,Scene,Vector3} from 'three'
import {e7Step as fly} from '../tools/envelope/physical.mjs'
import {ahead,clone,position} from '../src/core.ts'
import {packed} from '../src/payload.ts'
import {Effects} from '../src/effects.ts'
import {muzzle} from '../src/gunMount.ts'
import {contactPoint} from '../src/contactArt.ts'
import {hitCaption,hitReticle} from '../src/duelHud.ts'
import {hudLayout} from '../src/hudCanvas.ts'
import {replayBetween} from '../src/interpolate.ts'

function trial(gun,pod=false,duel=false){
  const blue=packed({jet:'falcon',gun,missile:'standard'},'PPM')
  const s=fly.create(!duel,104,{blue,red:blue,physics:'realistic'}),[a,b]=s.p
  Object.assign(a,{x:0,y:1500,z:0,yaw:0,speed:180});fly.trim(a)
  Object.assign(b,muzzle(a).addScaledVector(ahead(a),300),{yaw:0,speed:180});fly.trim(b)
  const history=[clone(s)]
  for(let i=0;i<68&&!s.winner;i++){
    fly(s,[{fire:i<(duel?13:22),pod,lever:1},{lever:1}])
    history.push(clone(s))
  }
  return history
}
const fx=new Effects(new Scene())
const cam=new PerspectiveCamera(55,16/9,.2,18000)
function draw(frames,frame,height=720,quiet=false){
  const s=typeof frame==='number'?frames[frame]:frame
  cam.position.copy(position(s.p[0])).add(new Vector3(0,5,29))
  fx.draw(s,frames,cam,height,0,0,0,undefined,undefined,0,quiet)
}
const colours=()=>Array.from({length:fx.traces.count},(_,i)=>{
  const c=new Color();fx.traces.getColorAt(i,c);return c
})
const extent=(mesh,i=0)=>{
  const transform=new Matrix4()
  mesh.getMatrixAt(i,transform)
  return new Vector3().setFromMatrixScale(transform).z
}

test('E7 · 四门实弹炮使用暖色短曳光，流光弹带按炮弹序号分明暗，双岚不扰乱主炮',()=>{
  const styles=[]
  for(const gun of ['classic','stream','heavy']){
    const frames=trial(gun)
    draw(frames,1)
    assert.equal(fx.muzzles.count,1)
    const length=extent(fx.muzzles)
    draw(frames,19)
    const traces=colours()
    assert.ok(traces.length&&traces.every(c=>c.r>c.g&&c.g>c.b))
    assert.ok(extent(fx.traces)<frames[19].projectiles[0].pace)
    styles.push({length,burn:extent(fx.traces)})
    if(gun==='stream'){
      assert.deepEqual(traces.map(c=>c.r>1),[true,false,false,true,false,false])
      const withPods=trial(gun,true)
      draw(withPods,1)
      assert.equal(fx.muzzles.count,3)
      assert.ok(extent(fx.muzzles,1)<length*.6)
      draw(withPods,19)
      const coloursWithPods=colours()
      assert.ok(coloursWithPods.every(c=>c.r>c.g&&c.g>c.b))
      const main=withPods[19].projectiles.filter(p=>p.born<19).flatMap((p,i)=>
        p.gun==='pod'?[]:[coloursWithPods[i]])
      assert.deepEqual(main,traces)
    }
  }
  assert.ok(styles[1].length>styles[0].length*1.5)
  assert.ok(styles[2].burn>styles[1].burn&&styles[1].burn>styles[0].burn)
  draw(trial('laser'),10)
  assert.equal(fx.beams.count,1)
  assert.equal(fx.traces.count+fx.muzzles.count+fx.fog.geom.drawRange.count,0)
})

test('E7 · 枪烟从枪口出发，沿气流落后、消散，跳转和倒带结果一致',()=>{
  const frames=trial('heavy'),saved=structuredClone(frames)
  function smoke(t){
    draw(frames,t)
    return fx.fog.xyz.slice(0,fx.fog.geom.drawRange.count*3)
  }
  const first=smoke(1)
  assert.ok(first.length>=9)
  assert.ok(new Vector3().fromArray(first).distanceTo(muzzle(frames[1].p[0]))<1)
  const spent=smoke(12)
  assert.equal(fx.muzzles.visible,false)
  assert.ok(spent[2]>muzzle(frames[12].p[0]).z+5)
  assert.equal(smoke(40).length,0)
  assert.equal(smoke(0).length,0)
  assert.deepEqual(smoke(12),spent)
  assert.deepEqual(frames,saved)
})

test('E7 · 亮云前的近景层保留深度遮挡，开火与实弹命中分开，回拨清空余热',()=>{
  const frames=trial('stream',false,true)
  const contact=frames.find(s=>s.contacts.length)
  draw(frames,2)
  assert.equal(fx.traces.layers.mask,2)
  assert.equal(fx.traces.material.depthTest,true)
  assert.equal(fx.heat.geom.drawRange.count,0)
  assert.ok(fx.soot.geom.drawRange.count>0)
  draw(frames,contact)
  assert.ok(fx.heat.geom.drawRange.count>1)
  assert.ok(fx.soot.rgba[0]<.18)
  assert.ok(fx.heat.mat.depthTest&&fx.soot.mat.depthTest)
  const hidden=clone(contact)
  hidden.p[0].clouded=hidden.p[1].clouded=true
  draw(frames,hidden)
  assert.equal(fx.traces.layers.mask,1)
  assert.equal(fx.heat.geom.drawRange.count,0)
  draw(frames,0)
  assert.equal(fx.heat.geom.drawRange.count+fx.soot.geom.drawRange.count,0)
})

test('E7 · 实扣机况后才亮命中标志，连射累计实伤，重炮和暂停不重复记分',()=>{
  const frames=trial('stream',false,true)
  const hits=frames.filter(s=>s.contacts.some(c=>c.part))
  const labels=[],lines=[]
  const ctx=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),fillText:value=>labels.push(value),
    moveTo:(x,y)=>lines.push(Math.hypot(x,y))
  },{get:(obj,k)=>obj[k]??(()=>{})})
  const layout=hudLayout(1280,720)
  function sight(s){
    labels.length=lines.length=0
    hitReticle(ctx,layout,s,0,0,0)
    hitCaption(ctx,layout,s,0,{barHeight:0})
    return [...labels]
  }
  const t=hits[0].tick
  assert.deepEqual(sight(replayBetween(frames[t-1],frames[t],.999)),[])
  assert.deepEqual(lines,[])
  for(const hit of hits){
    const expected='−'+(100-hit.p[1].life)
    const labels=sight(hit)
    assert.ok(labels.includes(expected))
    assert.ok(lines.slice(0,4).every(radius=>radius>12))
    assert.deepEqual(sight(hit),labels)
  }
  const laser=trial('laser',false,true)
  assert.deepEqual(sight(laser[1]),[])
  assert.deepEqual(lines,[])
})

test('E7 · 命中爆闪钉在真实弹孔，低分辨率保留亮芯，碎片与烟按历史重建',()=>{
  const frames=trial('heavy',false,true)
  const s=frames.find(f=>f.contacts.length),saved=structuredClone(s)
  const hole=contactPoint(s.contacts[0],s.p[1])
  const partial=replayBetween(frames[s.tick-1],s,.8)
  draw(frames,partial)
  assert.equal(fx.embers.count+fx.chips.count,0)
  for(const h of [400,720,1440]){
    draw(frames,s,h)
    assert.ok(fx.embers.count>=12&&fx.chips.count>0&&fx.fog.geom.drawRange.count>0)
    assert.ok(new Vector3().fromArray(fx.light.xyz).distanceTo(hole)<.001)
    const diameter=fx.light.diam[0]*h*.5*cam.projectionMatrix.elements[5]/hole.distanceTo(cam.position)
    assert.ok(diameter>=10&&diameter<34,diameter)
    const strength=fx.light.rgba[3]
    draw(frames,s,h,true)
    assert.ok(fx.light.rgba[3]<strength)
    const sparks=fx.embers.instanceMatrix.array.slice(0,16*fx.embers.count)
    draw(frames,0,h)
    assert.equal(fx.embers.visible,false)
    draw(frames,s,h,true)
    assert.deepEqual(fx.embers.instanceMatrix.array.slice(0,16*fx.embers.count),sparks)
  }
  assert.deepEqual(s,saved)
})

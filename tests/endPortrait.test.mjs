import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera,Vector3} from 'three'
import {EndInk} from '../src/endInk.ts'
import {endPortrait,placePortrait} from '../src/endPortrait.ts'
import {screenMatch} from '../src/aftermath.ts'
import {placeClose} from '../src/finaleCamera.ts'
import {matchSetup} from '../src/catalog.ts'
import {exhibition,duelOpening} from '../src/exhibition.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'
import {director} from '../src/finishStory.ts'
import {position,orientation} from '../src/core.ts'
import {noses,ends,wings,tails,fins} from '../src/planform.ts'

function take(map,seed,more={}){
  const q=new URLSearchParams({watch:'duel',ending:'1',physics:'realistic',map,seed:String(seed),...more})
  const native=duelOpening(q)
  const frames=exhibition(native.seed,matchSetup(q),native.pilots)
  const image=frames.at(-1)
  const plan=endingPlan(image,0,null,frames)
  return {frames,plan,image}
}

test('a stale, glancing or unrelated result never receives finishing light',()=>{
  const {image,plan}=take('coast',5)
  const {film}=director(plan,plan.pre,10)
  const expose=(s,age=0)=>endPortrait(s,film,age,true,false)
  assert.equal(expose(image).director,true)
  for(const age of [-.001,NaN,Infinity])assert.equal(expose(image,age),undefined)
  for(const change of [{winner:2},{winner:null},{reason:'时间结束'},{reason:'空中相撞'},{strikes:undefined},{tick:image.tick+1}])
    assert.equal(expose({...image,...change}),undefined)
  for(const tag of [{graze:true},{fatal:false}]){
    const strikes={...image.strikes}
    strikes[image.winner]={...strikes[image.winner],...tag}
    assert.equal(expose({...image,strikes}),undefined)
  }
  assert.equal(endPortrait(image,{...film,paths:undefined},0,true,false),undefined)
  assert.equal(endPortrait(image,{...film,cut:'pair'},0,true,false).director,false)
})

test('soft masks keep full source opacity until the fragment pass, not a pre-divided sprite value',()=>{
  const scene=new Scene(),cam=new PerspectiveCamera(55,16/9,.1,1e4)
  const ink=new EndInk(scene,cam).start(cam,430,460)
  ink.smoke(new Vector3(0,0,-86),9,.92,.51,.12,.9,3,0)
  assert(ink.flush())
  const drawings=scene.children.filter(m=>m.visible)
  assert.equal(drawings.length,2)
  for(const p of drawings)assert(Math.abs(p.geometry.attributes.colour.getW(0)-.9)<1e-6)
})

test('depth-tested foreground strokes cannot leak after a seek or a change of mode',()=>{
  const scene=new Scene(),cam=new PerspectiveCamera(53,16/9,.1,1e4)
  const ink=new EndInk(scene,cam)
  const visible=()=>scene.children.filter(p=>p.visible)
  for(const distance of [30,180,86,60,30,500]){
    const art=ink.start(cam,420,480)
    for(const layer of [art.smoke,art.light])layer(new Vector3(0,0,-distance),2,.9,.6,.2,.8,1,0)
    assert.equal(ink.flush(),distance<104)
    assert.equal(visible().length,distance===86?4:2)
    for(const p of visible()){
      assert.equal(p.geometry.drawRange.count,1)
      assert(p.material.depthTest&&!p.material.depthWrite)
      if(distance<=68)assert(p.layers.isEnabled(1)&&!p.layers.isEnabled(0))
      if(distance>=104)assert(p.layers.isEnabled(0)&&!p.layers.isEnabled(1))
    }
    assert.equal(ink.flush(),false)
    assert.equal(visible().length,0)
  }
})

function points(plane){
  const id=plane.jet,p=position(plane),q=orientation(plane)
  const cloud=[new Vector3(0,0,noses[id]),new Vector3(0,0,ends[id])]
  for(const sign of [1,-1]){
    for(const [x,z] of tails[id])cloud.push(new Vector3(sign*x,0,z))
    for(const [x,y,z] of fins[id])cloud.push(new Vector3(sign*x,y,z))
    for(const [x,z,w,y] of wings[id])
      for(const edge of [z,w])cloud.push(new Vector3(sign*x,y,edge))
  }
  return cloud.map(v=>v.applyQuaternion(q).add(p))
}
function same(a,b){return a.position.equals(b.position)&&a.quaternion.equals(b.quaternion)&&a.fov===b.fov}

test('directed detail keeps the penumbra, model and skyline moving inside the original shot',()=>{
  const duo={jet:'falcon',red_jet:'volt',pack:'MMMMSSLB',red_pack:'MMSLFFBB',gun:'classic',red_gun:'stream'}
  for(const [map,seed,more] of [['coast',5],['coast',31,duo],['city',11]]){
    const {image,frames,plan}=take(map,seed,more)
    const original=JSON.stringify(image)
    let changes=0
    for(const aspect of [16/9,4/3,1,320/840]){
      const narrow=Math.max(1,1.34/aspect)
      const cameras=Array.from({length:4},()=>new PerspectiveCamera(57,aspect,.35,48000))
      const [reference,render,stable,manual]=cameras
      let prior
      for(let ms=0;ms<(map==='city'?2450:700);ms+=10){
        const t=plan.pre+ms/1000
        const {film,id}=director(plan,t,10)
        const shot=endingShot(plan,frames,t),x=endPortrait(shot.image,film,ms/1000,true,false)
        if(!x?.director||!shot.close)continue
        const state=screenMatch(shot.image,film.paths,shot.effect)
        const a=state.p[id],b=state.p[1-id]
        placeClose(reference,a,b,narrow,shot.close)
        placePortrait(render,a,b,id,narrow,shot.close,x)
        placePortrait(stable,a,b,id,narrow,shot.close,{...x,quiet:true})
        placePortrait(manual,a,b,id,narrow,shot.close,{...x,director:false})
        assert(same(stable,reference)&&same(manual,reference))
        if(!ms)assert(same(reference,render))
        if(!same(reference,render))changes++
        render.updateProjectionMatrix();render.updateMatrixWorld(true)
        for(const pt of points(a)){
          const projected=pt.project(render)
          assert(Math.abs(projected.x)<.98&&Math.abs(projected.y)<.98)
        }
        if(prior){
          assert(render.quaternion.angleTo(prior.q)<1.5*Math.PI/180)
          assert(Math.abs(render.fov-prior.fov)<1.2)
        }
        prior={q:render.quaternion.clone(),fov:render.fov}
      }
    }
    if(map==='city')assert(changes>10)
    else assert.equal(changes,0)
    assert.equal(JSON.stringify(image),original)
  }
})


test('a failing tail rolls one way but the stain stays on the struck side in every view',async()=>{
  const {lastContact}=await import('../src/aftermath.ts')
  const {scarSide}=await import('../src/endGlow.ts')
  const {image,plan}=take('canyon',22)
  const mark=lastContact(image,plan.subject),path=plan.paths[plan.subject]
  const side=scarSide(path,mark)
  assert.equal(path.kind,'spiral');assert.equal(mark.surface,'tail')
  assert.equal(side,-path.side)
  const {p,q}=path.samples[0]
  const local=new Vector3(mark.x,mark.y,mark.z).sub(p).applyQuaternion(q.clone().invert())
  assert.equal(side,Math.sign(local.x))
  assert.equal(scarSide(path,{...mark,splash:true}),path.side)
  assert.equal(scarSide(path,undefined),path.side)
  for(const cam of [8,10,11,12,13,14]){
    const {film}=director(plan,plan.pre+1.34,cam)
    const {stain,site}=endPortrait(image,film,1.34,cam===10,false)
    assert.equal(stain,side)
    assert.equal(site,undefined)
  }
})

test('the rolling shot follows existing separated panels without touching the controls, frame data or contact',async()=>{
  const {fragmentPosition,splitAt}=await import('../src/wreckage.ts')
  const {image,frames,plan}=take('canyon',21)
  const source=JSON.stringify(image)
  const path=plan.paths[plan.subject]
  assert.equal(path.kind,'breakup')
  for(const aspect of [16/9,4/3,1,390/844,320/840]){
    const span=Math.max(1,1.34/aspect)
    const [base,lens,manual,safe]=Array.from({length:4},()=>new PerspectiveCamera(57,aspect,.35,48000))
    let previous,advanced=0
    for(let n=0;n<=220;n++){
      const t=plan.pre+n/100
      if(t>=plan.hero||t>=plan.duration)break
      const shot=endingShot(plan,frames,t),d=director(plan,t,10)
      if(!shot.close||d.film.cut!=='detail')continue
      const id=d.id,portrait=endPortrait(shot.image,d.film,t-plan.pre,true,false)
      const shown=shot.effect>0?screenMatch(shot.image,d.film.paths,shot.effect):shot.image
      const a=shown.p[id],b=shown.p[1-id]
      placeClose(base,a,b,span,shot.close)
      placePortrait(lens,a,b,id,span,shot.close,portrait,shot.effect)
      placePortrait(manual,a,b,id,span,shot.close,{...portrait,director:false},shot.effect)
      placePortrait(safe,a,b,id,span,shot.close,{...portrait,quiet:true},shot.effect)
      assert(same(base,manual)&&same(base,safe))
      if(n===0)assert(same(base,lens))
      if(!same(base,lens))advanced++
      if(previous){
        assert(previous.q.angleTo(lens.quaternion)<1.5*Math.PI/180)
        assert(Math.abs(previous.f-lens.fov)<1.2)
      }
      previous={q:lens.quaternion.clone(),f:lens.fov}
      if(shot.effect<splitAt)continue
      lens.updateProjectionMatrix();lens.updateMatrixWorld(true)
      for(let i=0;i<4;i++){
        const p=fragmentPosition(new Vector3(),path.origin,path.samples[0].q,i,shot.effect).project(lens)
        assert(p.z>-1&&p.z<1&&Math.abs(p.x)<.9&&Math.abs(p.y)<.9)
      }
    }
    assert(advanced>110)
  }
  assert.equal(JSON.stringify(image),source)
})

test('extra highlights are metered only on a frontal terminal detail and never change recorded markers',async()=>{
  const {crossExposure}=await import('../src/endPortrait.ts')
  const {image,plan}=take('canyon',21),original=JSON.stringify(image)
  const film=director(plan,plan.pre,10).film
  assert.equal(crossExposure(image,film,-.25,false),0)
  for(const t of [-.5,.4,NaN])assert.equal(crossExposure(image,film,t,true),0)
  for(const cut of ['hero','ride','orbit','shoulder'])assert.equal(crossExposure(image,{...film,cut},0,true),0)
  assert.equal(crossExposure(image,film,0,true),1)
  assert.equal(crossExposure(image,film,-.20,true),1)
  assert.equal(crossExposure({...image,winner:2},film,0,true),0)
  assert.equal(crossExposure(image,{...film,paths:undefined},0,true),0)
  assert.equal(JSON.stringify(image),original)
})

// The progress strip starts at 98vh - 33px here. A panel's anchor being
// on-screen is insufficient: the rotating outer edge can still disappear.
test('667×375: the actual falling mesh clears the review strip through the last millisecond',async t=>{
  const {Jet,haloMap}=await import('../src/jet.ts')
  const {Wreckage}=await import('../src/wreckage.ts')
  const {Matrix4}=await import('three')
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  globalThis.Path2D=class{moveTo(){}lineTo(){}}
  globalThis.document={createElement(){
    const canvas={},ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
      {get:(obj,k)=>obj[k]??noop})
    canvas.getContext=()=>ctx
    return canvas
  }}
  t.after(()=>{delete globalThis.Path2D;delete globalThis.document})
  const halo=haloMap(),width=667,height=375,top=height*.98-33
  const camera=new PerspectiveCamera(57,width/height,.35,48000)
  for(const [map,seed] of [['canyon',21],['coast',27]]){
    const {frames,plan,image}=take(map,seed)
    const unit=image.p[plan.subject],jet=new Jet(plan.subject,halo,unit.jet)
    jet.update(unit,1)
    const wreck=new Wreckage(jet)
    for(const lead of [.28,.14,.072,.041,.012,.001]){
      const now=plan.hero-lead,shot=endingShot(plan,frames,now)
      const {film,id}=director(plan,now,10)
      assert.equal(film.cut,'detail')
      const p=endPortrait(shot.image,film,now-plan.pre,true,false)
      const s=screenMatch(shot.image,film.paths,shot.effect)
      placePortrait(camera,s.p[id],s.p[1-id],id,1,shot.close,p,shot.effect)
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      const vp=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      wreck.pose(s.p[id],shot.effect,true);wreck.updateMatrixWorld(true)
      const point=new Vector3(),m=new Matrix4()
      let bottom=0
      for(const part of wreck.parts)for(const panel of part.children){
        if(!panel.visible)continue
        const g=panel.geometry
        m.multiplyMatrices(vp,panel.matrixWorld)
        const indices=g.index?new Set(g.index.array):Array.from({length:g.attributes.position.count},(_,i)=>i)
        for(const i of indices){
          point.fromBufferAttribute(g.attributes.position,i).applyMatrix4(m)
          bottom=Math.max(bottom,height*(1-point.y)*.5)
        }
      }
      assert(bottom>height/2&&bottom<=top-10,`seed ${seed}: ${lead}s before handoff, ${top-bottom}px clearance`)
    }
  }
})

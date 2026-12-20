import test from 'node:test'
import assert from 'node:assert/strict'
import {OrthographicCamera,Vector3} from 'three'
import {clamp,clone,create,HZ,position} from '../src/core.ts'
import {overview,placeOverhead,mapTrail,pickOverhead,crossingStatus} from '../src/overhead.ts'
import {exhibition,clipPosition} from '../src/exhibition.ts'
import {coastTour} from '../src/tour.ts'
import {arenaIds} from '../src/catalog.ts'
import {landscapes,hill} from '../src/terrain.ts'

// Use a full-length match to exercise all 9,001 frames even after a flight
// model change. The old 1237 recording now ends before the time limit.
const frames=exhibition(0)
const displays=[[320,568],[375,820],[393,820],[844,390],[640,360],[1280,720],[1366,768],
  [1920,1080],[2560,1080],[3440,1440],[3840,2160],[960,540],[600,1050],[667,375],[800,600],[1024,700]]
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)

function validate(m,tick){
  const {width:w,height:h,points,labels,length,scale,mpp}=m
  const [a,b]=labels
  const fail=reason=>assert.fail(`${w}×${h} frame ${tick} ${m.wide?'wide':'auto'} ${reason}`)
  if(Math.abs(a.x-b.x)<a.w+4&&Math.abs(a.y-b.y)<a.h+4)fail('label collision')
  if(!(mpp>0&&18*scale/mpp<Math.min(w,h)*.1))fail('aircraft size')
  const top=m.compact?45:65,bottom=m.compact?w<500?134:100:131
  for(const r of labels){
    if(r.x<0||r.x+r.w>w||r.y<top||r.y+r.h>h-bottom)fail('label outside clear area')
    for(const p of points){
      const margin=length*.62+6
      if(p.x<margin||p.x>w-margin||p.y<top+margin||p.y>h-bottom-margin)fail('clipped heading')
      if(Math.hypot(p.x-clamp(p.x,r.x,r.x+r.w),p.y-clamp(p.y,r.y,r.y+r.h))<margin)fail('label on aircraft')
    }
  }
}

test('双机俯视按 16 种窗口和两档缩放逐帧检查取景、缩放变化、标签和回放区',()=>{
  assert.equal(frames.length,9001)
  for(const [width,height] of displays)for(const wide of [false,true]){
    let prev
    for(const s of frames){
      const m=overview(s,frames,width,height,wide)
      validate(m,s.tick)
      if(prev)assert.ok(Math.abs(m.mpp/prev-1)<.014)
      prev=m.mpp
    }
  }
})

test('俯视滚轮切广域时只变取景，机体尺寸、抬升高度不变，屏幕轮廓随地图缩小',()=>{
  for(const [w,h] of displays)for(const gap of [0,40,95,220,2800,10000]){
    const s=clone(frames[0])
    Object.assign(s.p[1],{x:s.p[0].x+gap,z:s.p[0].z+gap*.5})
    const auto=overview(s,[s],w,h),wide=overview(s,[s],w,h,true)
    close(auto.scale,wide.scale)
    close(auto.lift,wide.lift)
    close(auto.length,wide.length*1.55)
    close(auto.length*auto.mpp,18*auto.scale)
    close(wide.length*wide.mpp,18*wide.scale)
    for(const id of [0,1]){
      const b=wide.labels[id]
      assert.equal(pickOverhead(wide,b.x+b.w/2,b.y+b.h/2),id)
    }
  }
})

test('开局和最接近时的正交投影与屏幕标记对齐，向北向右的比例相同',()=>{
  const cam=new OrthographicCamera(-1,1,1,-1,1,48000)
  for(const tick of [0,39,1082,1426,frames.length-1])for(const wide of [false,true]){
    const s=frames[tick],m=overview(s,frames,1280,720,wide)
    placeOverhead(cam,m,s)
    for(const id of [0,1]){
      const world=position(s.p[id])
      world.y+=m.lift
      const v=world.project(cam)
      close((1+v.x)*640,m.points[id].x)
      close((1-v.y)*360,m.points[id].y)
      assert.ok(Math.abs(v.z)<1)
    }
    const north=new Vector3(m.cx,0,m.cz-100).project(cam)
    const east=new Vector3(m.cx+100,0,m.cz).project(cam)
    close(north.y*360,100/m.mpp)
    close(east.x*640,100/m.mpp)
  }
})

test('六张地图俯视均高于外围山峰，低飞时双机标记与模型仍重合',()=>{
  const cam=new OrthographicCamera(-1,1,1,-1,1,48000)
  for(const map of arenaIds){
    let peak=0
    for(const h of landscapes[map]){
      for(let x=-24;x<=24;x++)for(let z=-24;z<=24;z++){
        peak=Math.max(peak,hill(h,h[0]+h[2]*x/24,h[1]+h[3]*z/24))
      }
    }
    const s=create(false,1237,{map})
    s.p[0].y=19
    s.p[1].y=30
    for(const wide of [false,true])for(const [w,h] of [[1280,720],[375,812]]){
      const m=overview(s,[s],w,h,wide)
      placeOverhead(cam,m,s)
      assert.ok(cam.position.y-cam.near>peak,map)
      for(const id of [0,1]){
        const world=position(s.p[id])
        world.y+=m.lift
        if(map!=='coast')assert.ok(world.y-m.scale*10>peak,map)
        const v=world.project(cam)
        close((1+v.x)*w/2,m.points[id].x)
        close((1-v.y)*h/2,m.points[id].y)
        assert.ok(Math.abs(v.z)<1)
        assert.equal(pickOverhead(m,m.points[id].x,m.points[id].y),id)
      }
    }
  }
})

test('升降、切换关注对象和拖拽回放不引起地图偏移或意外变焦',()=>{
  const s=clone(frames[1426])
  const m=overview(s,frames,1280,720)
  s.p[0].y=12;s.p[1].y=3612;s.p[1].yaw+=1.5
  const again=overview(s,frames.slice(0,s.tick+1),1280,720)
  assert.deepEqual(again.points,m.points)
  assert.deepEqual(again.labels,m.labels)
  close(again.mpp,m.mpp)
  close(overview(s,frames,1280,720,true).mpp,1.55*m.mpp)
})

test('两架飞机上下重叠时各自保留独立的点击区，空白处不会换机',()=>{
  const s=create(false,991)
  Object.assign(s.p[1],{x:s.p[0].x,z:s.p[0].z,y:s.p[0].y+204})
  for(const [w,h] of displays){
    const m=overview(s,[s],w,h)
    validate(m,0)
    assert.deepEqual(m.points[0],m.points[1])
    for(const id of [0,1]){
      const l=m.labels[id]
      assert.equal(pickOverhead(m,l.x+l.w*.5,l.y+l.h*.5),id)
    }
    assert.equal(m.crossing.delta,-204)
    assert.equal(pickOverhead(m,2,2),null)
  }
  const opening=overview(frames[0],frames,1280,720)
  opening.points.forEach((p,id)=>assert.equal(pickOverhead(opening,p.x,p.y),id))
})

test('交汇提示记录水平最近时的带符号高度差，保持一小段时间并自然消失',()=>{
  // Use a controlled crossing. Changes to aircraft damage can change the
  // route (or end the match early) in the full exhibition tested above.
  const pass=Array.from({length:181},(_,tick)=>{
    const s=create()
    s.tick=tick
    Object.assign(s.p[0],{x:0,y:816,z:(tick-40)*3})
    Object.assign(s.p[1],{x:0,y:850+(tick-40),z:(40-tick)*3})
    return s
  })
  assert.equal(crossingStatus(pass[0],pass),null)
  assert.deepEqual(crossingStatus(pass[40],pass),{delta:-34,alpha:1})
  assert.deepEqual(crossingStatus(pass[100],pass),{delta:-34,alpha:1})
  assert.ok(crossingStatus(pass[124],pass).alpha<1)
  assert.equal(crossingStatus(pass[180],pass),null)
})

test('俯视航迹只画过去六秒，在重生或断帧处停止，不会跳到后续分支',()=>{
  const s=frames[1426],m=overview(s,frames,1280,720)
  const path=mapTrail(s,frames,0,m)
  assert.ok(path.length>=90&&path.length<=91)
  assert.ok(path.every(k=>k.tick<=s.tick&&k.tick>=s.tick-6*HZ))
  assert.equal(path.filter(k=>k.tick%HZ===0).length,6)
  assert.deepEqual(path,mapTrail(s,frames.slice(0,s.tick+1),0,m))
  const gap=frames.slice()
  delete gap[1424]
  assert.equal(mapTrail(s,gap,0,m).length,1)
  gap[1424]=clone(frames[1424])
  gap[1424].p[0].x+=1500
  assert.equal(mapTrail(s,gap,0,m).length,1)
})

test('低空试飞采用单机尺寸，隐去的对手不影响构图',()=>{
  const tour=coastTour()
  for(const tick of [0,850,1315,1422,1800]){
    const s=clone(tour.frames[tick])
    const m=overview(s,tour.frames,1280,720)
    assert.equal(m.crossing,null)
    assert.ok(m.length>80&&m.length<115)
    close(m.points[0].x,640)
    Object.assign(s.p[1],{x:9999,y:9999,z:9999})
    const other=overview(s,tour.frames,1280,720)
    close(m.mpp,other.mpp)
    assert.deepEqual(m.points[0],other.points[0])
    assert.deepEqual(m.labels[0],other.labels[0])
  }
})

test('观战链接可以从指定秒数播放或停在指定帧，越界时不会读到空帧',()=>{
  const q=text=>clipPosition(new URLSearchParams(text),12,frames.length-1)
  assert.deepEqual(q('at=19.5'),{tick:1170,paused:false})
  assert.deepEqual(q('frame=39&at=29'),{tick:39,paused:true})
  assert.deepEqual(q('frame=99999'),{tick:9000,paused:true})
  assert.deepEqual(q('at=-20'),{tick:0,paused:false})
  assert.deepEqual(q('frame=x&at=bad'),{tick:12,paused:false})
})

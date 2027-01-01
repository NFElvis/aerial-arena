import test from 'node:test'
import assert from 'node:assert/strict'
import {Radar,contact} from '../../src/radar.ts'
import {hudLayout} from '../../src/hudCanvas.ts'
import {Spectator15,layout15,spread15,subject15} from '../../src/raid/spectator15.ts'

function formation(b,r){
  const crew=(n,name)=>Array.from({length:n},(_,i)=>({name:name+(i+1)}))
  return {config:{team:Array(b),rivals:Array(r),roster:crew(b,'高空'),redRoster:crew(r,'远海')},
    tick:1,network:{},events:[],projectiles:[],
    p:Array.from({length:b+r},()=>({life:100,jet:'falcon',map:'coast',x:0,z:0,yaw:0})),
    sides:Array.from({length:b+r},(_,i)=>i>0&&i<=b?1:0)}
}

test('R15 观赛 · 九种阵容、所有机位按物理席位取实际驾驶员，旧片无名时展示机型',()=>{
  for(const b of [1,2,3])for(const r of [1,2,3]){
    const s=formation(b,r)
    for(const [i,p] of s.p.entries()){
      const blue=i>0&&i<=b,n=i===0?1:blue?i:i-b+1
      const who=subject15(s,{focus:i,mode:'chase'})
      assert.equal(who.id,i)
      assert.equal(who.unit,(blue?'蓝 ':'红 ')+n)
      assert.equal(who.title,(blue?'高空':'远海')+n)
      assert.equal(who.subtitle,'隼影  ·  追尾')
      p.life=0
      assert.equal(subject15(s,{focus:i,mode:'portrait'}).unit,who.unit)
      assert.match(subject15(s,{focus:i,mode:'portrait'}).subtitle,/出局/)
    }
    delete s.config.redRoster;s.p[0].life=100
    const old=subject15(s,{focus:0,mode:'chase',cockpitView:'cockpit'})
    assert.equal(old.title,'A-01 隼影')
    assert.equal(old.subtitle,'座舱视角')
  }
})

test('R15 观赛 · 指定弹与渲染弹不同时以实际画面为准，零号弹与已出局发射人都有效',()=>{
  const s=formation(3,3)
  s.p[0].life=0
  s.projectiles=[{id:8,owner:1,target:5,kind:'chaser'},{id:0,owner:0,target:3,kind:'chaser'}]
  const lens={focus:2,mode:'missile',projectile:8,renderedProjectile:0}
  const who=subject15(s,lens)
  assert.equal(who.id,0)
  assert.equal(who.title,'远海1')
  assert.match(who.subtitle,/随弹 → 蓝 3.*出局/)
  for(const cam of [{...lens,renderedProjectile:9},{...lens,mode:'track'},{...lens,renderedProjectile:undefined}]){
    const a=subject15(s,cam)
    assert.equal(a.id,2);assert.equal(a.round,undefined)
    assert.doesNotMatch(a.subtitle,/随弹/)
  }
})

test('R15 观赛 · 导播台实际尺寸、阵容条、超宽和触控横屏留白，机位卡与地图可独立关闭',()=>{
  const cases=[
    [2560,1440,775,1286],[1920,1080,455,926],[1440,900,215,746],[1280,720,135,566],
    [1024,600,20,446],[910,560,18,406],[854,480,17,355],[667,375,13,260],[568,320,11,180],
    [390,844,8,580]
  ]
  for(const [w,h,left,top] of cases)for(const radar of [true,false])for(const labels of [true,false]){
    const edge={left,top}
    const lineup=w>=870&&h>=560?Math.max(136,h*.2)+142:0
    const {scope,boxes,visible}=layout15(w,h,edge,radar,labels,lineup)
    assert.equal(visible,radar,w+' px')
    assert.equal(boxes.length,Number(radar)+Number(labels))
    if(radar)assert.ok(scope.radius<=hudLayout(w,h,true).radius)
    for(const b of boxes){
      assert.ok(b.x-b.w/2>=0&&b.x+b.w/2<=w)
      assert.ok(b.y-b.h/2>=lineup&&b.y+b.h/2<=h)
      assert.ok(b.y+b.h/2<=top||b.x+b.w/2<=left)
    }
  }
})

test('R15 观赛 · 保留原雷达的两种比例和朝向；贴近与远距同向飞机的符号避开中心',()=>{
  assert.ok(Radar.prototype.draw)
  const a={x:0,z:0,yaw:0,map:'coast'}
  assert.equal(contact(a,{x:0,z:-2000},100).edge,false)
  assert.equal(contact({...a,map:'pillars'},{x:0,z:-2000},100).edge,true)
  const one=contact(a,{x:1000,z:0},100)
  const [u]=spread15([one],100,7)
  assert.equal(u.x,one.x);assert.equal(u.y,one.y)
  for(const r of [28,44,66,110])for(const z of [0,-6000]){
    const dots=Array.from({length:6},()=>contact(a,{x:0,z},r))
    const markers=spread15(dots,r,Math.min(7,r*.1))
    for(const [i,m] of markers.entries()){
      assert.deepEqual(m.origin,dots[i])
      const d=Math.hypot(m.x,m.y)
      assert.ok(d>5&&d<=r-5)
      if(z)assert.ok(Math.abs(d-(r-7))<1e-5)
      for(const n of markers.slice(0,i))assert.ok(Math.hypot(m.x-n.x,m.y-n.y)>4)
    }
  }
})

test('R15 观赛 · 同帧触地和击落均可读；后续发射不抢占，重播跳转清空',()=>{
  const scope=new Spectator15(),s=formation(2,3)
  s.events=[{type:'kill',actor:0,target:2},{type:'crash',actor:4,target:4,detail:'触地'}]
  scope.sample(s)
  s.tick=2;s.events=[{type:'launch',actor:1,target:3}];scope.sample(s)
  assert.match(scope.loss(90),/红 1 击落 蓝 2.*红 3 触地/)
  assert.equal(scope.loss(143),'')
  scope.reset();assert.equal(scope.loss(2),'')
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera} from 'three'
import {wingRows14,unit14} from '../../src/raid/tactics14.ts'
import {drawContacts14} from '../../src/raid/contacts14.ts'
import {hudLayout} from '../../src/hudCanvas.ts'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'

const engine=await loadEngine(await buildEngine())
const team=n=>Array.from({length:n},(_,i)=>({jet:['falcon','volt','raven'][i],gun:'classic',pack:'MMMMSSLB',missile:'standard'}))
const create=(n=3,m=3)=>engine.createRaid({rules:'R14',team:team(n),...m?{rivals:team(m),boss:'spar'}:{boss:'ace'},seed:51001,limit:14400})
const rows=(s,i)=>wingRows14(s,i).map(t=>[t.unit,t.request,t.reply])
const commands=s=>s.p.map(()=>({}))

test('R14 · 双方请求只见本队，红方零号是长机，真正回话前不报接应',()=>{
  const s=create(),first=commands(s)
  first[0]={request:'help',order:'cover'}
  first[1]={request:'focus',targetId:4,order:'split'}
  engine.stepRaid(s,first)
  assert.equal(s.target[1],4)
  assert.deepEqual(rows(s,0),[['红一','求援',''],['红二','',''],['红三','','']])
  assert.deepEqual(rows(s,2),[['蓝一','集火 红二',''],['蓝二','',''],['蓝三','','']])
  for(let i=1;i<6;i++)engine.stepRaid(s,commands(s))
  const next=commands(s)
  next[4]={radio:{intent:'cover',tag:'接应一号'}}
  next[3]={radio:{intent:'engage',tag:'集火红二'}}
  engine.stepRaid(s,next)
  assert.deepEqual(rows(s,0)[1],['红二','','接应一号'])
  assert.deepEqual(rows(s,1)[2],['蓝三','','集火红二'])
  assert.ok(wingRows14(s,1,false).every(t=>!t.request&&!t.reply))
  assert.deepEqual(wingRows14(s,4).filter(t=>t.leader).map(t=>t.i),[0])
  s.tick+=120
  assert.equal(rows(s,0)[1][2],'')
  assert.equal(rows(s,1)[0][1],'集火 红二')
  s.p[4].life=0
  assert.equal(rows(s,1)[0][1],'')
  s.tick=361
  assert.equal(rows(s,0)[0][1],'')
})

test('R14 · 不对称、切换视角和余烬战均按原座位递补，不向对手暴露电台',()=>{
  for(const n of [1,2,3])for(const m of [0,1,2,3]){
    const s=create(n,m)
    const a=wingRows14(s,1),b=wingRows14(s,0)
    assert.equal(a.length,n===1?0:n);assert.equal(b.length,m<=1?0:m)
    if(n>1)s.comms[2]={tag:'接应一号',intent:'cover',tick:0}
    if(m>1)s.comms[n+1]={tag:'躲避来弹',intent:'evade',tick:0}
    assert.ok(rows(s,1).every(x=>!x.includes('躲避来弹')))
    assert.ok(rows(s,0).every(x=>!x.includes('接应一号')))
    if(m>1){
      s.p[0].life=0
      const lead=wingRows14(s,n+1).find(t=>t.leader)
      assert.equal(lead.i,n+1);assert.ok(lead.successor);assert.equal(lead.unit,'红二')
    }
    if(n>1){
      s.p[1].life=0
      const lead=wingRows14(s,2).find(t=>t.leader)
      assert.equal(lead.i,2);assert.ok(lead.successor);assert.equal(lead.unit,m?'蓝二':'二号')
    }
    if(!m)assert.equal(unit14(s,0),'余烬')
  }
})

const canvas=()=>{
  const labels=[]
  const c=new Proxy({labels,measureText:t=>({width:[...t].length*11}),
    fillText(text,x,y){labels.push({text,x,y})}},{get:(o,k)=>o[k]??(()=>{})})
  return c
}
test('R14 · 编队交会时优先标记当前目标，标签避让准星、相互不叠，失去目视后撤掉方位',()=>{
  for(const [w,h,touch] of [[1440,900,false],[1024,600,false],[844,390,true],[667,375,true],[390,844,true]]){
    globalThis.innerWidth=w;globalThis.innerHeight=h
    const s=create(),cam={focus:1,mode:'chase'},camera=new PerspectiveCamera(56,w/h,.1,13000)
    const layout=hudLayout(w,h,false,touch),pilot={layout,visible:true,lock:1,locked:true,nose:{x:w/2,y:h/2}}
    s.target[1]=5
    for(const [i,a] of s.p.entries()){
      Object.assign(a,{x:i===1?0:(i-3)*5,y:0,z:i===1?0:-1120})
      if(!s.sides[i])s.network.lines[1][i].sight={tick:0}
    }
    const c=canvas()
    drawContacts14(c,s,cam,camera,false,pilot)
    assert.ok(c.labels[0]?.text.includes('红三'),w+' × '+h+' '+JSON.stringify(c.labels))
    for(const [k,t] of c.labels.entries()){
      assert.ok(t.x>=0&&t.x<=w&&t.y>0&&t.y<h)
      assert.ok(Math.hypot(t.x-w/2,t.y-h/2)>30)
      for(const q of c.labels.slice(k+1))assert.ok(Math.abs(t.y-q.y)>17||Math.abs(t.x-q.x)>=(q.text.length+t.text.length)*5.5)
    }
    // Include the radar, both side tapes, screen corners and the
    // narrow gap between the touch controls. Other names may yield.
    for(let i=0;i<=20;i++)for(let j=0;j<=20;j++){
      for(const [index,a] of s.p.entries())if(index!==1)
        Object.assign(a,{x:(i/20-.5)*1000*w/h+index*5,y:(j/20-.5)*1000,z:-1000})
      const edge=canvas()
      drawContacts14(edge,s,cam,camera,false,pilot)
      assert.ok(edge.labels[0]?.text.includes('红三'),[w,h,i,j].join(','))
    }
    s.network.lines[1][5].sight=null
    const blind=canvas()
    drawContacts14(blind,s,cam,camera,false,{...pilot,visible:false})
    assert.ok(blind.labels.every(t=>!t.text.includes('红三')))
  }
})

test('R14 · 余烬飞越上缘时方位箭头避开血条和阶段名称',()=>{
  for(const [w,h] of [[1440,900],[844,390],[667,375]]){
    globalThis.innerWidth=w;globalThis.innerHeight=h
    const s=create(1,0),camera=new PerspectiveCamera(56,w/h,.1,13000)
    Object.assign(s.p[1],{x:0,y:2000,z:0,clouded:false})
    Object.assign(s.p[0],{x:0,y:3200,z:-1000,clouded:false})
    const c=canvas(),positions=[]
    c.translate=(x,y)=>positions.push([x,y])
    drawContacts14(c,s,{focus:1,mode:'chase'},camera,false,
      {layout:hudLayout(w,h,false,h<530),visible:true,locked:false,lock:0})
    assert.equal(positions.length,1)
    const [,y]=positions[0]
    assert.ok(h<530?y>=90&&y<99:y>190)
    assert.ok(c.labels[0].text.includes('余烬'))
  }
})

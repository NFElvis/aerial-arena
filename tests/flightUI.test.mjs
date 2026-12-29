import test from 'node:test'
import assert from 'node:assert/strict'
import {create,HZ} from '../src/core.ts'
import {arenaIds,gunIds,missileIds,guns,missiles,capacity} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {applyWear,components,remaining} from '../src/damage.ts'
import {conditionInk,diagram,diagramSvg,damageLevel} from '../src/airframeDiagram.ts'
import {hudLayout} from '../src/hudCanvas.ts'
import {headingOf,pitchMarks,flightPathMark} from '../src/flightInstruments.ts'
import {replayAtTop} from '../src/reviewLook.ts'
import {conditionHud,inventory} from '../src/conditionHud.ts'
import {gunStats} from '../src/preparation.ts'
import {packDetail} from '../src/packEditor.ts'
import {glyph,grazePoints,pointsByCard,primaryIds,specials} from '../src/payload.ts'
import {callout,markerArea} from '../src/flightLabels.ts'
import {chartOffset,chartRange,TerrainChart} from '../src/contours.ts'
import {Radar,contact} from '../src/radar.ts'
import {defaults,legends} from '../src/bindings.ts'
import {Hud} from '../src/hud.ts'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
const spawn=(map='coast',jet='falcon')=>create(false,0,{map,physics:'realistic',blue:{jet}})

test('前视和低头检查的回放栏位置不同，临界附近微调视角不会来回切换',()=>{
  let top=false
  for(const [pitch,expected] of [[0,true],[.47,true],[.57,false],[.84,false],[.46,false],[.41,true],[.48,true]]){
    top=replayAtTop(pitch,top)
    assert.equal(top,expected)
  }
})

test('座舱只有回放栏实际停靠的一侧需要留空，收起后释放空间',()=>{
  const upper={left:632,bottom:127}
  const layout=hudLayout(960,540,true)
  // Sample just inside the bar's left edge, away from the status display.
  const high=markerArea(layout,648,79,upper),low=markerArea(layout,648,79)
  const folded=markerArea(layout,648,0)
  assert.ok(high.top>upper.bottom&&low.top===folded.top)
  assert.ok(high.bottom===folded.bottom&&low.bottom<folded.bottom)
  assert.deepEqual(markerArea(layout,480,79,upper),markerArea(layout,480,0))
})

test('航迹圈和三条短线共用深色描边，保留原投影坐标、线宽和近距离小点',()=>{
  const strokes=[],fills=[]
  let path=[]
  const g={
    beginPath(){path=[]},arc(x,y,r){path.push(['arc',x,y,r])},
    moveTo(x,y){path.push(['m',x,y])},lineTo(x,y){path.push(['l',x,y])},
    stroke(){strokes.push({ink:this.strokeStyle,width:this.lineWidth,path:[...path]})},
    fill(){fills.push(this.fillStyle)}
  }
  flightPathMark(g,610.5,250,false)
  assert.equal(strokes.length,2)
  assert.ok(strokes[0].width>strokes[1].width&&strokes[0].ink!==strokes[1].ink)
  assert.deepEqual(strokes[0].path,strokes[1].path)
  assert.deepEqual(strokes[1],{ink:'#bad3ff',width:1.7,path:[
    ['arc',610.5,250,6],['m',595.5,250],['l',604.5,250],
    ['m',616.5,250],['l',625.5,250],['m',610.5,244],['l',610.5,238]
  ]})
  flightPathMark(g,619,270,true)
  assert.deepEqual(strokes[2],{ink:'#142033',width:1.4,path:[['arc',619,270,3]]})
  assert.deepEqual(fills,['#bad3ff'])
})

test('五种俯视图按各自翼型绘制，左右、尾部、机身和动力分区独立',()=>{
  const svgs=new Set()
  for(const jet of jetIds){
    const {parts,center,size}=diagram(jet)
    assert.deepEqual(new Set(parts.map(p=>p.part)),new Set(components))
    for(const part of parts){
      assert.ok(part.points.length>=3)
      for(const [x,z] of part.points){
        assert.ok(Math.abs(x)<=size*.56&&Math.abs(z-center)<=size*.56)
        if(part.part==='port')assert.ok(x<=0)
        if(part.part==='starboard')assert.ok(x>=0)
      }
    }
    svgs.add(diagramSvg(jet))
    for(const part of components){
      const a=spawn('coast',jet).p[0]
      applyWear(a,{[part]:2})
      assert.equal(remaining(a,part),Math.round((1-damageLevel(a,part))*100))
      assert.match(diagramSvg(jet,a),new RegExp(conditionInk(.1)))
      applyWear(a,{[part]:78})
      assert.equal(damageLevel(a,part),1)
      for(const other of components)if(other!==part)assert.equal(damageLevel(a,other),0)
      assert.match(diagramSvg(jet,a),new RegExp(conditionInk(1)))
    }
  }
  assert.equal(svgs.size,5)
  const classic={realistic:false,hull:0,engine:.45}
  assert.equal(damageLevel(classic,'hull'),.45)
  assert.equal(damageLevel(classic,'engine'),.45)
})

test('环形雷达、北向和前进方向在一整圈内一致，距离只使用水平位置',()=>{
  for(const map of arenaIds){
    const a=spawn(map).p[0],range=chartRange(map)
    assert.equal(range,map==='pillars'?1800:3300)
    for(let degrees=-360;degrees<=360;degrees+=15){
      a.yaw=-degrees*Math.PI/180
      const ahead=chartOffset(-Math.sin(a.yaw),-Math.cos(a.yaw),a.yaw)
      near(ahead.x,0);near(ahead.y,-1)
      const right=chartOffset(Math.cos(a.yaw),-Math.sin(a.yaw),a.yaw)
      near(right.x,1);near(right.y,0)
      const north=contact(a,{x:a.x,y:12000,z:a.z-range*.5},80)
      near(north.x,40*Math.sin(a.yaw));near(north.y,-40*Math.cos(a.yaw))
      near(north.distance,range*.5);assert.ok(!north.edge)
      const far=contact(a,{x:a.x+2*range,z:a.z},80)
      assert.ok(far.edge);near(Math.hypot(far.x,far.y),73)
      assert.ok(Math.min(Math.abs(headingOf(a.yaw)-(degrees+360)%360),Math.abs(headingOf(a.yaw)-360))<1e-5)
    }
  }
})

test('雷达地形平移与转动不重采样，换图、离开缓存区和显著高度变化会重画',()=>{
  const field=new Float32Array(704*704).fill(215)
  let paints=0,angle,rgba
  const tile={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(i){paints++;rgba=i.data.slice(0,4)},save(){},restore(){},setTransform(){},fillRect(){}}
  const map=new TerrainChart({getContext:()=>tile})
  const g=new Proxy({rotate:t=>angle=t},{get:(o,k)=>o[k]??(()=>{})})
  const a=spawn().p[0],draw=()=>map.draw(g,a,110,120,78,field)
  draw();assert.equal(paints,1)
  assert.ok(rgba[2]>rgba[0])
  a.x+=100;a.z-=60;a.yaw=-.95;a.y+=10
  draw();assert.equal(paints,1);near(angle,a.yaw)
  a.map='city';draw();assert.equal(paints,2)
  a.z+=790;draw();assert.equal(paints,3)
  a.y=160;draw();assert.equal(paints,4);assert.ok(rgba[0]>rgba[2])
  a.y+=43;draw();assert.equal(paints,4)
  map.draw(g,a,110,120,78,field.slice());assert.equal(paints,5)
})

test('回放与转向历史绝不读取之后的帧，越过回放起点可以缺帧',()=>{
  const frame=spawn(),layout=hudLayout(1280,720,true),radar=new Radar()
  frame.tick=80
  const samples=[]
  const history=new Proxy([],{
    get:(t,k)=>{
      const i=Number(k)
      assert.ok(i>=0&&i<frame.tick)
      samples.push(i)
      return i<20?undefined:frame
    }
  })
  const g=new Proxy({},{get:(o,k)=>o[k]??(()=>{})})
  radar.draw(g,frame,0,history,layout,false)
  assert.ok(samples.length>4)
  assert.equal(Math.max(...samples),68)
})

test('俯仰刻度与视野缩放联动，机头抬起时地平线下移',()=>{
  const rad=Math.PI/180
  for(const focal of [290,540,1180]){
    const level=pitchMarks(0,focal,95)
    near(level.find(p=>p.degree===0).y,0)
    const raised=pitchMarks(5*rad,focal,135)
    near(raised.find(p=>p.degree===5).y,0)
    near(raised.find(p=>p.degree===0).y,focal*Math.tan(5*rad))
    const nearlyVertical=pitchMarks(-89*rad,focal,92)
    assert.ok(nearlyVertical.every(p=>p.degree>=-90&&Math.abs(p.y)<=92))
  }
})

test('机体图下方的容量、双联组数和冷却从当前挂载读取',()=>{
  for(const gun of gunIds)for(const missile of missileIds){
    const a=create(false,0,{blue:{gun,missile}}).p[0]
    const [first,second,third]=inventory(a,1300,false)
    assert.equal(first.value,guns[gun].clip)
    assert.equal(first.name,guns[gun].name)
    assert.equal(second.value,capacity(gun)/missiles[missile].cost)
    assert.equal(second.name,missiles[missile].name)
    assert.equal(third.value,a.flares)
    a.reload=HZ*2;a.flareCD=HZ;a.recycle=3*HZ
    const update=inventory(a,900,false)
    assert.equal(update[0].status,'装填 2.0s')
    assert.equal(update[1].status,'3.0s')
    assert.equal(update[2].status,'1.0s')
  }
})

test('整备卡读取八格实际伤害、射程和锁定时间，明确双发、擦伤和吊舱的计算单位',()=>{
  for(const id of primaryIds){
    const stats=Object.fromEntries(gunStats(id))
    assert.equal(stats.射程,guns[id].range+' m')
    assert.equal(stats.容量,guns[id].clip)
    if(id!=='laser')assert.equal(stats.单发,guns[id].damage)
  }
  for(const id of specials){
    const {type,note}=packDetail(glyph[id]),m=missiles[id]
    assert.ok(type.includes(String(pointsByCard[id])))
    assert.ok(note.includes(String(m.range))&&note.includes(Number((m.lock/HZ).toFixed(2))+' 秒'))
  }
  assert.ok(packDetail('N').type.includes('擦伤 '+grazePoints))
  assert.ok(packDetail('D').type.includes('两拍各 '+pointsByCard.twin))
  assert.ok(packDetail('P').type.includes('每对 '+2*guns.pod.damage))
  assert.equal(Object.fromEntries(gunStats('heavy',true)).单发,17)
  for(const key of ['P','F','R','L']){
    assert.match(packDetail(key).note,/E5/)
    assert.doesNotMatch(packDetail(key,true).note,/E5/)
  }
})

test('星弦与流光分别显示热量和过热时长，主炮冷却不盖住敌方锁定，双岚显示自己的开关与装填',()=>{
  const gradient=()=>({addColorStop(){}})
  const lines=[]
  const g=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,fillText:(...line)=>lines.push(line)},
    {get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>g},legends({...defaults(),swapPod:'KeyU'}))
  for(const gun of ['laser','stream']){
    const s=create(false,0,{physics:'realistic',blue:{gun,pack:'PPMMSSLB'}})
    const [a,b]=s.p
    const draw=(width=1280,height=720,touch=false)=>{
      lines.length=0
      const view={width,height,glance:false,project:()=>({x:width*.5,y:height*.41,back:false})}
      hud.draw(s,view,0,0,['你','雏燕'],false,false,false,[],0,touch)
      return lines.map(([text])=>text).join('|')
    }
    Object.assign(a,{heat:80,focusHits:4,podLinked:true})
    const row=inventory(a,null,false)[0]
    assert.match(row.status,/热80%/)
    if(gun==='laser')assert.match(row.status,/聚焦2/)
    assert.ok(draw().includes('U  双岚 联动  '+guns.pod.clip))
    Object.assign(a,{overheat:HZ*2,spareReload:HZ,podLinked:false})
    const text=draw()
    assert.ok(text.includes(guns[gun].name+'过热'))
    assert.ok(text.includes('过热 2.0s')&&text.includes('双岚 关闭  装填 1.0s'))
    b.lock=missiles[b.missile].lock
    assert.ok(draw().includes('本机已被锁定'))
    for(const [w,h] of [[320,640],[540,360],[844,390]]){
      draw(w,h,true)
      const [,x,y,maxWidth]=lines.find(([text])=>text.startsWith('双岚 关闭'))
      const layout=hudLayout(w,h,false,true)
      assert.ok(maxWidth<=layout.width&&x-maxWidth>=0&&x<=w&&y>0&&y<=layout.bottom)
    }
  }
})

test('迎面交汇的名称和距离避开中央机头、鼠标圈与两侧读数',()=>{
  for(const [w,h] of [[390,844],[844,390],[1280,720],[1920,1080]]){
    const l=hudLayout(w,h)
    const aim={x:w/2,y:h*.41},goal={x:w/2+8,y:h*.41-2}
    const d=l.tapeOffset
    const tapes=[{x:w/2-d,y:h*.442},{x:w/2+d,y:h*.442}]
    for(const offset of [-51,-34,-8,0,9,43,61]){
      const x=w/2+offset
      const p=callout(x,aim.y-12,20,l,tapes,[aim,goal],h-80)
      assert.ok(p)
      const cx=p.x+p.dir*p.span/2
      assert.ok(cx-p.span/2>=0&&cx+p.span/2<=w)
      for(const target of [aim,goal,...tapes])
        assert.ok(Math.abs(cx-target.x)>=p.span/2+25||Math.abs(p.y-target.y)>41)
    }
  }
})

test('小横屏交汇时，机名和距离给警告、摇杆上方的仪表留空',()=>{
  for(const [w,h] of [[540,360],[640,360],[740,416],[844,390],[932,430]]){
    for(const watch of [true,false]){
      const l=hudLayout(w,h,watch,!watch,watch?74:0)
      if(!watch||w<740){
        assert.ok(w/2-l.tapeLimit-32>l.rx+l.radius)
        assert.ok(w/2+l.tapeLimit+32<l.right-l.width)
        assert.ok(l.tapeOffset>=80)
      }
      const marks=[{x:w*.5,y:h*.41}]
      const tapes=[-1,1].map(side=>({x:w*.5+side*l.tapeOffset,y:h*.442}))
      for(const warning of [{y:.245*h,half:53,height:18},{y:.245*h+12,half:172,height:28}]){
        const x=w*.5-14
        const p=callout(x,.41*h,20,l,tapes,marks,markerArea(l,x,74).bottom,warning)
        assert.ok(p)
        const cx=p.x+p.dir*p.span/2
        assert.ok(Math.abs(cx-w/2)>=warning.half+p.span/2||Math.abs(p.y-warning.y)>=warning.height+18)
      }
    }
  }
})

test('雷达刻度随尺寸更新，五机轮廓跨换机和受损状态保留矢量路径',t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'Path2D')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'Path2D',prior);else delete globalThis.Path2D})
  let ticks=0,shapes=0
  globalThis.Path2D=class {
    constructor(d){
      if(d===undefined)ticks++
      else {assert.match(d,/^M[-.0-9 L]+Z$/);shapes++}
    }
    moveTo(){} lineTo(){}
  }
  const gradient=()=>({addColorStop(){}})
  const g=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>g},legends(defaults()))
  const view={width:1280,height:720,glance:false,project:()=>({x:640,y:295,back:false})}
  function render(jet,damaged){
    const s=spawn('coast',jet)
    if(damaged)applyWear(s.p[0],{port:44})
    hud.draw(s,view,0,0,['你','雏燕'],false,false,false,[],0,false)
  }
  for(const jet of jetIds)render(jet,false)
  const count=jetIds.reduce((sum,id)=>sum+diagram(id).parts.length,0)
  assert.equal(shapes,count);assert.equal(ticks,1)
  for(const jet of jetIds)render(jet,true)
  assert.equal(shapes,count);assert.equal(ticks,1)
  view.width=844;view.height=390
  render('falcon',false)
  assert.equal(shapes,count);assert.equal(ticks,2)
})

test('常用窗口、横竖屏和触控布局为边角仪表及回放操作留空',()=>{
  for(const [w,h] of [[320,640],[390,844],[540,360],[628,779],[740,416],[800,480],[844,390],[1024,768],[1280,720],[1920,1080],[2560,1080]]){
    for(const [watch,touch] of [[true,false],[false,false],[false,true]]){
      const l=hudLayout(w,h,watch,touch,102)
      assert.ok(l.rx-l.radius>=6&&l.ry-l.radius>0)
      assert.ok(l.rx+l.radius<l.right-l.width)
      if(touch)assert.ok(l.bottom<h-110)
      if(watch&&w<740)assert.ok(l.bottom<h-102)
      if(watch&&w>=740){
        assert.ok(l.right-l.width>=w*.77)
        assert.ok(l.rx+l.radius<=w*.23)
      }
      const area=markerArea(l,w*.5,102)
      assert.ok(area.top<area.bottom)
    }
  }
})

test('触控机况栏避开右侧按键和顶部工具，保留受损部位，雷达与摇杆对齐',()=>{
  const s=create(false,2,{physics:'realistic',blue:{pack:'PPDDRRMN'}})
  const a=s.p[0]
  Object.assign(a,{engine:.55,life:74,hitPart:'engine',hitAge:.25})
  const drawn=[]
  const g=new Proxy({
    fillText(t,x,y,width){drawn.push({t,x,y,width})},
    createLinearGradient:()=>({addColorStop(){}})
  },{get:(ctx,k)=>ctx[k]??(()=>{})})
  for(const [w,h,keysTop] of [[480,285,129],[568,320,160],[844,390,203],[932,430,225],[1024,768,526]]){
    const thumbs={stickX:76,stickTop:h-122,keysLeft:w-217,keysTop,throttleTop:keysTop+41,right:w-18,toolsBottom:45}
    const layout=hudLayout(w,h,false,true,0,thumbs)
    assert.equal(layout.rx,thumbs.stickX)
    assert.ok(layout.ry+layout.radius<thumbs.stickTop)
    drawn.length=0
    conditionHud(g,a,layout,false,2200,false)
    assert.ok(drawn.some(row=>row.t==='74%'||row.t==='机体  74%'))
    assert.ok(drawn.some(row=>row.t.includes('可用推力')))
    assert.ok(drawn.every(({x,y,width})=>x>0&&x<=thumbs.right&&y<keysTop-4&&y>thumbs.toolsBottom&&(!width||width>0)))
  }
})

test('窗口临时缩成一像素时不绘制负半径，恢复尺寸后仪表继续绘制',()=>{
  let north=false
  const gradient=()=>({addColorStop(){}})
  const g=new Proxy({
    arc(x,y,r){assert.ok(Number.isFinite(r)&&r>=0,'invalid radius '+r)},
    fillText(t){if(t==='N')north=true},
    createLinearGradient:gradient,createRadialGradient:gradient
  },{get:(obj,k)=>obj[k]??(()=>{})})
  const hud=new Hud({getContext:()=>g},legends(defaults()))
  const s=spawn()
  s.free=true
  for(const [width,height] of [[1,1],[1280,1],[1,720],[0,0],[1280,720]]){
    north=false
    const view={width,height,glance:false,project:()=>({x:width/2,y:height/2,back:false})}
    hud.draw(s,view,0,3,['你',''],false,false,false,[],0,false)
    assert.equal(north,width===1280&&height===720)
  }
})

test('五机、六图、观战和驾驶的整套仪表不改动游戏快照，也不绘制无效坐标',()=>{
  const text=[]
  const gradient=()=>({addColorStop(){}})
  const context=new Proxy({
    fillText:(t,x,y)=>{assert.ok(Number.isFinite(x+y));text.push(t)},
    createLinearGradient:gradient,createRadialGradient:gradient
  },{get:(obj,k)=>obj[k]??((...v)=>{for(const n of v)if(typeof n==='number')assert.ok(Number.isFinite(n))})})
  const hud=new Hud({getContext:()=>context},legends(defaults()))
  for(const map of arenaIds)for(const jet of jetIds){
    const s=spawn(map,jet)
    applyWear(s.p[0],{port:44})
    s.p[0].hitAge=4;s.tick=3*HZ
    const before=structuredClone(s)
    for(const [width,height,camera,watch] of [[1366,768,0,false],[800,480,3,true],[390,844,6,true],[1120,630,7,true]]){
      const view={width,height,glance:false,project:()=>({x:width*.47,y:height*.41,back:false})}
      text.length=0
      hud.draw(s,view,0,camera,['你','雏燕'],watch,watch,false,[],0,false)
      assert.ok(text.includes('56%')&&text.some(t=>t.includes('左副翼失效')))
      assert.ok(text.some(t=>t.includes('诱饵')))
      assert.ok(text.includes('N'))
      if(camera!==7)assert.ok(text.includes('油门 50%'))
      else assert.ok(text.some(t=>t.includes('km/h')&&t.endsWith(' m')))
    }
    assert.deepEqual(s,before)
  }
})

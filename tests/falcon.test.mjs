import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {create,step,clone,HZ,toDeg} from '../src/core.ts'
import {chase} from '../src/chase.ts'
import {Effects} from '../src/effects.ts'
import {applyWear,damageFocus,statusLine} from '../src/damage.ts'
import {defaults,legends} from '../src/bindings.ts'
import {Hud} from '../src/hud.ts'
import {flick,horizon,twoMoves} from '../tools/pointer-run.mjs'

const spawn=()=>create(true,0,{physics:'realistic',blue:{jet:'falcon'}})

test('白圈和对手标记扫过两侧时，油门、速度、高度、过载和刻度固定，白圈保持真实位置',()=>{
  for(const [width,height] of [[1280,720],[1920,1080],[800,480],[390,844]]){
    for(const camera of [0,3,6])for(const free of [true,false]){
      const s=create(free,0,{physics:'realistic',map:'coast'})
      Object.assign(s.p[0],{lever:1,normalG:8,alpha:.21,sustained:.5})
      const labels=[],rings=[],clips=[],ticks=[]
      const gradient=()=>({addColorStop(){}})
      const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
        fillText(text,x,y){
          if(/^(油门 100%|(?:速度 )?666|(?:高度 )?820|\+8\.0 G)/.test(text))labels.push({text,x,y})
        },
        // The four steering arcs share a translated origin and scale with the viewport.
        translate(x,y){this.origin={x,y}},
        arc(x,y,r,start,end){
          if(x===0&&y===0&&start===.16&&end===Math.PI/2-.16)rings.push(this.origin)
        },
        clip(rule){if(rule==='evenodd')clips.push(rule)},
        beginPath(){this.points=[]},
        moveTo(x,y){this.points.push([x,y])},
        lineTo(x,y){this.points.push([x,y])},
        stroke(){
          if(this.strokeStyle==='#e0e5ef'&&this.lineWidth===1&&this.points?.length>=4)
            ticks.push(this.points)
        }
      },{get:(o,k)=>o[k]??(()=>{})})
      const hud=new Hud({getContext:()=>ctx},legends(defaults()))
      const middle={x:width/2,y:(camera===0?.41:.5)*height,back:false}
      function draw(goal,other){
        labels.length=rings.length=clips.length=ticks.length=0
        const v={width,height,goal,glance:false,project:p=>p.z===s.p[1].z?other:middle}
        hud.draw(s,v,0,camera,['你','对手'],false,false,false,[],false,0,false)
        return {labels:[...labels],ticks:[...ticks]}
      }
      const fixed=draw(null,middle)
      assert.equal(fixed.labels.length,4)
      if(width>=740)assert.ok(fixed.ticks.length>=2)
      for(const {x,y} of fixed.labels)for(const dx of [-60,0,55]){
        const p={x:x+dx,y,back:false}
        assert.deepEqual(draw(p,middle),fixed)
        assert.deepEqual(rings[0],{x:p.x,y:p.y})
        // The target label's own leader is clipped separately.
        assert.equal(clips.length,free?1:2)
        if(!free)assert.deepEqual(draw(null,p),fixed)
      }
    }
  }
})

test('隼影在三档速度微调少压翼，横向大幅甩鼠标仍能快速入弯，避免无意抬头',()=>{
  for(const v of [135,185,320])for(const direction of [-1,1]){
    const small=flick(direction*40,0,v),big=flick(direction*250,0,v)
    assert.ok(small.bank<11&&small.overshoot<.3&&small.settle<.55,JSON.stringify(small))
    assert.ok(big.rise<(v===135?2.5:1.85)&&big.fall> -1&&big.bank>79&&big.settle<3.3,JSON.stringify(big))
    assert.ok(big.error<.02)
  }
})

test('隼影向左右斜下方拖动时，第一秒已明显压头，能接住第二段垂直输入',()=>{
  for(const v of [135,185,320])for(const sign of [-1,1]){
    const d=flick(250*sign,100,v)
    assert.ok(d.pitch1< -4&&d.rise<.5&&d.error<.1,JSON.stringify(d))
    const r=twoMoves('falcon',v,40,560*sign,340)
    assert.ok(r.changes<=3&&r.yaw<.2&&r.pitch<.65,JSON.stringify(r))
  }
})

test('隼影追尾镜头小幅修正时轻微跟倾，猛烈反打时在机翼过水平后及时回正',()=>{
  assert.ok(horizon(40).peak<2)
  for(const x of [250,540]){
    const r=horizon(x)
    assert.ok(r.peak>9&&r.peak<13&&r.delayMs>40&&r.delayMs<135,JSON.stringify(r))
  }
})

test('受损翼在拉起时比松杆更沉，仍可修正，等量双翼受损不会虚报偏滚方向',()=>{
  const bank=(port,starboard,up)=>{
    const s=spawn()
    applyWear(s.p[0],{port,starboard})
    for(let i=0;i<HZ/2;i++)step(s,[{up,bodyAxes:true},{}])
    return s.p[0].bank*toDeg
  }
  const pull=bank(44,0,1),light=bank(44,0,0)
  assert.ok(pull>light*1.3&&pull<14&&bank(22,0,1)<pull*.55)
  assert.ok(Math.abs(pull+bank(0,44,1))<.01)
  assert.ok(Math.abs(bank(22,22,1))<.01)
  const a=spawn().p[0]
  applyWear(a,{port:20,starboard:20,tail:5})
  assert.doesNotMatch(statusLine(a,'port'),/偏滚/)
  assert.equal(damageFocus(a).length,3)
  a.hitAge=.1;a.hitPart='tail'
  assert.deepEqual(damageFocus(a),['tail','port','starboard'])
  a.hitAge=2
  assert.equal(damageFocus(a)[0],'port')
  const damaged=flick(250,0,185,{port:44})
  assert.ok(damaged.rise<3.2&&damaged.error<.25&&damaged.settle<4)
})

test('回放的局部烟迹从受损帧开始，沿受损侧连续生成，回退不残留未来粒子',()=>{
  const s=spawn(),a=s.p[0],history=[clone(s)]
  const fx=new Effects(new Scene()),lens=new PerspectiveCamera(56,16/9,.2,18000)
  function draw(frame){
    const scene=history[frame]
    chase(lens,scene.p[0],frame/HZ,1,false,false)
    fx.draw(scene,history,lens,720,0)
    return fx.fog.xyz.slice(0,fx.fog.geom.drawRange.count*3)
  }
  for(let i=1;i<=15;i++){
    step(s,[{},{}])
    if(i===5)applyWear(a,{port:44})
    history.push(clone(s))
  }
  const before=clone(history[15]),trail=draw(15)
  assert.ok(trail.length>3*20)
  for(let i=0;i<trail.length;i+=3){
    assert.ok(trail[i]<a.x-3)
    if(i>0)assert.ok(Math.abs(trail[i+2]-trail[i-1])<1.6)
  }
  assert.equal(draw(4).length,0)
  assert.equal(draw(5).length,3)
  assert.deepEqual(draw(15),trail)
  assert.deepEqual(history[15],before)
})

test('平飞只在需要时显示额外仪表，小窗口故障提示避开中央机身',()=>{
  const s=spawn(),a=s.p[0]
  const rows=[]
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({fillText:(text,x,y)=>rows.push({text,x,y}),createLinearGradient:gradient,
    createRadialGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  const hud=new Hud({getContext:()=>ctx},legends(defaults()))
  function draw(width,height,watch=false){
    rows.length=0
    const v={width,height,glance:false,project:()=>({x:width/2,y:height*.41,back:false})}
    hud.draw(s,v,0,0,['你',''],watch,watch,false,[],false,0,false)
    return rows.map(r=>r.text).join(' / ')
  }
  s.tick=12*HZ
  const quiet=draw(1280,720)
  assert.match(quiet,/油门 50%/)
  assert.match(quiet,/666/)
  assert.match(quiet,/820/)
  assert.doesNotMatch(quiet,/迎角| G|加力|机况|俯冲|手动|装填/)
  a.alpha=.21;a.normalG=8
  assert.match(draw(1280,720),/8.0 G .*迎角/)
  applyWear(a,{starboard:44})
  assert.match(draw(800,480,true),/右副翼失效/)
  assert.ok(rows.find(r=>r.text.includes('右副翼')).x>600)
})

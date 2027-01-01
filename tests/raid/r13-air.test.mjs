import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import vm from 'node:vm'
import {playStart} from '../../src/approaches.ts'
import {arenaIds} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {ground,obstacle} from '../../src/terrain.ts'
import {roof} from '../../src/regions.ts'
import {settings,buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {openPilot,pilotView,readCommand} from '../../tools/raid/pilot.mjs'
import {compare} from '../../tools/raid/train-compare.mjs'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'

const e=await loadEngine(await buildEngine())
const kit=jet=>({jet,gun:'classic',pack:'MMMMSSLB',missile:'standard'})
const plane=kit('falcon'),team=n=>Array.from({length:n},()=>({...plane}))
const config={rules:'R13',team:team(1),rivals:team(1),boss:'spar',limit:14400,seed:139345}
const view=(s,i)=>pilotView(e.senseRaid(s,i),'R13')

test('R13 · 自由对战默认云岬 240 秒，拒绝非法地图、超时、缺席、错位涂装，余烬保持 R12',async()=>{
  const options=(...args)=>settings(['--rules','R13','--team','1','--red','3',...args])
  const {config:c}=await options()
  assert.equal(c.map,'coast');assert.equal(c.limit,14400);assert.equal(c.boss,'spar')
  assert.equal(e.createRaid(config).config.map,'coast')
  for(const [name,value] of [['--map','ridge'],['--seconds','361'],['--boss','elite']])
    await assert.rejects(options(name,value))
  await assert.rejects(settings(['--rules','R13']))
  await assert.rejects(settings(['--rules','R12','--map','city','--red','1']))
  for(const update of [{boss:'elite'},{rivals:undefined},{map:'bad'},{limit:21601},{redPaints:[1,2]},{redPaints:[-1]}])
    assert.throws(()=>e.createRaid({...config,...update}))
  const old=e.createRaid({...config,map:'city',boss:'elite',rules:'R12',rivals:undefined})
  const o=pilotView(e.senseRaid(old,1),'R12')
  assert.equal(o.mode,'raid');assert.equal(o.map,'coast');assert.equal('timeLimit' in o,false)
  assert.equal('remainingTime' in o,false)
})

test('R13 · 六图九种阵容双向观察，五机、局内编号、倒计时与地形信息',()=>{
  const jets=new Set()
  for(const [m,map] of arenaIds.entries())for(let blue=1;blue<=3;blue++)for(let red=1;red<=3;red++){
    const seats=(n,shift)=>Array.from({length:n},(_,i)=>kit(jetIds[(i+m+shift)%jetIds.length]))
    const c={...config,map,team:seats(blue,0),rivals:seats(red,blue),limit:[9000,14400,21600][red-1]}
    const s=e.createRaid(c)
    e.stepRaid(s,s.p.map(()=>({})))
    for(const [i,a] of s.p.entries()){
      jets.add(a.jet)
      const v=view(s,i),side=i>=1&&i<=blue
      assert.equal(v.mode,'battle');assert.equal(v.map,map);assert.equal(v.self.map,map)
      assert.equal(v.timeLimit,c.limit/60);assert.equal(v.remainingTime,(c.limit-1)/60)
      assert.equal(v.side,side?'blue':'red')
      assert.equal(v.seat,v.id);assert.equal(v.teamSize,side?blue:red)
      assert.deepEqual([v.id,...v.allies.map(p=>p.id)].sort(),[1,2,3].slice(0,v.teamSize))
      assert.deepEqual(v.enemies.map(p=>p.id),[0,4,5].slice(0,side?red:blue))
      assert.ok(Number.isFinite(v.terrainAhead))
      assert.ok(v.terrainFan)
      for(const lane of ['left','center','right'])assert.ok(Number.isFinite(v.terrainFan[lane].crest))
    }
  }
  assert.deepEqual(jets,new Set(jetIds))
})

test('R13 · 复测山脊和维港进场，六个机位沿初始速度五秒净空至少 150 米',()=>{
  for(const [map,seed] of [['pillars',1014],['pillars',1015],['fjord',1056],['city',1002],['caldera',2034198641]]){
    const s=e.createRaid({...config,map,seed,team:team(3),rivals:team(3)})
    if(seed===2034198641)assert.ok(s.p[4].y-s.p[0].y>20&&s.p[4].y-s.p[0].y<48)
    for(const a of s.p)for(let tick=0;tick<=300;tick++){
      const x=a.x+a.vx*tick/60,z=a.z+a.vz*tick/60,y=a.y+a.vy*tick/60
      const floor=Math.max(ground(x,z,map),map==='city'?roof(x,z,12):0)
      assert.ok(y-floor>=149.999&&!obstacle(x,y,z,map))
    }
  }
})

test('R13 · 山谷整队收窄或错列，云岬保留原位，长机不随僚机和对手变化',()=>{
  const wedge=(side,back=240)=>[[-side,back],[side,back]]
  const patterns=[wedge(550),wedge(300),wedge(165),[[-95,170],[95,330]],[[150,175],[310,325]],
    [[-150,175],[-310,325]],[[50,155],[225,230]],[[-50,155],[-225,230]]]
  const pose=a=>[a.x,a.y,a.z,a.yaw]
  const positions=(s,side)=>s.p.filter((_,i)=>s.sides[i]===side)
  for(const [map,seed] of [['coast',139321],['canyon',139321],['canyon',139322],['canyon',139328],
    ['canyon',139342],['fjord',139360],['caldera',139339],['city',139322],['pillars',139329]]){
    const c={...config,map,seed}
    const solo=e.createRaid(c)
    for(const count of [2,3]){
      const both=e.createRaid({...c,team:team(count),rivals:team(count)})
      for(const side of [0,1]){
        const crew=positions(both,side),[captain,...wings]=crew
        const other=[kit('orca')],own=team(count)
        const mixed=e.createRaid({...c,team:side?own:other,rivals:side?other:own})
        assert.deepEqual(crew.map(pose),positions(mixed,side).map(pose))
        assert.deepEqual(pose(captain),pose(positions(solo,side)[0]))
        assert.equal(captain.y,playStart(map,seed)[1-side].y)
        const cs=Math.cos(captain.yaw),sn=Math.sin(captain.yaw)
        const shape=wings.map(a=>{
          const dx=a.x-captain.x,dz=a.z-captain.z
          return [Math.round(dx*cs-dz*sn),Math.round(dx*sn+dz*cs)]
        })
        if(map==='coast'){
          assert.deepEqual(shape,wedge(550).slice(0,count-1))
          assert.deepEqual(wings.map(a=>a.y-captain.y),[130,-130].slice(0,count-1))
        }else{
          assert.ok(wings.every(a=>Math.abs(a.y-captain.y)<=20))
          if(count===3)assert.ok(patterns.some(p=>JSON.stringify(p)===JSON.stringify(shape)))
          if(count===3&&map==='fjord')assert.deepEqual(shape,wedge(300))
          if(count===3&&side&&seed===139328)assert.notEqual(shape[0][1],shape[1][1])
        }
      }
    }
  }
})

test('R13 · 维港摩天轮遮挡，未目视时无锁定、无敌机实坐标，升高后恢复',()=>{
  const s=e.createRaid({...config,map:'city'})
  for(const [i,a] of s.p.entries())Object.assign(a,{x:867+(i?80:-80),z:549,y:55,vx:0,vy:0,vz:0})
  e.stepRaid(s,[{},{}])
  for(let i=0;i<2;i++){
    const v=view(s,i)
    assert.equal(v.visible,false);assert.equal(v.locked,false);assert.equal(v.other.x,null)
    assert.equal(v.enemies[0].visible,false);assert.equal(v.enemies[0].shared,undefined)
    for(const k of ['x','y','z','vx','vy','vz','speed'])assert.equal(v.enemies[0][k],undefined)
  }
  for(const plane of s.p)plane.y=900
  e.stepRaid(s,[{},{}])
  for(let i=0;i<2;i++)assert.equal(view(s,i).enemies[0].visible,true)
})

test('R13 · 红 0 蓝 1 可独立下令，僚机不能越权，长机出局不递补，目标切换至存活敌机',()=>{
  const s=e.createRaid({...config,map:'caldera',team:team(2),rivals:team(3)})
  const lead=(tag,order)=>({order,radio:{intent:'cover',tag},targetId:4})
  e.stepRaid(s,[lead('红','split'),lead('蓝','cover'),{},{},{}])
  assert.equal(view(s,3).order,'split');assert.equal(view(s,2).order,'cover')
  assert.equal(view(s,3).allies[0].radio.tag,'红');assert.equal(view(s,2).allies[0].radio.tag,'蓝')
  assert.equal(s.target[0],2);assert.equal(s.target[1],3)
  for(const i of [2,3,4])assert.throws(()=>readCommand('{"order":"attack"}',e.senseRaid(s,i),'R13'))
  s.p[0].life=s.p[1].life=0
  e.stepRaid(s,s.p.map(()=>({order:'attack'})))
  assert.equal(s.winner,null)
  assert.equal(view(s,3).order,'split');assert.equal(view(s,2).order,'cover')
  assert.equal(view(s,3).id,2);assert.equal(view(s,2).id,2)
  for(const i of [2,3,4])assert.ok(s.p[s.target[i]].life>0&&s.sides[s.target[i]]!==s.sides[i])
})

test('R13 · 浏览器与命令行隔离执行同一红方长机程序，读取战区与时间并下令',async()=>{
  const c={...config,map:'city',limit:21600,team:team(2),rivals:team(3)},s=e.createRaid(c)
  const source=`function pilot(v){
    if(v.side!=='red'||v.id!==1||v.map!=='city'||v.self.map!=='city'||v.timeLimit!==360||v.remainingTime!==360||
       v.allies.length!==2||v.enemies.length!==2)throw Error('view')
    return {order:'split',targetId:4,radio:{intent:'flank',tag:'右侧',data:[v.id,v.remainingTime]}}
  }`
  const bundle=await build({
    entryPoints:['src/raid/browserPilot.ts'],bundle:true,platform:'browser',write:false,
    format:'iife',globalName:'sandbox',target:'es2022',plugins:[{
      name:'browser-test',setup(b){
        b.onResolve({filter:/^(fs|path|crypto|module|url|worker_threads)$/},x=>({path:x.path,namespace:'stub'}))
        b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export default {}'}))
      }
    },raidPhysics]
  })
  const env={console,WebAssembly,TextDecoder,TextEncoder,atob,btoa,performance,URL,setTimeout,clearTimeout,structuredClone}
  env.window=env.self=env
  vm.runInNewContext(bundle.outputFiles[0].text,env)
  const check=await env.sandbox.validatePilotSource(source,c,0)
  assert.ok(check.ok,check.error)
  const bot=await openPilot(source,c.seed,0,'R13')
  try{
    const cmd=bot.tick(e.senseRaid(s,0))
    assert.deepEqual(JSON.parse(JSON.stringify(check.sampleAction)),cmd)
    e.stepRaid(s,[cmd])
    assert.equal(view(s,3).order,'split');assert.equal(view(s,3).allies[0].radio.tag,'右侧')
  }finally{bot.dispose()}
})

test('R13 · 不对称战按剩余机况比例结算，同战区同红方才比较蓝队练习数据',()=>{
  const c={...config,map:'fjord',limit:60,rivals:team(3)}
  for(const [blueHp,winner] of [[100,'team'],[60,'boss'],[75,'draw']]){
    const s=e.createRaid(c)
    s.p[0].life=25;s.p[1].life=blueHp
    for(let i=0;i<60;i++)e.stepRaid(s,[{},{},{},{}])
    assert.equal(s.winner,winner)
  }
  const original={format:'AA-R1-practice',engineSha256:'sample',config:c,
    pilots:[{id:0,sha256:'A'},{id:1,sha256:'B'},{id:3,sha256:'C'}],
    rows:[{seed:17,winner:'team',alive:1,seconds:60,planes:team(4).map(()=>({friendly:0}))}]}
  const after=structuredClone(original)
  after.pilots[1].sha256='D'
  after.rows[0].planes[1].friendly=5;after.rows[0].planes[2].friendly=9
  assert.equal(compare(original,after).meanFriendlyDelta,5)
  assert.throws(()=>compare(original,{...after,config:{...c,map:'city'}}))
  after.pilots[2].sha256='E'
  assert.throws(()=>compare(original,after))
})

test('R13 · 360 秒全长录制、复算和反向跳转，拒绝地图或时限被更改的短片',()=>{
  const s=e.createRaid({...config,limit:21600,paints:[1],redPaints:[2]}),rec=new e.Recorder(s.config)
  const move={right:.4,up:0,thrust:1}
  while(!s.winner){
    e.stepRaid(s,[move,move]);rec.append(s)
    if(s.tick===1){
      const clip=structuredClone(rec.finish(s))
      assert.ok(new e.Projection(clip).index())
      for(const edit of [{map:'city'},{map:'bad'},{rivals:undefined},{limit:9000},{redPaints:[0,0]}])
        assert.throws(()=>new e.Projection({...clip,config:{...clip.config,...edit}}).index())
    }
  }
  assert.equal(s.tick,21600);assert.equal(s.winner,'draw')
  const t=JSON.parse(JSON.stringify(rec.finish(s)))
  assert.equal(t.format,'AA-R13');assert.deepEqual(t.config.redPaints,[2])
  const p=new e.Projection(t)
  assert.ok(p.index());p.seek(1);p.seek(15001);p.seek(s.tick)
  assert.equal(p.state.winner,'draw')
  assert.deepEqual(p.state.p.map(a=>a.x),s.p.map(a=>a.x))
  assert.equal(view(p.state,1).remainingTime,0)
})

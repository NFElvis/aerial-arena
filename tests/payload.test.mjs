import test from 'node:test'
import assert from 'node:assert/strict'
import {create,setupOf,step,sense,bot,BRAIN,clone,MAX_DECOYS,HZ,LIMIT} from '../src/core.ts'
import {compile} from '../src/brain.ts'
import {configure,matchSetup,guns,kitCapacity} from '../src/catalog.ts'
import {adjust,START_EMPTY,plans,rows,parsePack,units,widthOf,hasPod,occupied,activeCount,totalStores,
  defaultPack,packed,primaryIds,nextType,specials,packReserve,pointsByCard} from '../src/payload.ts'
import {inventory} from '../src/conditionHud.ts'
import {originalKit,setStores,takeSlot,rotateStores} from '../src/stores.ts'
import {loadout,linkedDraft} from '../src/loadout.ts'
import {jetIds} from '../src/fleet.ts'
import {bindingFor,defaults,rebind,fromSaved,saveBindings} from '../src/bindings.ts'
import {matchList,summary} from '../tools/pack-review.mjs'

const custom='PPMMSSSS'
const mixed=(pack=custom,gun='laser')=>configure({physics:'realistic',blue:{pack,gun}})
const same=(s,cmd={},steps=1)=>{for(let i=0;i<steps;i++)step(s,[cmd,{}])}

test('八格可留空，双岚必须成对，储备各至多两舱，安装次序不影响配置',()=>{
  for(const bad of [null,{},1,'','M M','P','PPP','PPPP','MMMMMMMMM','BMMBBB','FFF','constructor','SS1','__proto__','PPMM?'])
    assert.equal(parsePack(bad),undefined)
  assert.equal(parsePack('-'),START_EMPTY)
  assert.equal(parsePack('bspmfpl'), 'PPMSLFB-')
  assert.equal(parsePack('sPsSmpmS'),custom)
  assert.equal(units(custom,'P'),1)
  assert.equal(units(custom,'S'),4)
  assert.equal(adjust('MMMMMMM-','P',1),'MMMMMMM-')
  assert.equal(adjust(custom,'P',-1),'MMSSSS--')
  for(const {pack} of plans)assert.equal(parsePack(pack),pack)
  assert.deepEqual(specials.map(id=>pointsByCard[id]),[34,24,38,32,24,56])
})

test('从空载穷举所有可达整备，任意加减要么合法可撤销，要么保持原状',()=>{
  const seen=new Set([START_EMPTY])
  for(const s of seen){
    assert.equal(s.length,8)
    assert.equal(parsePack(s),s)
    assert.equal(occupied(s),rows.reduce((sum,r)=>sum+units(s,r.key)*widthOf(r.key),0))
    for(const {key} of rows)for(const sign of [-1,1]){
      const t=adjust(s,key,sign)
      if(t===s)continue
      seen.add(t)
      assert.equal(adjust(t,key,-sign),s)
      assert.equal(units(t,key)-units(s,key),sign)
    }
  }
  for(const plan of plans)assert.ok(seen.has(plan.pack))
  assert.equal(seen.size,4814)
})

test('五机、四张主武器和预设可自由交叉，网址、开局、重试和机库读回一致',()=>{
  for(const jet of jetIds)for(const gun of primaryIds)for(const {pack} of plans){
    const q=new URLSearchParams({jet,gun,pack}),cfg=matchSetup(q)
    assert.deepEqual(cfg.blue,cfg.red)
    assert.notEqual(cfg.blue,cfg.red)
    assert.deepEqual(cfg.blue,linkedDraft(configure().blue,q))
    assert.equal(cfg.blue.gun,gun)
    assert.equal(cfg.blue.pack,pack)
    const s=create(false,18,cfg)
    assert.deepEqual(setupOf(s),cfg)
    assert.equal(s.p[0].rockets,totalStores(pack))
    assert.equal(kitCapacity(s.p[0]),totalStores(pack))
    assert.equal(s.p[0].spareAmmo,hasPod(pack)?guns.pod.clip:0)
  }
  assert.equal(matchSetup().blue.pack,defaultPack)
  assert.deepEqual(matchSetup(new URLSearchParams('gun=pod&missile=twin')).blue,{jet:'falcon',gun:'classic',missile:'twin',pack:'DDDD----'})
  assert.equal(matchSetup().physics,'realistic')
  const q=new URLSearchParams('pack=SSSSMMPP&red_pack=L&red_gun=heavy&missile=swift')
  const cfg=matchSetup(q)
  assert.equal(cfg.blue.missile,'swift')
  assert.equal(cfg.red.missile,'horizon')
  assert.equal(cfg.red.pack,'L-------')
  assert.equal(cfg.red.gun,'heavy')
  assert.equal(q.has('physics'),false)
  assert.equal(matchSetup(new URLSearchParams('pack=P')).blue.pack,defaultPack)
  assert.equal(matchSetup(new URLSearchParams('pack=ML&red_missile=swift')).red.pack,'SSSSSSSS')
})

test('试飞红方只把草案复制到试飞席，取消不写入，保存不串色',()=>{
  const base=matchSetup(),writes=[]
  const draft=packed({...base.red,gun:'stream',missile:'swift'},custom)
  const desk=loadout(JSON.stringify(base),config=>writes.push(config))
  const preview=desk.preview('red',draft,false)
  assert.deepEqual(preview.blue,draft)
  preview.blue.pack='-'
  assert.deepEqual(desk.preview('red',draft,true).red,draft)
  assert.deepEqual(desk.active(),base)
  assert.equal(writes.length,0)
  desk.equip('red',draft)
  assert.deepEqual(writes,[{...base,red:draft}])
  draft.gun='classic'
  assert.equal(desk.active().red.gun,'stream')
  assert.deepEqual(desk.active().blue,base.blue)
})

test('同一操作持续多个模拟步只切换一次，主炮装填期间双岚仍可点射，光迹保留原色',()=>{
  const s=create(true,2,mixed()),p=s.p[0]
  same(s,{fire:true,pod:false})
  const old=s.projectiles[0]
  assert.equal(old.gun,'laser')
  assert.equal(p.ammo,guns.laser.clip-1)
  same(s,{reload:true})
  same(s,{pod:true},BRAIN)
  assert.equal(old.gun,'laser')
  assert.equal(p.gun,'laser')
  assert.equal(p.podLinked,true)
  assert.equal(p.spareAmmo,guns.pod.clip)
  assert.equal(p.ammo,guns.laser.clip-1)
  assert.equal(p.reload,guns.laser.reload-BRAIN)
  same(s,{fire:true,pod:true})
  assert.equal(p.spareAmmo,guns.pod.clip-2)
  same(s,{pod:true},guns.laser.reload)
  assert.equal(p.ammo,guns.laser.clip)
  same(s,{pod:false},BRAIN)
  assert.equal(p.podLinked,false)
  assert.equal(p.ammo,guns.laser.clip)
  assert.equal(p.spareAmmo,guns.pod.clip-6)
  assert.deepEqual(originalKit(p),mixed().blue)
})

test('切换排队保留当前标签，数量归零自动跳到下一种，报空和完全空载分开',()=>{
  const s=create(false,2,mixed('MSL')),p=s.p[0]
  p.flight=2
  setStores(p,{select:'horizon',pod:true})
  assert.equal(p.gun,'laser')
  assert.equal(p.missile,'standard')
  assert.equal(p.queued,'horizon')
  assert.match(inventory(p,null,false)[1].status,/长空/)
  setStores(p,{select:'standard'})
  assert.equal(p.queued,undefined)
  setStores(p,{select:'horizon'})
  p.flight=0
  setStores(p,{})
  assert.equal(p.missile,'horizon')
  for(const [id,idx] of [['horizon',2],['standard',0],['swift',1]]){
    assert.equal(p.missile,id)
    assert.equal(takeSlot(p),idx)
    assert.equal(takeSlot(p),-1)
    p.rockets--
    setStores(p,{select:id})
    assert.equal(totalStores(p.stock),p.rockets)
  }
  assert.equal(inventory(p,null,false)[1].status,'用尽')
  assert.equal(nextType(p.stock),undefined)
  const empty=create(false,2,mixed('FFBB')).p[0]
  assert.equal(inventory(empty,null,false)[1].name,'空载')
  assert.equal(inventory(empty,null,false)[1].status,'')
  assert.equal(kitCapacity(empty),0)
  assert.deepEqual(setupOf(s),mixed('MSL'))
})

test('储备扩大可用总量，满格同样输入的推力与开局速度不变',()=>{
  const [a,b]=[START_EMPTY,'FFBB'].map(pack=>create(true,8,mixed(pack)))
  same(a,{boost:true,thrust:1},HZ)
  same(b,{boost:true,thrust:1},HZ)
  const [p,q]=[a.p[0],b.p[0]]
  assert.equal(q.flares,MAX_DECOYS+2)
  assert.equal(packReserve(q.pack),1.5)
  assert.ok(p.boost<q.boost&&q.boost<100)
  assert.ok(Math.abs((100-p.boost)-(100-q.boost)*1.5)<1e-8)
  assert.equal(p.speed,q.speed)
  assert.equal(p.z,q.z)
  same(b,{flare:true},BRAIN)
  assert.equal(q.flares,MAX_DECOYS+1)
  assert.equal(inventory(q,null,false)[2].full,MAX_DECOYS+2)
})

test('切回主武器仍带有吊舱，试飞复位恢复原配置和备份',()=>{
  const a=create(true,5,mixed()),b=clone(a)
  same(a,{bankKey:1,bodyAxes:true},HZ)
  same(b,{pod:true,bankKey:1,bodyAxes:true},HZ)
  assert.equal(a.p[0].bank,b.p[0].bank)
  assert.equal(a.p[0].speed,b.p[0].speed)
  const p=b.p[0]
  p.y=-10
  same(b)
  assert.ok(p.respawned)
  assert.equal(p.gun,'laser')
  assert.equal(p.stock,custom)
  assert.equal(p.spareAmmo,guns.pod.clip)
})

test('自编程序只接收独立的配置副本，切换指令经过同一套类型检查',async()=>{
  const s=create(false,3,mixed()),obs=sense(s,0)
  obs.loadout.remaining.swift=999
  assert.equal(sense(s,0).loadout.remaining.swift,4)
  const sample=await compile('function pilot(v){return {select:v.loadout.remaining.swift?"swift":"standard",pod:v.loadout.pod,stock:"MMMMMMMM",rockets:99}}')
  try{
    const action=sample.tick(sense(s,0))
    assert.deepEqual(action,{select:'swift',pod:true})
    same(s,action,BRAIN)
    assert.equal(sense(s,0).loadout.stock,custom)
    assert.equal(sense(s,0).loadout.primary,'laser')
    assert.equal(sense(s,0).loadout.selected,'swift')
  }finally{sample.dispose()}
  for(const code of ['{select:"bad"}','{pod:1}']){
    const bad=await compile('function pilot(v){return '+code+'}')
    try{assert.throws(()=>bad.tick(obs),/select|pod/)}finally{bad.dispose()}
  }
})

test('内置程序尊重开局首选，回放接管保持已消耗库存，重新开局恢复原始八格',()=>{
  const cfg=matchSetup(new URLSearchParams('pack=PPMMSSSS&red_pack=MMMMSSLB&missile=swift'))
  const s=create(false,3,cfg)
  assert.equal(rotateStores(s.p[0],0).select,'swift')
  let actions,once=false
  while(s.winner===null&&s.tick<LIMIT){
    if(s.tick%BRAIN===0)actions=[0,1].map(i=>bot(sense(s,i),'hunter'))
    step(s,actions)
    for(const [i,p] of s.p.entries()){
      assert.equal(p.rockets,totalStores(p.stock))
      assert.equal(p.pack,i?cfg.red.pack:cfg.blue.pack)
      if(!once&&p.rockets<kitCapacity(p)&&s.winner===null){
        const branch=clone(s),old=clone(s)
        assert.equal(branch.p[i].stock,p.stock)
        step(branch,[{pod:true},{select:'swift'}])
        assert.deepEqual(s,old)
        assert.deepEqual(setupOf(branch),cfg)
        assert.equal(create(false,3,setupOf(branch)).p[i].stock,p.pack)
        once=true
      }
    }
  }
  assert.ok(once)
  assert.notEqual(s.winner,null)
  assert.equal(activeCount('PPMM-S--','swift'),1)
})

test('雏燕按列表顺序换组，其他飞行员保留各自节奏，切换不打断当前动作',()=>{
  const p=create(false,2,matchSetup()).p[0]
  p.style=.8
  assert.equal(rotateStores(p,9,true).select,'swift')
  assert.equal(rotateStores(p,9,false).select,'standard')
  assert.equal(rotateStores(p,18,false).select,'horizon')
  p.flight=1
  assert.equal(rotateStores(p,9,true).select,undefined)
  assert.equal(rotateStores(p,9,false).select,undefined)
})

test('失去视野时只给对手的开局卡片，切组和余量不泄漏',()=>{
  const s=create(false,7,mixed())
  const p=s.p[1]
  p.z=-13000
  setStores(p,{select:'swift',pod:true})
  const v=sense(s,0)
  assert.ok(!v.visible)
  assert.equal(v.other.gun,'laser')
  assert.equal(v.other.missile,'standard')
  assert.equal(v.other.rockets,null)
  assert.equal(v.other.pack,undefined)
  assert.equal(v.other.stock,undefined)
})

test('驾驶与观战共用 Tab 时各自生效，改键保持用户已有的绑定',()=>{
  const keys=defaults()
  assert.equal(bindingFor(keys,'Tab',false),'cycleStore')
  assert.equal(bindingFor(keys,'Tab',true),'focus')
  assert.equal(bindingFor(keys,'Digit4',false),'swapPod')
  const next=rebind(keys,'cycleStore','KeyI').map
  assert.deepEqual(fromSaved(saveBindings(next)),next)
  const previous={...keys,layoutVersion:3,fire:'Digit4'}
  delete previous.swapPod
  delete previous.cycleStore
  const migrated=fromSaved(JSON.stringify(previous))
  assert.equal(migrated.fire,'Digit4')
  assert.notEqual(migrated.swapPod,'Digit4')
})

test('对照工具严格配对，交换座位后归到同一方案，平局单独计算',()=>{
  const jobs=matchList('pairs',1,7)
  assert.equal(jobs.length,72)
  for(let i=0;i<jobs.length;i+=2){
    const [a,b]=jobs.slice(i,i+2)
    assert.deepEqual(a.blue,b.red)
    assert.deepEqual(a.red,b.blue)
    assert.equal(a.seed,b.seed)
    assert.equal(a.map,b.map)
  }
  const rows=jobs.slice(0,2).map(j=>({...j,win:j.flip,end:HZ*30,last:HZ*20,life:[1,1]}))
  const group=Object.values(summary([...rows,{...rows[0],win:2}]))[0]
  assert.deepEqual(group.wins,[2,0])
  assert.equal(group.draws,1)
  const score=Object.values(summary([{...rows[0],life:[33,17],attributed:[40,90]}]))[0]
  assert.deepEqual(score.points,[40,90,20])
  assert.equal(score.mainShare,30.8)
  const spread=matchList('spread',6,1100)
  assert.equal(spread.length,720)
  assert.equal(new Set(spread.map(r=>r.seed)).size,360)
  for(let i=0;i<spread.length;i+=2){
    assert.equal(spread[i].seed,spread[i+1].seed)
    assert.equal(spread[i].map,spread[i+1].map)
    assert.deepEqual(spread[i].red,spread[i+1].blue)
  }
  assert.throws(()=>matchList('spread',1,2999))
})

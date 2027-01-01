import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {pilotView,readCommand} from '../../tools/raid/pilot.mjs'

const e=await loadEngine(await buildEngine())
const dive=()=>({up:-1,thrust:1})
const level=()=>({up:0,thrust:0})
const see=(s,i)=>pilotView(e.senseRaid(s,i),s.config.rules)
const takeOrder=(s,i,order)=>readCommand(JSON.stringify({order}),e.senseRaid(s,i),s.config.rules)
const pairs=(events,type)=>events.filter(v=>v.type===type).map(v=>[v.tick,v.actor,v.target])
const news=s=>s.p.map((p,i)=>{
  if(!p.life||!s.network&&!i)return null
  const v=see(s,i)
  return {id:v.id,leader:v.leaderId,requests:v.requests,order:v.order}
})

// Fly deterministic inputs, including through the actual terrain impact.
// Never change life, seat IDs, requests, targets, or the simulation clock.
async function replay({blue=3,red=3,map='coast',rules='R14',seconds=8},ticks,fly){
  const fit='falcon:classic:MMMMSSLB'
  const load=(n,prefix)=>Array.from({length:n},(_,j)=>['--'+prefix+(j+1),fit]).flat()
  const {config}=await settings(['--rules',rules,'--seed','61128','--seconds',String(seconds),
    '--team',String(blue),...load(blue,'kit'),...red?['--red',String(red),'--map',map,...load(red,'redKit')]:['--boss','elite']])
  const s=e.createRaid(config),rec=new e.Recorder(config),events=[],frames=new Map()
  while(!s.winner&&s.tick<config.limit){
    const inputs=s.p.map((_,i)=>!i&&!red?undefined:level())
    fly(s,inputs)
    e.stepRaid(s,inputs)
    rec.append(s)
    events.push(...s.events)
    if(ticks.includes(s.tick))frames.set(s.tick,news(s))
  }
  assert.ok(s.winner)
  const tape=JSON.parse(JSON.stringify(rec.finish(s)))
  const film=new e.Projection(tape)
  assert.ok(film.index())
  assert.deepEqual(film.events,events)
  assert.deepEqual([film.state.tick,film.state.winner,film.state.reason],[s.tick,s.winner,s.reason])
  for(const tick of ticks.toReversed()){
    assert.ok(frames.has(tick),'未抵达第 '+tick+' 步')
    assert.deepEqual(news(film.seek(tick)),frames.get(tick))
  }
  return {events,tape,frame:tick=>frames.get(tick)}
}

function both(s,a){
  a[0]=dive()
  a[1]=dive()
  if(s.tick===198){a[2].order='cover';a[4].order='split'}
}

test('R14 · 双方长机同一步触地，红零号与蓝一号分别交接，清除出局者求援和已无目标的集火',async()=>{
  const {events,frame}=await replay({},[6,190,191,199],(s,a)=>{
    both(s,a)
    if(!s.tick){
      // Help points to a surviving enemy. Focus is sent by a surviving pilot.
      Object.assign(a[0],{request:'help',targetId:4})
      Object.assign(a[2],{request:'focus',targetId:0})
    }
    if(s.tick===198){
      assert.equal(takeOrder(s,2,'cover').order,'cover')
      assert.equal(takeOrder(s,4,'split').order,'split')
      assert.throws(()=>takeOrder(s,3,'split'),/长机/)
      assert.throws(()=>takeOrder(s,5,'split'),/长机/)
    }
  })
  assert.deepEqual(pairs(events,'crash'),[[191,0,0],[191,1,1]])
  assert.deepEqual(pairs(events,'command'),[[191,4,0],[191,2,1]])
  assert.deepEqual(frame(6)[5].requests,[{from:1,kind:'help',targetId:4,age:5/60}])
  assert.deepEqual(frame(6)[3].requests,[{from:2,kind:'focus',targetId:0,age:5/60}])
  for(const seat of [3,5]){
    assert.equal(frame(190)[seat].requests.length,1)
    assert.equal(frame(190)[seat].leader,1)
    assert.deepEqual(frame(191)[seat].requests,[])
    assert.equal(frame(191)[seat].leader,2)
  }
  assert.equal(frame(199)[3].order,'cover')
  assert.equal(frame(199)[5].order,'split')
})

test('R13 · 相同双长机出局仍无递补，旧开局签名不变',async()=>{
  const {events,tape,frame}=await replay({rules:'R13'},[191,199],both)
  // Recorded independently on 9c062ec before the new engine was introduced.
  assert.equal(tape.signature,'765268762')
  assert.deepEqual(pairs(events,'crash'),[[191,0,0],[191,1,1]])
  assert.deepEqual(pairs(events,'command'),[])
  assert.deepEqual(pairs(events,'order'),[])
  for(const seat of [2,4]){
    assert.equal(frame(191)[seat].leader,undefined)
    assert.equal(frame(191)[seat].requests,undefined)
    assert.equal(frame(199)[seat].order,'attack')
  }
})

test('R14 · 天柱同队双机同时出局，直接交给幸存者，长机仍在或全队出局均不交接',async()=>{
  // One blue means red physical slots are 0, 2 and 3 in this fixture.
  for(const [red,dead,next] of [[3,[0,2],3],[3,[2,3],0],[2,[0,2],null]]){
    const {events,frame}=await replay({blue:1,red,map:'pillars'},[401,402],(s,a)=>{
      for(const i of dead)a[i]=dive()
    })
    assert.deepEqual(pairs(events,'crash'),dead.map(i=>[402,i,i]))
    assert.deepEqual(pairs(events,'command'),next===3?[[402,3,0]]:[])
    if(next!==null){
      assert.equal(frame(401)[next].leader,1)
      assert.equal(frame(402)[next].leader,next===3?3:1)
    }
  }
})

test('R14 · 极限余烬保持自主驾驶，挑战队接连两次递补后均能下令',async()=>{
  const {events,frame}=await replay({red:0,seconds:9},[6,191,204,450,451,511],(s,a)=>{
    a[1]=dive()
    if(!s.tick)a[1].request='help'
    if(s.tick===198)Object.assign(a[2],takeOrder(s,2,'cover'),{request:'focus'})
    if(s.tick>=210)a[2]=dive()
    if(s.tick===510)Object.assign(a[3],takeOrder(s,3,'split'))
  })
  assert.deepEqual(pairs(events,'crash'),[[191,1,1],[451,2,2]])
  assert.deepEqual(pairs(events,'command'),[[191,2,1],[451,3,2]])
  assert.deepEqual(frame(6)[3].requests,[{from:1,kind:'help',targetId:0,age:5/60}])
  assert.deepEqual(frame(191)[3].requests,[])
  assert.equal(frame(204)[3].order,'cover')
  assert.deepEqual(frame(204)[3].requests,[{from:2,kind:'focus',targetId:0,age:5/60}])
  assert.equal(frame(450)[3].leader,2)
  assert.equal(frame(451)[3].leader,3)
  assert.deepEqual(frame(451)[3].requests,[])
  assert.equal(frame(511)[3].order,'split')
})

test('R14 · 请求仅队内可见，四秒抑制重复、六秒到期，回放倒查收到相同内容',async()=>{
  const {events,frame}=await replay({},[6,240,241,360,361],(s,a)=>{
    if(s.tick<240)Object.assign(a[1],{request:'focus',targetId:5})
    if(s.tick<=240)Object.assign(a[0],{request:'help',targetId:4})
  })
  assert.deepEqual(pairs(events,'request'),[[1,0,2],[1,1,5],[241,0,2]])
  assert.deepEqual(frame(6)[0].requests,[])
  assert.deepEqual(frame(6)[1].requests,[])
  assert.deepEqual(frame(240)[3].requests,[{from:1,kind:'focus',targetId:5,age:239/60}])
  assert.deepEqual(frame(240)[4].requests,[{from:1,kind:'help',targetId:4,age:239/60}])
  assert.equal(frame(241)[4].requests[0].age,0)
  assert.equal(frame(360)[2].requests[0].age,359/60)
  assert.deepEqual(frame(361)[2].requests,[])
  assert.deepEqual(frame(361)[5].requests,[{from:1,kind:'help',targetId:4,age:2}])
})

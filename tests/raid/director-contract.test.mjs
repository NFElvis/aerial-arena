// Node.js 24. Use only an isolated, fresh build by default. AA_R1_CHECK_DIST=1
// additionally checks release data. Never run any code from the working dist/.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {basename,dirname,join} from 'node:path'
import {promisify} from 'node:util'
import {buildEngine,loadEngine,play,settings} from '../../tools/raid/train.mjs'

const run=promisify(execFile)
const root=new URL('../../',import.meta.url)
const samples=[[4608,2,'ace'],[4631,3,'ace'],[4672,2,'elite']]
const modes=['chase','track','wide','missile']
const json=async path=>JSON.parse(await readFile(path,'utf8'))
const execute=(cwd,file,...args)=>run(process.execPath,['--no-global-search-paths',file,...args],
  {cwd,windowsHide:true,timeout:120000,maxBuffer:4*1024*1024})
const checkDist=process.env.AA_R1_CHECK_DIST==='1'

async function scratch(t){
  const parent=await realpath(tmpdir())
  const dir=await mkdtemp(join(parent,'aa-director-contract-'))
  t.after(async()=>{
    const actual=await realpath(dir)
    assert.equal(dirname(actual),parent)
    assert.equal(basename(actual),basename(dir))
    await rm(actual,{recursive:true,force:true})
  })
  return dir
}

async function buildLab(t){
  // The generator resolves its output relative to its own location. Copy it
  // unchanged and link to the real module via an ESM re-export, not a symlink.
  const dir=await scratch(t),tools=join(dir,'tools','raid'),examples=join(dir,'examples','director-lab')
  await mkdir(tools,{recursive:true});await mkdir(examples,{recursive:true})
  for(const name of ['README.md','director.mjs','check.mjs','preview.html.in'])
    await copyFile(new URL('examples/director-lab/'+name,root),join(examples,name))
  await copyFile(new URL('tools/raid/director-lab.mjs',root),join(tools,'director-lab.mjs'))
  const trainer=new URL('tools/raid/train.mjs',root)
  await writeFile(join(tools,'train.mjs'),'export * from '+JSON.stringify(trainer.href))
  await execute(tools,'director-lab.mjs','--from-source')
  return join(dir,'dist','raid-labs','导播工作台')
}

function numeric(got,want,fields,unit,at){
  for(const key of fields.split(' '))
    assert.ok(Number.isFinite(got[key])&&Math.abs(got[key]-want[key])<=unit/2+1e-9,at+' '+key)
}
function compareFrames(engine,tape,data){
  assert.equal(data.format,'AA-R1-director/1')
  assert.deepEqual(data.config,tape.config)
  assert.equal(data.signature,tape.signature)
  assert.equal(data.frames.length,1+Math.ceil(tape.ticks/6))
  const replay=new engine.Projection(tape)
  const shots=replay.state.p.map(()=>0)
  let consumed=0
  for(const [i,f] of data.frames.entries()){
    if(i)assert.equal(replay.index(6),i===data.frames.length-1)
    const s=replay.state,at=data.config.seed+' #'+s.tick
    assert.equal(f.tick,Math.min(i*6,tape.ticks),at)
    assert.equal(f.tick,s.tick,at);assert.equal(f.time,s.tick/60,at);assert.equal(f.order,s.order,at)
    assert.equal(f.planes.length,s.p.length,at)
    for(const [id,p] of s.p.entries()){
      const a=f.planes[id]
      assert.equal(a.id,id,at);assert.equal(a.jet,p.jet,at);assert.equal(a.target,s.target[id],at)
      numeric(a,p,'x y z vx vy vz speed',.01,at)
      numeric(a,p,'yaw pitch bank life',.00001,at)
      assert.equal(a.boosting,p.boosting,at);assert.equal(a.firing,p.shots>shots[id],at)
      shots[id]=p.shots
    }
    const pending=s.projectiles.filter(q=>q.kind==='chaser'&&!q.passed)
    assert.equal(f.missiles.length,pending.length,at)
    for(const [j,q] of pending.entries()){
      const m=f.missiles[j]
      for(const key of ['id','owner','target','card'])assert.equal(m[key],q[key],at)
      numeric(m,q,'x y z',.01,at);numeric(m,q,'dx dy dz',.00001,at)
    }
    const events=replay.events.slice(consumed).map(e=>({...e,time:e.tick/60}))
    // A serialized event omits any optional fields whose value is undefined.
    assert.deepEqual(f.events,JSON.parse(JSON.stringify(events)),at)
    consumed+=events.length
  }
  assert.ok(replay.state.winner)
}

test('R1 导播三局 · 同一场录像逐帧复算，独立示例输出连续镜头',async t=>{
  const path=await buildLab(t)
  const bundle=await buildEngine(),engine=await loadEngine(bundle)
  const digest=createHash('sha256').update(bundle).digest('hex')
  let reels
  if(checkDist){
    const html=await readFile(new URL('dist/raid/index.html',root),'utf8')
    const block=html.match(/<script\b[^>]*\bid=["']reels["'][^>]*>([\s\S]*?)<\/script>/i)
    assert.ok(block,'试玩版缺少录像 JSON，请重新构建')
    reels=JSON.parse(block[1])
    assert.deepEqual(reels.map(r=>r.config.seed),samples.map(s=>s[0]))
  }
  const files=[]
  for(const [seed,n,boss] of samples){
    const {config}=await settings(['--seed',String(seed),'--team',String(n),'--boss',boss])
    const {tape}=await play(engine,config,[],true)
    assert.deepEqual(tape.config,config)
    const file=await json(join(path,'data',seed+'.json'))
    assert.equal(file.engineSha256,digest)
    compareFrames(engine,tape,file)
    if(reels){
      const reel=reels.find(r=>r.config.seed===seed)
      assert.deepEqual(reel.config,tape.config)
      assert.equal(reel.ticks,tape.ticks)
      assert.equal(reel.signature,tape.signature)
      assert.ok(new engine.Projection(reel).index(),'内嵌录像复算失败 '+seed)
      const shipped=await json(new URL('dist/raid-labs/导播工作台/data/'+seed+'.json',root))
      assert.ok(JSON.stringify(shipped)===JSON.stringify(file),'交付数据过期，请重新构建 '+seed)
    }
    files.push(file)
  }
  await execute(path,'check.mjs')
  const reports=await json(join(path,'report.json'))
  assert.deepEqual(reports.map(r=>r.seed),samples.map(s=>s[0]))
  const text=await readFile(join(path,'镜头表.txt'),'utf8')
  const preview=await readFile(join(path,'预览.html'),'utf8')
  assert.ok(!preview.includes('__FILMS__'))
  for(const [i,r] of reports.entries()){
    assert.equal(r.signature,files[i].signature)
    assert.ok(text.includes(String(r.seed))&&preview.includes(String(r.signature)))
    assert.equal(r.summary.shots,r.cuts.length)
    assert.equal(r.events.length,files[i].frames.reduce((n,f)=>n+f.events.length,0))
    let end=0
    for(const shot of r.cuts){
      assert.equal(shot.startTick,end);assert.ok(shot.endTick>shot.startTick)
      assert.ok(modes.includes(shot.mode))
      assert.ok(Number.isInteger(shot.focus)&&files[i].frames[0].planes[shot.focus])
      end=shot.endTick
    }
    assert.equal(end,files[i].frames.at(-1).tick)
  }
})

// Use small, authored packets to exercise the checker itself. These cases
// make no assertion about how the example director ought to edit a match.
async function probe(t){
  const dir=await scratch(t)
  for(const file of ['check.mjs','preview.html.in'])
    await copyFile(new URL('examples/director-lab/'+file,root),join(dir,file))
  const events=[{tick:5,type:'launch',actor:1,target:0},{tick:11,type:'kill',actor:1,target:0}]
  const frames=Array.from({length:83},(_,i)=>{
    const tick=i*6
    return {tick,time:tick/60,order:'attack',missiles:[],
      planes:[{id:0,life:tick<11?100:0},{id:1,life:100},{id:2,life:100}],
      events:events.filter(e=>e.tick>tick-6&&e.tick<=tick).map(e=>({...e,time:e.tick/60}))}
  })
  await mkdir(join(dir,'data'))
  for(const [seed] of samples)await writeFile(join(dir,'data',seed+'.json'),
    JSON.stringify({config:{seed},signature:'test',format:'AA-R1-director/1',frames}))
  return async source=>{
    await writeFile(join(dir,'director.mjs'),source)
    await execute(dir,'check.mjs')
    return json(join(dir,'report.json'))
  }
}

test('R1 导播接口 · 历史截止本帧，切换不能倒算，失效机位有提醒',async t=>{
  const check=await probe(t)
  const [r]=await check(`
    import assert from 'node:assert/strict'
    export function createDirector(){
      const seen=[]
      let previous=-6
      return f=>{
        assert.equal(f.tick,previous+6);previous=f.tick
        assert.equal(f.time,f.tick/60)
        assert.equal(f.shot===null,f.tick===0)
        assert.ok(Object.isFrozen(f)&&Object.isFrozen(f.planes[0])&&Object.isFrozen(f.events)&&Object.isFrozen(f.history))
        for(const k of ['seed','config','frames','winner','duration','next'])assert.ok(!Object.hasOwn(f,k))
        assert.ok(f.events.every(e=>e.tick>f.tick-6&&e.tick<=f.tick))
        seen.push(...f.events)
        assert.deepEqual(f.history,seen.filter(e=>f.tick-e.tick<=480))
        if(f.tick===6)assert.deepEqual(f.shot,{focus:2,mode:'track',age:.1})
        if(f.tick===492)assert.equal(f.history.length,0)
        if(f.tick===0)return {focus:2,mode:'track'}
        if(f.tick===6)return {focus:1,mode:'chase'}
        if(f.tick===12)return {focus:1,mode:'wide'}
        return {focus:0,mode:'missile'}
      }
    }`)
  assert.equal(r.events[0].covered,false,'镜头在发射后才切过去')
  assert.equal(r.events[1].covered,true,'发生击落时已在跟随发射者')
  assert.equal(r.summary.invalidMissile,1)
  assert.equal(r.summary.stale,1)
  assert.ok(r.summary.rapid>0&&r.summary.short>0)
})

test('R1 导播拒绝越界焦点、未知机位、异步结果与不可复现的选择',async t=>{
  const check=await probe(t)
  for(const [choice,reason] of [['{focus:5,mode:"wide"}',/焦点无效/],['{focus:0,mode:"fake"}',/镜头无效/],
    ['Promise.resolve({focus:0,mode:"wide"})',/同步返回/]]){
    await assert.rejects(check('export function createDirector(){return ()=>('+choice+')}'),reason)
  }
  await assert.rejects(check('let id=0;export function createDirector(){const focus=id++;return ()=>({focus,mode:"wide"})}'),/不一致/)
})

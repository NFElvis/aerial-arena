// Full E8 duels. Each row changes equipment only, then exchanges the seats.
// node tools/envelope/e83-loadouts.mjs --sets=all --workers=6 --out=.cache/e83-all.json
// node tools/envelope/e83-loadouts.mjs --sets=missiles --seed=18266 --draws=2
// --quick runs a smoke pair per set. --out=- sends only JSON to stdout.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {parseArgs} from 'node:util'
import {Worker,parentPort,isMainThread} from 'node:worker_threads'
import {arenaIds,kitCapacity} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {cardFor,parsePack,primaryIds,recipes,totalStores} from '../../src/payload.ts'
import {playDraw} from '../../src/approaches.ts'
import {HZ,LIMIT,BRAIN} from '../../src/contestRules.ts'
import {sense} from '../../src/e6/observe.ts'

const slots=[0,1],levels=['hunter','ace']
const pairwise=ids=>ids.flatMap((a,i)=>ids.slice(i+1).map(b=>[a,b]))
const fixed=(ids,base)=>ids.filter(id=>id!==base).map(id=>[id,base])
function kit(gun,board,first='standard'){
  const pack=parsePack(board)
  assert.ok(pack,'invalid board '+board)
  assert.equal(pack.length,8)
  if(totalStores(pack))assert.ok([...pack].some(k=>cardFor(k)===first))
  return {gun,pack,missile:totalStores(pack)?first:null}
}
const guns=pack=>Object.fromEntries(primaryIds.map(gun=>[gun,kit(gun,pack)]))
const rounds=['MM','SS','LL','NN','DD','RR']
const additions=['empty',...rounds,'PP','FF','BB']
// Keep the six shared slots intact. Use canonical game packing, including
// the outer pod pair. The chosen opener is a request, never a forced shot.
function moduleKit(id,shared){
  const added=id==='empty'?'':id
  return kit('classic',shared+added,cardFor(added[0])??'standard')
}
const names=['balanced','dogfight','twin','heavy','nova','cruise','gun','endurance']
assert.equal(names.length,recipes.length)
const kits={
  guns:guns('FFBB----'),armed:guns('MMMMSSLB'),
  modules:{balanced:kit('classic','MMMMSSLB'),
    ...Object.fromEntries(additions.map(id=>[id,moduleKit(id,'MMSSLL')]))},
  recipes:{...Object.fromEntries(recipes.map(({pack,first},i)=>[names[i],kit('stream',pack,first)])),
    cup:kit('stream','PPSSNNFF','swift')},
  missiles:Object.fromEntries(rounds.map(id=>[id,moduleKit(id,'FFBB')]))
}
const pairs={guns:pairwise(primaryIds),armed:pairwise(primaryIds),
  modules:fixed(additions,'balanced'),recipes:fixed(Object.keys(kits.recipes),'balanced'),
  missiles:fixed(rounds,'MM')}

function trials(sets,seed,draws,quick){
  const jobs=[]
  // Every contrast sees the same 12 scenarios per draw. Each skill flies
  // all six maps and all five jets. Rotate the extra jet on later draws.
  const smoke={guns:4,armed:1,modules:7,recipes:7,missiles:3}
  for(let draw=0;draw<draws;draw++)for(const [m,map] of arenaIds.entries())
    for(const [i,level] of levels.entries()){
      const n=draw*arenaIds.length*levels.length+m*levels.length+i
      const jet=jetIds[n%jetIds.length],lane=playDraw(seed+n)[0]>>>24&7
      for(const set of sets)for(const [j,pair] of pairs[set].entries()){
        if(quick&&(j!==smoke[set]||n!==Object.keys(pairs).indexOf(set)))continue
        jobs.push({set,pair,jet,map,level,seed:seed+n,lane,draw})
      }
    }
  return jobs
}
const total=(items,get)=>items.reduce((v,w)=>v+get(w),0)
function bucket(side,id){
  assert.ok(id)
  return side.weapons[id]??={fired:0,hits:0,damage:0,splash:0}
}
function duel(fly,{set,pair,jet,map,level,seed},swap){
  const selected=i=>kits[set][pair[i^swap]]
  const config=i=>({jet,...selected(i),missile:selected(i).missile??'standard'})
  const s=fly.create(false,seed,{physics:'realistic',map,blue:config(0),red:config(1)})
  const stats=s.p.map((p,i)=>{
    assert.ok(!s.court&&p.realistic&&p.flightModel==='E8'&&p.jet===jet)
    const initial=p.rockets?p.missile:null
    assert.deepEqual({gun:p.gun,pack:p.pack,missile:initial},selected(i))
    return {seat:i,initial,firstSwitch:null,firstLaunch:null,firstLaunchTick:null,
      life:100,damage:0,received:0,otherLoss:0,collisionLoss:0,flares:p.flares,boostSec:0,weapons:{}}
  })
  let actions
  const fatal=new Set()
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=slots.map(i=>fly.bot(sense(s,i),level))
    fly(s,actions)
    const tick=s.tick
    assert.ok(tick<=LIMIT)
    for(const i of slots){
      const p=s.p[i],r=stats[i]
      if(p.boosting)r.boostSec++
      if(r.initial&&!r.firstLaunch&&!r.firstSwitch&&p.missile!==r.initial)
        r.firstSwitch={tick,card:p.missile}
      if(s.collision?.tick===tick)r.collisionLoss+=s.collision.loss[i]
      // The laser's unit is a lit frame. Its contacts can have zero power
      // until enough exposure accumulates to remove a whole point.
      if(p.laserBeam)bucket(r,'laser').fired++
    }
    for(let j=s.projectiles.length-1;j>=0;j--){
      const p=s.projectiles[j]
      if(p.born!==tick)break
      const r=stats[p.owner]
      bucket(r,p.card??p.gun).fired++
      if(p.card&&!r.firstLaunch){r.firstLaunch=p.card;r.firstLaunchTick=tick}
    }
    for(const c of s.contacts)if(c.part){
      const w=bucket(stats[c.owner],c.card??c.gun)
      w.hits++
      if(c.splash)w.splash++
    }
    for(const i of slots){
      const hit=s.strikes?.[i]
      if(hit?.tick!==tick||!hit.loss)continue
      const contacts=s.contacts.filter(c=>c.owner===i&&c.part&&c.power>0)
      const power=total(contacts,c=>c.power)
      assert.ok(power>=hit.loss&&hit.loss>0)
      stats[i].damage+=hit.loss
      // The engine caps the combined loss to the remaining aircraft life.
      // Allocate simultaneous impacts in proportion to their raw power.
      for(const c of contacts){
        const id=c.card??c.gun
        bucket(stats[i],id).damage+=hit.loss*c.power/power
        if(hit.fatal)fatal.add(id)
      }
    }
  }
  for(const i of slots){
    const r=stats[i],p=s.p[i],w=Object.values(r.weapons)
    r.life=p.life;r.received=stats[1-i].damage;r.otherLoss=100-p.life-r.received
    r.flares-=p.flares;r.boostSec/=HZ
    assert.ok(Number.isFinite(r.life+p.speed)&&r.otherLoss>=0&&r.flares>=0)
    assert.ok(w.every(x=>x.hits<=x.fired&&x.splash<=x.hits))
    assert.equal(total(w,x=>x.fired),p.shots+kitCapacity(p)-p.rockets)
    assert.equal(total(w,x=>x.hits),p.hits+p.rocketHits)
    assert.ok(Math.abs(total(w,x=>x.damage)-r.damage)<1e-7)
  }
  const terminal=s.reason==='时间结束'?'timeout':s.reason==='空中相撞'?'collision':
    s.reason!=='战机被击毁'?'terrain':fatal.size>1?'mixed':[...fatal][0]
  assert.ok(terminal)
  return {swap,winner:s.winner===2?2:s.winner^swap,duration:s.tick,seconds:s.tick/HZ,
    reason:s.reason,terminal,sides:slots.map(i=>stats[i^swap])}
}
function summarize(rows){
  const results={}
  for(const {set,pair,games} of rows)for(const game of games)for(const i of slots){
    const r=game.sides[i],table=results[set]??={}
    const agg=table[pair[i]]??={games:0,wins:0,draws:0,losses:0,timeouts:0,seconds:0,
      damage:0,received:0,otherLoss:0,life:0,boostSec:0,flares:0,switchBeforeLaunch:0,changedFirst:0,
      firstLaunch:{},weapons:{}}
    agg.games++
    agg[game.winner===2?'draws':game.winner===i?'wins':'losses']++
    if(game.terminal==='timeout')agg.timeouts++
    agg.seconds+=game.seconds
    for(const k of ['damage','received','otherLoss','life','boostSec','flares'])agg[k]+=r[k]
    if(r.firstSwitch)agg.switchBeforeLaunch++
    if(r.firstLaunch&&r.firstLaunch!==r.initial)agg.changedFirst++
    const first=r.firstLaunch??'none'
    agg.firstLaunch[first]=(agg.firstLaunch[first]??0)+1
    for(const [id,w] of Object.entries(r.weapons)){
      const a=bucket(agg,id)
      for(const key of Object.keys(w))a[key]+=w[key]
    }
  }
  return results
}
const play=(fly,job)=>slots.map(swap=>duel(fly,job,swap))
async function evaluate(jobs,workers){
  const rows=new Array(jobs.length)
  let next=0,done=0
  function save(i,games){
    rows[i]={...jobs[i],games}
    if(++done%24===0)console.error(done*2,'/',jobs.length*2)
  }
  if(workers===1){
    const {e8Step}=await import('./physical.mjs')
    for(const [i,job] of jobs.entries())save(i,play(e8Step,job))
  }else{
    const pool=[]
    try{
      await Promise.all(Array.from({length:Math.min(jobs.length,workers)},()=>new Promise((resolve,reject)=>{
        const w=new Worker(new URL(import.meta.url))
        pool.push(w)
        const dispatch=()=>w.postMessage(next<jobs.length?{i:next,job:jobs[next++]}:null)
        w.once('error',reject)
        w.once('exit',code=>code?reject(Error('worker exited '+code)):resolve())
        w.on('message',({i,games})=>{save(i,games);dispatch()})
        dispatch()
      })))
    }finally{await Promise.all(pool.map(w=>w.terminate()))}
  }
  assert.equal(done,jobs.length)
  return rows
}
if(!isMainThread){
  const {e8Step}=await import('./physical.mjs')
  parentPort.on('message',task=>{
    if(!task){parentPort.close();return}
    parentPort.postMessage({i:task.i,games:play(e8Step,task.job)})
  })
}else{
  const {values:v}=parseArgs({options:{sets:{type:'string',default:'guns,armed,modules,recipes'},
    workers:{type:'string',default:'1'},draws:{type:'string',default:'1'},seed:{type:'string',default:'18254'},
    only:{type:'string'},reuse:{type:'string'},rerun:{type:'string'},quick:{type:'boolean',default:false},out:{type:'string'},plan:{type:'boolean'}}})
  const sets=v.sets==='all'?Object.keys(pairs):v.sets.split(',')
  assert.ok(sets.every(s=>Object.hasOwn(pairs,s))&&sets.length===new Set(sets).size,'invalid --sets')
  const workers=+v.workers,draws=+v.draws,seed=+v.seed
  assert.ok(Number.isInteger(workers)&&workers>=1&&workers<=32,'invalid --workers')
  assert.ok(Number.isInteger(draws)&&draws>=1&&draws<=32&&(!v.quick||draws===1),'invalid --draws')
  assert.ok(Number.isSafeInteger(seed)&&seed>=0&&seed+draws*12<=0x7fffffff,'invalid --seed')
  const wanted=v.only?.split(',')
  const key=j=>[j.set,...j.pair].join('/')
  const jobs=trials(sets,seed,draws,v.quick).filter(j=>!wanted||wanted.includes(key(j)))
  if(wanted)assert.deepEqual(new Set(jobs.map(key)),new Set(wanted),'invalid --only comparison')
  const planned=Object.fromEntries(sets.map(set=>[set,jobs.filter(j=>j.set===set).length*2]))
  console.error('E8',planned,'total',jobs.length*2)
  if(!v.plan){
    // After a pilot-only revision, same-jet matchups that contain neither
    // changed airframe can be kept. Verify their full schedules and kits.
    let rows
    assert.equal(!!v.reuse,!!v.rerun)
    if(v.reuse){
      const previous=JSON.parse(await readFile(v.reuse,'utf8'))
      const rerun=v.rerun.split(',')
      assert.ok(rerun.every(j=>jetIds.includes(j)))
      assert.deepEqual(previous.kits,kits)
      assert.deepEqual(previous.rows.map(({games,...job})=>job),jobs)
      assert.ok(previous.rows.every(r=>r.games.length===2&&r.games[0].swap===0&&r.games[1].swap===1))
      const changed=j=>rerun.includes(j.jet)
      const fresh=await evaluate(jobs.filter(changed),workers)
      let index=0
      rows=previous.rows.map(r=>changed(r)?fresh[index++]:r)
      assert.equal(index,fresh.length)
      console.error('新跑',2*index,'沿用未改机型',2*(rows.length-index))
    }else rows=await evaluate(jobs,workers)
    const result={edition:'E8',hz:HZ,brain:BRAIN,limit:LIMIT,sets,draws,seed,quick:v.quick,only:wanted,rerun:v.rerun?.split(','),
      description:'同一行同机同图同程序档位同种子换边。winner 与 sides 按 pair 顺序，平局为 2，swap 是第一套配置所在座位。duration 以帧计。damage 为实际造成的武器扣血，同帧混合按威力比例分摊。received 为承受的武器扣血，otherLoss 为其余损失。激光按照射帧和接触帧计，导弹逐枚计。initial 是预选，firstSwitch 是首发前首次改选，firstLaunch 为实发。results 为各组累计总数。',
      kits,results:summarize(rows),rows}
    const out=v.out??'.cache/e83-'+sets.join('-')+(v.quick?'-quick':'')+'.json'
    const json=JSON.stringify(result)+'\n'
    if(out==='-')process.stdout.write(json)
    else{await mkdir(dirname(out),{recursive:true});await writeFile(out,json);console.error(out)}
  }
}

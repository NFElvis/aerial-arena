// node tools/envelope/e6-cup-check.mjs
// node tools/envelope/e6-cup-check.mjs --extra=1
// node tools/envelope/e6-cup-check.mjs --extra=2
// node tools/envelope/e6-cup-check.mjs --combine
// Pass --series=r6 on every call to save an independent tuning study.
// Paired, unscored exhibition. The original pilots still have their AA 06
// helpers and strategy assumptions. No submission or official replay is edited.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {openTools} from '../duet/open/build.mjs'
import {parse} from '../../src/pilotFile.ts'
import {budget,HZ,BRAIN,LIMIT} from '../../src/contestRules.ts'
import {packed,specials} from '../../src/payload.ts'
import {arenaIds,kitCapacity} from '../../src/catalog.ts'
import {sense} from '../../src/e6/observe.ts'
import {e5Step,e6Step} from './physical.mjs'
import {pointsByCard,grazePoints,novaRadius,podPause,railTicks,runs} from '../../src/e6/weapons.ts'
import {playDraw} from '../../src/approaches.ts'
const root=new URL('../../',import.meta.url)
const {values:{extra,combine,series}}=parseArgs({options:{extra:{type:'string'},combine:{type:'boolean'},series:{type:'string'}}})
assert.ok(extra===undefined||!combine&&['1','2'].includes(extra),'use --extra=1, --extra=2 or --combine')
assert.ok(series===undefined||/^r[0-9]{1,3}$/.test(series),'expected a series such as --series=r6')
const batch=Number(extra??0)
const target=index=>new URL('.cache/e6-cup-check'+(series?'-'+series:'')+(index?'-'+index:'')+'.json',root)

// Only the trusted VM bridge is bundled here. Pilot source is parsed and
// pinned to the cup archives below, then passed only to QuickJS compile().
async function compiler(){
  const bundled=await build({absWorkingDir:fileURLToPath(root),entryPoints:['src/brain.ts'],plugins:[openTools],
    platform:'node',format:'esm',target:'es2022',write:false,bundle:true,
    banner:{js:"import {createRequire} from 'node:module';const require=createRequire("+JSON.stringify(import.meta.url)+")"}})
  return (await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].contents).toString('base64'))).compile
}
const compile=await compiler()
const entries=JSON.parse(await readFile(new URL('cups/01/entries.json',root),'utf8'))
const seats=['E','J','I']
const pilots={}
for(const seat of seats){
  const entry=entries.find(row=>row.phase==='final'&&row.seat===seat)
  const data=await parse(await readFile(new URL('cups/01/'+entry.source,root),'utf8'))
  assert.deepEqual(data.errors,[])
  assert.equal(data.sha256,entry.sha256)
  const {jet,gun,pack,first}=data.meta
  const kit=packed({jet,gun,missile:first??'standard'},pack)
  pilots[seat]={entry,kit,source:data.source}
}

// Within each map the three draws occupy three different starting lanes.
const draws=[
  [8190,8191,8196,8193,8197,8192],
  [10205,10289,10341,10436,10483,10555],
  [11200,11275,11342,11412,11480,11559]
]
assert.equal(new Set(draws.flat()).size,18)
const lane=seed=>playDraw(seed)[0]>>>25&3
for(const i of arenaIds.keys())assert.equal(new Set(draws.map(set=>lane(set[i]))).size,3)
const maps=arenaIds.map((map,i)=>({map,seed:draws[batch][i]}))
const randomSeed=(seat,seed)=>(Math.imul(seed,0x9e3779b1)+seat.charCodeAt(0))>>>0
const category=id=>specials.includes(id)?'missile':id==='stream'?'main':id
const round=x=>+x.toFixed(3)
const count=()=>({fired:0,hits:0,damage:0})
function line(sheet,id){assert.ok(id);return sheet[id]??=count()}

async function duel(fly,blue,red,{map,seed}){
  const ids=[blue,red],brains=[]
  const s=fly.create(false,seed,{map,physics:'realistic',blue:pilots[blue].kit,red:pilots[red].kit})
  assert.ok(!s.court&&s.p.every((p,i)=>p.flightModel===fly.revision&&p.pack===pilots[ids[i]].kit.pack&&p.gun==='stream'))
  const sides=ids.map(seat=>({seat,randomSeed:randomSeed(seat,seed),weapons:{},damage:0}))
  const fatal=new Set()
  let actions,firstHit=null,lastHit=null,contact=false
  try{
    for(const i of [0,1]){
      // Use the competition observation projection, seeded random stream,
      // standard AA bridge and metering. The simulated world has no court.
      brains.push(await compile(pilots[ids[i]].source,{competition:budget,randomSeed:sides[i].randomSeed}))
    }
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions=brains.map((vm,i)=>vm.tick(sense(s,i)))
      fly(s,actions)
      assert.ok(s.tick<=LIMIT)
      if(s.collision)contact=true
      // All three original builds use physical rounds only.
      for(const p of s.projectiles)if(p.born===s.tick)line(sides[p.owner].weapons,p.gun??p.card).fired++
      for(const i of [0,1]){
        const hit=s.strikes?.[i]
        if(hit?.tick!==s.tick)continue
        const contacts=s.contacts.filter(c=>c.owner===i&&c.part&&c.power>0)
        const power=contacts.reduce((sum,c)=>sum+c.power,0)
        assert.ok(power>=hit.loss&&hit.loss>0)
        firstHit??=s.tick;lastHit=s.tick
        sides[i].damage+=hit.loss
        for(const c of contacts){
          const id=c.gun??c.card,w=line(sides[i].weapons,id)
          w.hits++;w.damage+=hit.loss*c.power/power
          if(hit.fatal)fatal.add(id)
        }
      }
    }
  }catch(e){
    throw Error([fly.revision,blue,red,map,seed,s.tick,e.message].join(' '),{cause:e})
  }finally{
    for(const vm of brains)vm.dispose()
  }
  for(const [i,r] of sides.entries()){
    const p=s.p[i],rows=Object.values(r.weapons)
    assert.equal(rows.reduce((sum,w)=>sum+w.fired,0),p.shots+kitCapacity(p)-p.rockets)
    assert.ok(rows.every(w=>w.hits<=w.fired))
    assert.ok(Math.abs(rows.reduce((sum,w)=>sum+w.damage,0)-r.damage)<1e-7)
    assert.ok(r.damage<=100-s.p[1-i].life+1e-8)
    r.life=p.life
  }
  if(s.reason==='战机被击毁')assert.ok(fatal.size>0)
  const ending=fatal.size?(fatal.size===1&&s.reason==='战机被击毁'?[...fatal][0]:'mixed'):
    s.reason==='时间结束'?'timeout':s.reason==='空中相撞'?'collision':'terrain'
  return {winner:ids[s.winner]??'draw',end:s.tick,reason:s.reason,ending,
    fatalWeapons:[...fatal],contact,firstHit,lastHit,sides}
}

const counts=keys=>Object.fromEntries(Object.entries(Object.groupBy(keys,k=>k)).map(([k,v])=>[k,v.length]))
function median(ticks){
  if(!ticks.length)return null
  const a=ticks.sort((a,b)=>a-b),i=a.length>>1
  return round((a[i]+a[(a.length-1)>>1])/(2*HZ))
}
function totals(records,grouped=false){
  const out={},damage=records.reduce((sum,r)=>sum+r.damage,0)
  for(const record of records)for(const [id,w] of Object.entries(record.weapons)){
    const t=line(out,grouped?category(id):id)
    t.fired+=w.fired;t.hits+=w.hits;t.damage+=w.damage
  }
  for(const w of Object.values(out)){
    w.sharePercent=damage?round(100*w.damage/damage):0
    w.damage=round(w.damage)
  }
  return out
}
function summary(games){
  const rows=games.flatMap(g=>g.sides),hit=games.filter(g=>g.firstHit!=null)
  return {games:games.length,wins:counts(games.map(g=>g.winner)),endings:counts(games.map(g=>g.ending)),
    endingCategories:counts(games.map(g=>category(g.ending))),medianSec:median(games.map(g=>g.end)),
    meanSec:round(games.reduce((sum,g)=>sum+g.end,0)/(HZ*games.length)),
    contacts:games.filter(g=>g.contact).length,under20s:games.filter(g=>g.end<20*HZ).length,
    firstHitSec:median(hit.map(g=>g.firstHit)),combatSpanSec:median(hit.map(g=>g.lastHit-g.firstHit)),
    categories:totals(rows,true),weapons:totals(rows)}
}

const rows=[],batches=[]
if(combine){
  for(const [i,seeds] of draws.entries()){
    const data=JSON.parse(await readFile(target(i),'utf8'))
    assert.equal(data.rows.length,36)
    assert.equal(new Set(data.rows.map(r=>r.map+r.blue+r.red)).size,36)
    for(const r of data.rows)assert.equal(r.seed,seeds[arenaIds.indexOf(r.map)])
    batches.push(data)
    rows.push(...data.rows)
  }
}else for(const [i,seat] of seats.entries())for(const other of seats.slice(i+1)){
  for(const opening of maps)for(const [blue,red] of [[seat,other],[other,seat]]){
    const row={pair:seat+other,...opening,blue,red}
    for(const fly of [e5Step,e6Step])row[fly.revision]=await duel(fly,blue,red,opening)
    rows.push(row)
  }
  console.error(rows.length,'/',36,'paired scenarios')
}
assert.equal(rows.length,combine?108:36)
const results={}
for(const edition of ['E5','E6']){
  const games=rows.map(r=>r[edition])
  const byPair=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.pair))
    .map(([k,v])=>[k,summary(v.map(r=>r[edition]))]))
  results[edition]={...summary(games),byPair}
  console.log(edition,JSON.stringify(summary(games)))
}
const notes=[
  '三席首届下半场原装程序均按首届规则训练和优化。每对六图各'+(combine?'三条':'一条')+'固定开局，交换座次，同一程序两版两侧使用相同随机种子。',
  '程序先与公开清单核对文件校验值，再由项目 QuickJS 解释器运行。首届 AA 06 辅助工具和内部预测仍采用首届模型，实际对局采用各版自由对战，无裁判积分及加时。',
  '伤害按当帧实扣机况计，排除地形和相撞，同帧多件武器按标称伤害比例分配。多型号同帧致命单列混合，每局只记一次终结。',
  '这是三份旧程序适应新规则的有限样本，无法代表新规则下重新训练后的强度或真人胜率。'
]
// Save the actual configuration; round names alone can mask a changed motor.
const e6=combine?batches[0].e6:{pointsByCard,grazePoints,novaRadius,podPause,railTicks,runs}
// The first three runs predate this diagnostic, all used the original
// six-second cooldown. Never infer historical settings from today's build.
const cooldown=b=>b.decoyCooldownTicks??6*HZ
function measureCooldown(){
  const s=e6Step.create(true,0,{map:'coast',physics:'realistic',blue:pilots.E.kit})
  e6Step(s,[{flare:true},{}])
  assert.ok(s.p[0].flareCD>0)
  return s.p[0].flareCD
}
const decoyCooldownTicks=combine?cooldown(batches[0]):measureCooldown()
const roster=Object.fromEntries(seats.map(seat=>[seat,{entry:pilots[seat].entry,kit:pilots[seat].kit}]))
for(const b of batches){
  assert.deepEqual(b.roster,roster);assert.deepEqual(b.e6,e6)
  assert.equal(cooldown(b),decoyCooldownTicks)
  assert.equal(b.hz,HZ);assert.equal(b.limit,LIMIT)
}
const output={notes,roster,e6,decoyCooldownTicks,hz:HZ,limit:LIMIT,results,rows,
  ...(combine?{draws,runSecondsByBatch:batches.map(b=>b.runSeconds??null)}:{batch,runSeconds:round(performance.now()/1000)})}
await mkdir(new URL('.cache/',root),{recursive:true})
await writeFile(target(combine?'all':batch),JSON.stringify(output,null,2)+'\n','utf8')

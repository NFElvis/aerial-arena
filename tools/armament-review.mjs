// 游隼同机换边，每次只换主武，或把两枚青隼换成等槽位的挂载。
// stock = 两方都用游戏内火控。tuned = 只替换双方开火、换组和装填时机。
// 不加载画面。--root 可指向旧版本的源码目录，默认从仓库根目录运行。
// node tools/armament-review.mjs [--root=.cache/v322/base] [--holdout] [--out=file.json]
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {weaponReceipt} from '../src/weaponReport.ts'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'

export async function engine(root){
  const files=['core','catalog','payload','projectiles','fleet']
  const mods=await Promise.all(files.map(name=>import(pathToFileURL(resolve(root,'src',name+'.ts')).href)))
  return Object.assign({},...mods)
}

// The first two M rounds are the control for two contested slots. All
// boards retain four M reserves, one extra decoy and one boost module.
export function matches(game,seeds,holdout,policy='both',only){
  const {arenaIds,primaryIds,specials,glyph,parsePack}=game
  const kit=(gun='classic',pack='MMMMSSLB',missile='standard')=>({jet:'falcon',gun,pack:parsePack(pack),missile})
  const board=id=>kit('classic',(id==='pod'?'PP':glyph[id].repeat(2))+'MMMMFB',id==='pod'?'standard':id)
  const groups=[
    ...primaryIds.map(id=>[id,kit(id),kit()]),
    ...[...specials,'pod'].map(id=>[id,board(id),board('standard')])
  ]
  const list=[]
  for(let i=0;i<seeds;i++)for(const [k,map] of arenaIds.entries()){
    const seed=(holdout?2730:740)+i*arenaIds.length+k
    for(const mode of policy==='both'?['stock','tuned']:[policy]){
      for(const [key,candidate,reference] of groups){
        if(only&&!only.includes(key))continue
        // In the two mirror controls a seat swap repeats the same flight.
        // Store that match only once and count one exposure for each seat.
        const mirror=key==='standard'||key==='classic'
        assert.ok(candidate.pack&&reference.pack)
        for(const seat of mirror?[0]:[0,1]){
          const [blue,red]=seat?[reference,candidate]:[candidate,reference]
          list.push({id:list.length,seed,map,mode,key,seat,mirror,blue,red})
        }
      }
    }
  }
  return list
}

// An independent benchmark, NOT an extra difficulty. Only public snapshots
// and game constants. Preserve stick, throttle, evasion and decision cadence.
export function fireControl(game,o,action){
  if(!o.visible)return action
  const {self:a,other:b,loadout:l,target:r}=o
  const {guns,travel,HZ,relative,CHARGE_TICKS,missiles,minimumRange}=game
  const d=r.range,angle=Math.hypot(r.right*Math.cos(a.pitch),r.up)
  const link=l.pod&&d<guns.pod.range&&angle<.16
  const gun=link&&!('podLinked' in a)?'pod':l.primary
  const t=d/(travel[gun]*HZ)
  const lead=relative(a,{x:b.x+b.vx*t,y:b.y+b.vy*t,z:b.z+b.vz*t})
  const error=Math.hypot(lead.right*Math.cos(a.pitch),lead.up)
  const window={classic:.083,stream:.114,laser:.056,heavy:.04,pod:.088}[gun]
  const close=error<window+Math.min(.08,6/Math.max(d,1))
  const ready=gun==='heavy'?a.charge>=CHARGE_TICKS:
    gun==='laser'||gun==='stream'?!a.overheat&&(a.heat<82||error<.022):true
  const fire=(close&&ready&&d<guns[gun].range)||(link&&error<.09)
  const reload=!fire&&!link&&d>guns[gun].range+560&&a.ammo<l.clip*.4&&gun!=='laser'
  // Save the long-range group below its minimum. Preserve locks, take
  // a fresh group as it comes in range and give the pair one full cycle.
  const inRange=id=>l.remaining[id]&&d>=minimumRange(id)&&d<missiles[id].range
  const order=['horizon','comet','twin','nova','swift','standard']
  const pick=order.find(id=>inRange(id)&&(id!=='horizon'||l.horizonWait<=game.BRAIN))
  const keep=a.flight||l.pending||a.lock&&inRange(l.selected)
  const select=keep?undefined:pick
  const active=select??l.selected
  const missile=angle<(active==='swift'?.36:active==='nova'?.27:.21)&&d>145
  return {...action,fire,pod:link,reload,missile,select}
}

const counts=()=>({shots:0,hits:0,graze:0,points:0})
const counter=(player,key)=>player.weapons[key]??=counts()
const source=(p,reserve)=>reserve.has(p.id)?'reserve':p.gun??p.card

// The ledger uses actual damage after the victim's remaining health is
// applied. Never allocate a simultaneous multi-weapon overkill arbitrarily.
function receipt(s,i,player,reserve){
  const hit=weaponReceipt(s,i,c=>source(c,reserve))
  if(!hit)return
  const {key}=hit
  for(const c of hit.contacts){
    assert.ok(c.key)
    const stat=counter(player,c.key)
    stat.hits++
    if(c.graze)stat.graze++
    stat.points+=c.points
  }
  if(hit.shared)counter(player,key).points+=hit.loss
  player.first??={tick:s.tick,key}
  player.last=s.tick
  if(hit.fatal)player.finish=key
}

export function play(g,task,level){
  const {seed,map,blue,red,mode}=task
  const {BRAIN,HZ,CEILING,LIMIT,create,step,sense,bot}=g
  const s=create(false,seed,{physics:'realistic',map,blue,red})
  const players=s.p.map(()=>({weapons:{},last:0}))
  const reserve=new Set()
  let actions,high=0,contact=false
  while(s.winner===null&&s.tick<LIMIT){
    if(s.tick%BRAIN===0){
      actions=[0,1].map(i=>{
        const o=sense(s,i),input=bot(o,task.pilots?.[i]??level)
        return mode==='stock'?input:fireControl(g,o,input)
      })
    }
    step(s,actions)
    if(s.collision)contact=true
    if(Math.max(s.p[0].y,s.p[1].y)>=CEILING-300)high++
    // New pieces are appended after the contact pass. This counts a pair
    // as two launches and both pod barrels even on a shared trigger.
    for(let j=s.projectiles.length-1;j>=0&&s.projectiles[j].born===s.tick;j--){
      const p=s.projectiles[j]
      // In the all-M control, only lanes 0 and 1 are being tested.
      // Keep the remaining four M rounds in the same reserve bucket as
      // the four M rounds of the challenger, including their later impacts.
      if(task.key&&!g.primaryIds.includes(task.key)&&p.card==='standard'&&
        (s.p[p.owner].pack!=='MMMMMMFB'||p.lane>=2))reserve.add(p.id)
      counter(players[p.owner],source(p,reserve)).shots++
    }
    if(s.contacts.length)for(const i of [0,1])receipt(s,i,players[i],reserve)
  }
  assert.notEqual(s.winner,null)
  for(const [i,p] of s.p.entries()){
    const ledger=Object.values(players[i].weapons)
    const shots=ledger.reduce((sum,c)=>sum+c.shots,0)
    const points=ledger.reduce((sum,c)=>sum+c.points,0)
    const target=s.p[1-i]
    assert.equal(shots,p.shots+g.kitCapacity(p)-p.rockets)
    assert.ok(points<=100-target.life)
    if(!contact&&!target.crashed)assert.equal(points,100-target.life)
    assert.equal(p.rockets,g.totalStores(p.stock))
    assert.ok(p.realistic&&Number.isFinite(p.life+p.x+p.y+p.z))
  }
  const life=s.p.map(a=>a.life)
  const limit=s.reason==='时间结束',full=limit&&life.every(x=>x===100)
  return {...task,players,win:s.winner,life,end:s.tick,reason:s.reason,limit,full,
    highFull:full&&high>=30*HZ,contact,quiet:limit&&s.tick-Math.max(...players.map(p=>p.last))>=30*HZ}
}

function exposure(rows,key,opponent=false){
  const stats={...counts(),used:0,landed:0,open:0,finish:0}
  for(const {players,seat,win} of rows){
    const i=opponent?1-seat:seat
    const a=players[i],b=players[1-i],w=a.weapons[key]
    if(!w)continue
    for(const k of ['shots','hits','graze','points'])stats[k]+=w[k]
    if(w.shots)stats.used++
    if(w.hits)stats.landed++
    if(a.first?.key===key&&(!b.first||a.first.tick<b.first.tick))stats.open++
    if(a.finish===key&&win===i)stats.finish++
  }
  return stats
}

export function summary(rows){
  const groups=Object.groupBy(rows,t=>t.mode+'/'+t.key)
  const stats={}
  for(const [name,games] of Object.entries(groups)){
    const rows=games.flatMap(t=>t.mirror?[t,{...t,seat:1}]:[t])
    const count=fn=>rows.filter(fn).length
    const sum=fn=>rows.reduce((v,r)=>v+fn(r),0)
    const {key}=rows[0]
    const reference=rows[0].red.pack==='MMMMSSLB'?'classic':'standard'
    stats[name]={games:games.length,n:rows.length,wins:count(t=>t.win===t.seat),draws:count(t=>t.win===2),
      limit:count(t=>t.limit),quiet:count(t=>t.quiet),full:count(t=>t.full),highFull:count(t=>t.highFull),
      contact:count(t=>t.contact),lifeDiff:sum(t=>t.life[t.seat]-t.life[1-t.seat]),
      weapon:exposure(rows,key),reference:exposure(rows,reference,true)}
  }
  return stats
}

async function run(){
  const {values:v}=parseArgs({options:{
    root:{type:'string',default:'.'},holdout:{type:'boolean',default:false},
    seeds:{type:'string',default:'12'},jobs:{type:'string',default:'4'},out:{type:'string'},
    level:{type:'string',default:'hunter'},policy:{type:'string',default:'both'},
    only:{type:'string'},help:{type:'boolean'},table:{type:'boolean'}
  }})
  if(v.help)return console.log([
    'node tools/armament-review.mjs --table --out=.cache/balance.json',
    '--root=.  源码目录。可指定旧版本。--jobs=4  并行数。--level=hunter 或 ace。',
    '--seeds=12  每图开局数，1 到 40。默认从 740 开始，另加 --holdout 从 2730 开始。',
    '--policy=both  stock 为游戏火控，tuned 为评测火控。两方同时换，驾驶程序不变。',
    '--only=laser,horizon  可只跑指定组，默认全量。',
    '每组用同一开局交换座位。同装对照只打一局，蓝红方各计一个装备样本。',
    '四种主武均配 MMMMSSLB。挂载只换两格，另外四枚青隼记为 reserve，另保留 FB。',
    'weapon 记录受测装备，reference 记录同场基准。先手排除同帧，收尾只算直接击毁获胜。',
    'points 扣除超出剩余机况的伤害。多种武器同时击中且伤害溢出时合记 joint。',
    '默认输出 JSON，--table 改为简表。--out 保存含每局种子、整备和双方记录的完整 JSON。'
  ].join('\n'))
  const jobs=Number(v.jobs),seeds=Number(v.seeds),root=resolve(v.root)
  assert.ok(Number.isInteger(jobs)&&jobs>=1&&jobs<=16)
  assert.ok(Number.isInteger(seeds)&&seeds>=1&&seeds<=40)
  assert.ok(['hunter','ace'].includes(v.level)&&['stock','tuned','both'].includes(v.policy))
  const [game,pkg]=await Promise.all([engine(root),readFile(resolve(root,'package.json'),'utf8')])
  const only=v.only?.split(',')
  const tasks=matches(game,seeds,v.holdout,v.policy,only)
  if(only?.some(k=>!tasks.some(t=>t.key===k)))throw Error('未知的武器组')
  const chunks=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((ok,bad)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{root,level:v.level,tasks:tasks.filter(t=>t.id%jobs===i)}})
    let result
    w.once('message',rows=>{result=rows})
    w.once('error',bad)
    w.once('exit',code=>code||!result?bad(Error('worker '+i+' stopped')):ok(result))
  })))
  const rows=chunks.flat().sort((a,b)=>a.id-b.id)
  assert.equal(rows.length,tasks.length)
  assert.ok(rows.every((r,i)=>r.id===i))
  const stats=summary(rows)
  const meta={version:JSON.parse(pkg).version,seeds,holdout:v.holdout,level:v.level,policy:v.policy,only,games:rows.length}
  if(v.out)await writeFile(v.out,JSON.stringify({...meta,stats,rows})+'\n','utf8')
  if(!v.table)return console.log(JSON.stringify({...meta,stats}))
  console.log(meta.version,v.level,rows.length+' 局，同装组一局取双方各一个样本')
  console.table(Object.fromEntries(Object.entries(stats).map(([name,s])=>{
    const [mode,key]=name.split('/'),w=s.weapon
    const label=(mode==='stock'?'原生 ':'专项 ')+(game.guns[key]??game.missiles[key]).name
    return [label,{样本:s.n,胜:s.wins,平:s.draws,到时:s.limit,满血:s.full,使用:w.used,
      命中:w.hits+'/'+w.shots,场均实伤:+(w.points/s.n).toFixed(1),
      同场基准:+(s.reference.points/s.n).toFixed(1),先手:w.open,收尾:w.finish}]
  })))
}
if(!isMainThread&&workerData?.tasks){
  const g=await engine(workerData.root)
  parentPort.postMessage(workerData.tasks.map(t=>play(g,t,workerData.level)))
}else if(import.meta.main)await run()

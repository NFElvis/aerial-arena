// Free flight balance study. No official court or cup programs are run.
// node tools/envelope/e6-duels.mjs --edition=E5 --workers=8
// node tools/envelope/e6-duels.mjs --edition=E6 --workers=8
// node tools/envelope/e6-duels.mjs --edition=E6 --quick
// node tools/envelope/e6-duels.mjs --edition=E6 --varied
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {playDraw} from '../../src/approaches.ts'
import {arenaIds,kitCapacity} from '../../src/catalog.ts'
import {sense} from '../../src/e6/observe.ts'
import {BRAIN,HZ,LIMIT,skyDist} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {parsePack,specials} from '../../src/payload.ts'

// Change just the two occupied slots, or compare primary guns without
// auxiliary fire. Every pilot gets the same initial card and two F pods.
const kit=(pack,gun='stream')=>({pack:parsePack(pack),gun,missile:'swift'})
const cup=kit('PPSSNNFF'),plain=kit('MMSSNNFF')
// Independent opening draws with player-facing preset boards. These
// games assess whole match pacing, not isolated weapon strength.
const varied=isMainThread?process.argv.includes('--varied'):workerData.varied
const preset=(pack,gun,missile)=>({...kit(pack,gun),missile})
const balanced=preset('MMMMSSLB','classic','standard')
const sets=varied?{
  balanced:[balanced,balanced],
  close:[preset('PPMMSSSS','stream','swift'),preset('MMSSSSNF','laser','swift')],
  heavy:[preset('RRMSLLNB','heavy','comet'),preset('DDDDMSNB','classic','twin')],
  far:[preset('MMSSLLBB','heavy','horizon'),preset('MMSSNNFB','laser','nova')]
}:{
  standard:[cup,plain],swift:[cup,kit('SSSSNNFF')],horizon:[cup,kit('SSLLNNFF')],
  twin:[cup,kit('DDSSNNFF')],comet:[cup,kit('RRSSNNFF')],
  classic:[plain,kit(plain.pack,'classic')],heavy:[plain,kit(plain.pack,'heavy')],
  laser:[plain,kit(plain.pack,'laser')]
}
const skills=['hunter','ace']
const seeds=[8190,8192,8191,8230,8196,8199,8193,8197]
assert.deepEqual(seeds.map(seed=>playDraw(seed)[0]>>>24&7),[0,1,2,3,4,5,6,7])
const round=n=>+n.toFixed(3)
const category=id=>specials.includes(id)?'missile':['classic','stream','heavy'].includes(id)?'cannon':id
function weapon(side,id){
  assert.ok(id)
  return side.weapons[id]??={fired:0,hits:0,damage:0,fireMeters:0,hitMeters:0,splash:0}
}
function finish(s,ids){
  if(ids.size&&s.reason!=='战机被击毁')return 'mixed'
  if(s.reason==='时间结束')return 'timeout'
  if(s.reason==='空中相撞')return 'collision'
  if(s.reason!=='战机被击毁'){
    assert.ok(s.p.some(a=>a.crashed),s.reason)
    return 'terrain'
  }
  assert.ok(ids.size>0,'missing fatal contact')
  return ids.size===1?[...ids][0]:'mixed'
}

function duel(fly,{jet,map,seed,skill,variant},seat){
  const kits=sets[variant].map(k=>({...k,jet}))
  const s=fly.create(false,seed,{map,physics:'realistic',blue:kits[seat],red:kits[1-seat]})
  const stats=s.p.map((p,i)=>{
    const k=kits[i^seat]
    assert.ok(p.realistic&&p.flightModel===fly.revision&&p.jet===jet&&p.pack===k.pack&&
      p.gun===k.gun&&p.missile===k.missile)
    return {weapons:{},flares:p.flares,damage:0,shots:0,podShots:0,rockets:p.rockets}
  })
  const kills=new Set()
  let actions,firstHit=null,lastHit=null,contact=false
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=[0,1].map(i=>fly.bot(sense(s,i),skill))
    fly(s,actions)
    if(s.tick>LIMIT)throw Error('match past limit')
    if(s.collision)contact=true
    // Pilot counters count trigger output even for same-tick beams that
    // leave no projectile in the snapshot. A twin launch counts twice.
    const d=skyDist(...s.p)
    for(let i=0;i<2;i++){
      const p=s.p[i],r=stats[i]
      if(p.shots!==r.shots){
        const pod=(p.podShots??0)-r.podShots,main=p.shots-r.shots-pod
        if(main){
          const t=weapon(r,p.gun);t.fired+=main;t.fireMeters+=d*main
          // A continuous beam can illuminate the aircraft without yet
          // removing a full point of life. Count such a frame as a hit.
          if(fly.revision==='E6'&&p.gun==='laser'){
            assert.ok(main===1&&p.laserBeam)
            if(p.laserBeam.hit){t.hits++;t.hitMeters+=d}
          }
        }
        if(pod){const t=weapon(r,'pod');t.fired+=pod;t.fireMeters+=d*pod}
        r.shots=p.shots;r.podShots=p.podShots??0
      }
      if(p.rockets!==r.rockets){
        const fired=s.projectiles.filter(q=>q.owner===i&&q.born===s.tick&&q.card)
        assert.equal(fired.length,r.rockets-p.rockets)
        for(const q of fired){const t=weapon(r,q.card);t.fired++;t.fireMeters+=d}
        r.rockets=p.rockets
      }
      // Read the strike receipt, never infer weapon damage from a crash.
      // Sum this tick only; Strike.total can include earlier bursts.
      const hit=s.strikes?.[i]
      if(hit?.tick!==s.tick)continue
      const contacts=s.contacts.filter(c=>c.owner===i&&c.power>0)
      const total=contacts.reduce((sum,c)=>sum+c.power,0)
      assert.ok(total>=hit.loss-1e-8)
      r.damage+=hit.loss
      firstHit??=s.tick;lastHit=s.tick
      for(const c of contacts){
        const id=c.gun??c.card,w=weapon(r,id)
        if(id!=='laser'||fly.revision!=='E6'){w.hits++;w.hitMeters+=d}
        w.splash+=+!!c.splash
        w.damage+=hit.loss*c.power/total
        if(hit.fatal)kills.add(id)
      }
    }
  }
  stats.forEach((r,i)=>{
    const p=s.p[i],weapons=Object.values(r.weapons)
    r.flares-=p.flares
    assert.ok(Number.isFinite(p.x+p.y+p.z+p.speed+p.life))
    assert.ok(r.damage<=100-s.p[1-i].life+1e-8)
    assert.equal(weapons.reduce((sum,w)=>sum+w.fired,0),p.shots+kitCapacity(p)-p.rockets)
    assert.ok(weapons.every(w=>w.hits<=w.fired))
    assert.ok(Math.abs(weapons.reduce((sum,w)=>sum+w.damage,0)-r.damage)<1e-8)
  })
  const ending=finish(s,kills)
  return {seat,winner:s.winner===2?'draw':s.winner===seat?'reference':'alternative',
    end:s.tick,reason:s.reason,ending,fatalWeapons:[...kills],contact,firstHit,lastHit,
    reference:stats[seat],alternative:stats[1-seat]}
}

const sides=['reference','alternative']
const counts=keys=>Object.fromEntries(Object.entries(Object.groupBy(keys,k=>k)).map(([k,v])=>[k,v.length]))
const sum=(array,key)=>array.reduce((s,x)=>s+x[key],0)
function totals(records,grouped=false){
  const weapons={}
  const damage=sum(records,'damage')
  for(const r of records){
    for(const [id,w] of Object.entries(r.weapons)){
      const t=weapon({weapons},grouped?category(id):id)
      for(const key of Object.keys(w))t[key]+=w[key]
    }
  }
  for(const w of Object.values(weapons)){
    w.hitPercent=round(100*w.hits/w.fired)
    w.damagePercent=damage?round(100*w.damage/damage):0
    w.damage=round(w.damage)
    w.fireMeters=round(w.fireMeters/w.fired)
    w.hitMeters=w.hits?round(w.hitMeters/w.hits):null
  }
  return weapons
}
function median(ticks){
  if(!ticks.length)return null
  const a=ticks.sort((a,b)=>a-b),m=Math.floor(a.length*.5)
  return round((a[m]+a[Math.floor((a.length-1)*.5)])/(2*HZ))
}
function summary(pairs){
  const games=pairs.flatMap(p=>p.games),n=games.length
  const hits=games.filter(g=>g.firstHit!=null)
  const records=games.flatMap(g=>sides.map(side=>g[side]))
  const bySide=Object.fromEntries(sides.map(side=>{
    const entries=games.map(g=>g[side])
    const won=games.filter(g=>g.winner===side)
    return [side,{won:won.length,winPercent:round(100*won.length/n),
      wonBothSides:pairs.filter(p=>p.games.every(g=>g.winner===side)).length,
      damage:sum(entries,'damage'),damagePerGame:round(sum(entries,'damage')/n),
      flares:sum(entries,'flares'),endings:counts(won.map(g=>g.ending)),
      weapons:totals(entries),categories:totals(entries,true)}]
  }))
  return {games:n,wins:counts(games.map(g=>g.winner)),medianSec:median(games.map(g=>g.end)),
    meanSec:round(sum(games,'end')/(n*HZ)),meanDamage:round(sum(records,'damage')/(2*n)),
    anyContact:games.filter(g=>g.contact).length,under20s:games.filter(g=>g.end<20*HZ).length,
    noWeaponHit:n-hits.length,firstHitSec:median(hits.map(g=>g.firstHit)),
    combatSpanSec:median(hits.map(g=>g.lastHit-g.firstHit)),
    endings:counts(games.map(g=>g.ending)),endingCategories:counts(games.map(g=>category(g.ending))),
    weapons:totals(records),categories:totals(records,true),...bySide}
}

if(isMainThread){
  const {values:args}=parseArgs({options:{
    varied:{type:'boolean'},quick:{type:'boolean'},read:{type:'boolean'},edition:{type:'string',default:'E6'},
    workers:{type:'string',default:'8'},out:{type:'string'}
  }})
  const {edition}=args,workers=Number(args.workers)
  assert.ok(['E5','E6'].includes(edition)&&Number.isInteger(workers)&&workers>=1&&workers<=32)
  const jets=args.quick?['wisp']:jetIds,maps=args.quick?['coast']:arenaIds
  const jobs=[]
  for(const [m,map] of maps.entries())for(const [j,jet] of jets.entries()){
    const seed=varied?29430+m*jets.length+j:seeds[(m*jets.length+j)%seeds.length]
    for(const skill of skills)for(const variant of Object.keys(sets))jobs.push({jet,map,seed,skill,variant})
  }
  await mkdir('.cache',{recursive:true})
  const out=args.out??'.cache/e6-duels-'+edition+(varied?'-varied':'')+(args.quick?'-quick':'')+'.json'
  const prior=args.read?JSON.parse(await readFile(out,'utf8')):undefined
  if(prior){assert.equal(prior.edition,edition);assert.deepEqual(prior.sets,sets)}
  const rows=prior?.rows??[]
  if(!args.read){
    let next=0,done=0
    await Promise.all(Array.from({length:Math.min(workers,jobs.length)},async()=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:{edition,varied}})
      const send=()=>worker.postMessage(next<jobs.length?{id:next,job:jobs[next++]}:null)
      worker.on('message',({id,games})=>{
        rows[id]={...jobs[id],games}
        if(++done%60===0)console.error(edition,done*2,'/',jobs.length*2)
        send()
      })
      send()
      const [status]=await once(worker,'exit')
      assert.equal(status,0)
    }))
  }
  assert.equal(rows.filter(Boolean).length,jobs.length)
  for(const [i,{games,...job}] of rows.entries()){
    assert.deepEqual(job,jobs[i]);assert.deepEqual(games.map(g=>g.seat),[0,1])
    for(const g of games)if(g.fatalWeapons.length&&g.reason!=='战机被击毁')g.ending='mixed'
  }
  const groups=(list,key)=>Object.fromEntries(Object.entries(Object.groupBy(list,key)).map(([k,v])=>[k,summary(v)]))
  const all=summary(rows),byVariant=groups(rows,r=>r.variant)
  for(const [id,v] of Object.entries(byVariant))v.bySkill=groups(rows.filter(r=>r.variant===id),r=>r.skill)
  const byTest=groups(rows,r=>varied?'preset':sets[r.variant][0]===cup?'replacePods':'changeGun')
  const bySkill=groups(rows,r=>r.skill),byJet=groups(rows,r=>r.jet),byMap=groups(rows,r=>r.map)
  const notes=[
    varied?'不同开局，常用整备组合，同机同档，交换座次，各组合胜率含平局。':'每个开局同机型同档程序，双向交换座次，双方初选雨燕。五组替换吊舱，三组更换主炮，分组胜率均含平局。',
    '实扣机况取当帧武器伤害回执，排除飞机接触与地形。同帧多种武器按本帧标称伤害比例分摊实际损失。',
    '每局终结原因只计一次。依据当帧致命伤害，涉及多种型号或同时相撞、触地时归入 mixed。近炸归所属弹种。',
    '发射和命中距离均为对应帧双方机身中心相距米数的算术平均值。双发逐枚统计，吊舱成对射击计两发。',
    'E5 星弦计脉冲数，E6 星弦计照射帧和接触帧，包括只累计热量的照射。两版星弦使用量单位不同。',
    'firstHitSec 和 combatSpanSec 是有武器伤害对局的首次命中时间与首末命中间隔中位数。'
  ]
  await writeFile(out,JSON.stringify({edition,sets,notes,all,byVariant,byTest,bySkill,byJet,byMap,rows})+'\n','utf8')
  console.log(out,all.games,all.medianSec,all.endingCategories,all.endings)
  for(const [id,v] of Object.entries(byVariant))console.log(id,v.wins,v.medianSec)
}else{
  const engines=await import('./physical.mjs')
  const fly=engines[workerData.edition.toLowerCase()+'Step']
  assert.equal(fly?.revision,workerData.edition)
  parentPort.on('message',task=>{
    if(!task)return parentPort.close()
    const {id,job}=task
    parentPort.postMessage({id,games:[0,1].map(seat=>duel(fly,job,seat))})
  })
}

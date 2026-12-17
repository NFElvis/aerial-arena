// Paired game review. A row counts one match. Keep pilot tier, starting
// position, map and seed together so a result can be reopened in the browser.
import {parseArgs} from 'node:util'
import {isMainThread,Worker,workerData,parentPort} from 'node:worker_threads'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {BRAIN,HZ,LIMIT,create,step,sense,bot} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {arenaIds,kitCapacity} from '../src/catalog.ts'
import {activeCount,plans,defaultPack,pointsByCard,primaryIds,specials,totalStores} from '../src/payload.ts'
import {difficulties} from '../src/exhibition.ts'
import {rotateStores} from '../src/stores.ts'

export function matchList(suite,n,start=0){
  const tasks=[]
  function add(group,map,seed,level,blue,red,flip=0){
    tasks.push({id:tasks.length,group,map,seed,level,blue,red,flip})
  }
  const kit=(jet='falcon',pack=defaultPack,gun='classic')=>({jet,gun,pack})
  for(const map of arenaIds)for(let seed=start;seed<start+n;seed++){
    if(suite==='spread'){
      // One distinct start per map, pair and round. Swap seats at that same
      // start. Do not confuse four seeds repeated 120 times with 480 starts.
      for(const [index,a] of jetIds.entries())for(const b of jetIds.slice(index+1)){
        const different=start+tasks.length/2
        if(different>=3000)throw Error('独立开局编号超出 2999，请减少 seeds 或 start')
        add('spread',map,different,'hunter',kit(a),kit(b))
        add('spread',map,different,'hunter',kit(b),kit(a))
      }
    }else if(suite==='fleet'){
      for(const a of jetIds)for(const b of jetIds)if(a!==b)add('fleet',map,seed,'hunter',kit(a),kit(b))
    }else if(suite==='tiers'){
      for(const level of difficulties){
        const old={jet:'falcon',gun:'classic',missile:'standard'}
        add(level+'/single',map,seed,level,old,old)
        add(level+'/mixed',map,seed,level,kit(),kit())
      }
    }else if(suite==='pairs'){
      // Change only one variable at a time. A pair plays twice, swapping seats.
      const pairs=[
        ...plans.slice(1).map(p=>['board/'+p.pack,kit('falcon',p.pack)]),
        ...primaryIds.slice(1).map(k=>['card/'+k,kit('falcon',defaultPack,k)])]
      for(const [name,candidate] of pairs){
        add(name,map,seed,'hunter',candidate,kit())
        add(name,map,seed,'hunter',kit(),candidate,1)
      }
    }else throw Error('suite 必须是 fleet、spread、tiers 或 pairs')
  }
  return tasks
}

// Trial from the first mixed-board build. No production switch changes the rules.
function control(view,level){
  const action=bot(view,level),a=view.self
  if(workerData.rotation==='long'&&level==='rookie'&&view.visible&&a.stock){
    action.select=rotateStores(a,view.time).select
    return action
  }
  if(workerData.rotation!=='clock'||!view.visible||!a.stock)return action
  const available=specials.filter(id=>activeCount(a.stock,id)>0)
  const first=Math.max(0,available.findIndex(id=>id===a.initialType))
  const used=kitCapacity(a)-a.rockets
  action.select=a.flight||a.lock?undefined:available.length<2?available.find(id=>id===a.missile):
    available[(first+used+Math.floor(view.time/8))%available.length]
  return action
}
function play(t){
  const {seed,level,map,blue,red}=t
  const s=create(false,seed,{physics:'realistic',map,blue,red})
  let actions,prev=200,last=0,contact=false,first=0,changes=0,near=0
  const behind=[0,0],seen=new Set(),used=new Set()
  const attributed=[0,0]
  const previousHits=[0,0],previousExtras=[0,0],life=[100,100]
  const check=()=>{
    for(const p of s.p)if(p.stock){
      assert.equal(p.rockets,totalStores(p.stock))
      assert.ok(p.rockets<=kitCapacity(p))
    }
  }
  while(s.winner===null&&s.tick<LIMIT){
    if(s.tick%BRAIN===0){
      actions=[0,1].map(i=>control(sense(s,i),level))
      check()
    }
    const before=s.p.map(p=>p.rockets)
    step(s,actions)
    const [a,b]=s.p
    if((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2<800**2)near++
    for(const [i,p] of s.p.entries()){
      if(p.rockets<before[i])used.add(p.missile)
      if(p.podShots||p.gun==='pod'&&p.shots)seen.add(i)
      // Credit only unambiguous health changes. Exclude contact, scenery,
      // simultaneous categories and any overkill beyond the opponent's life.
      const other=s.p[1-i]
      const main=p.hits>previousHits[i],extra=p.rocketHits>previousExtras[i]
      const delta=life[1-i]-other.life
      if(delta>0&&main!==extra&&!other.crashed&&s.collision?.tick!==s.tick)
        attributed[main?0:1]+=delta
      previousHits[i]=p.hits
      previousExtras[i]=p.rocketHits
    }
    life[0]=a.life;life[1]=b.life
    if(s.collision)contact=true
    if(a.life+b.life<prev){
      prev=a.life+b.life;changes++
      last=s.tick
      if(!first)first=s.tick
      behind[0]=Math.max(behind[0],b.life-a.life)
      behind[1]=Math.max(behind[1],a.life-b.life)
    }
  }
  check()
  assert.notEqual(s.winner,null)
  assert.ok(s.p.every(p=>Number.isFinite(p.life+p.x+p.y+p.z)))
  const win=s.winner
  return {...t,win,end:s.tick,first,last,changes,why:s.reason,contact,life:s.p.map(p=>p.life),
    deficit:win===2?0:behind[win],gun:s.p.some(p=>p.hits>0),special:s.p.some(p=>p.rocketHits>0),
    mixed:used.size>1,pod:seen.size>0,attributed,near}
}

export function summary(rows){
  const groups=Object.groupBy(rows,r=>r.group)
  const stats={}
  for(const [name,items] of Object.entries(groups)){
    const count=test=>items.filter(test).length
    const win=i=>count(r=>r.win!==2&&(r.win^r.flip)===i)
    const times=items.map(r=>r.end).sort((a,b)=>a-b),n=times.length
    const [main,extra]=[0,1].map(i=>items.reduce((s,r)=>s+(r.attributed?.[i]??0),0))
    const lost=items.reduce((s,r)=>s+200-r.life[0]-r.life[1],0)
    stats[name]={n,wins:[win(0),win(1)],draws:count(r=>r.win===2),
      points:[main,extra,lost-main-extra],
      mainShare:main+extra?+(100*main/(main+extra)).toFixed(1):null,
      nearSeconds:+(items.reduce((s,r)=>s+(r.near??0),0)/n/HZ).toFixed(1),
      median:+((times[(n-1)>>1]+times[n>>1])/2/HZ).toFixed(1),
      under20:count(r=>r.end<20*HZ),limit:count(r=>r.end>=LIMIT),
      quiet:count(r=>r.end-r.last>=30*HZ),collision:count(r=>r.why==='空中相撞'),
      bothOut:count(r=>r.life.every(h=>h<=0)),comeback:count(r=>r.deficit>=20),
      main:count(r=>r.gun),extra:count(r=>r.special),both:count(r=>r.gun&&r.special),
      mixed:count(r=>r.mixed),pod:count(r=>r.pod)}
  }
  return stats
}

function integer(name,value,lo,hi){
  if(!/^\d+$/.test(value)||Number(value)<lo||Number(value)>hi)throw Error(name+' 应在 '+lo+' 到 '+hi+' 之间')
  return Number(value)
}
async function run(){
  const {values:v}=parseArgs({options:{
    rotation:{type:'string',default:'pilot'},scoring:{type:'string',default:'live'},
    suite:{type:'string',default:'tiers'},jobs:{type:'string',default:'4'},
    seeds:{type:'string',default:'3'},start:{type:'string',default:'0'},out:{type:'string'}
  }})
  const jobs=integer('jobs',v.jobs,1,16),n=integer('seeds',v.seeds,1,100),start=integer('start',v.start,0,3000-n)
  if(!['clock','pilot','long'].includes(v.rotation))throw Error('rotation 必须是 clock、long 或 pilot')
  if(!['live','original','proposal'].includes(v.scoring))throw Error('scoring 必须是 live、original 或 proposal')
  const jobsList=matchList(v.suite,n,start)
  const count=Math.min(jobs,jobsList.length)
  const chunks=await Promise.all(Array.from({length:count},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{review:true,scoring:v.scoring,rotation:v.rotation,tasks:jobsList.filter(t=>t.id%count===i)}})
    let result
    w.once('message',r=>{result=r})
    w.once('error',reject)
    w.once('exit',code=>code||!result?reject(Error('测量进程未完成 '+i)):resolve(result))
  })))
  const rows=chunks.flat().sort((a,b)=>a.id-b.id)
  assert.equal(rows.length,jobsList.length)
  assert.ok(rows.every((r,i)=>r.id===i))
  const stats=summary(rows)
  if(v.out)await writeFile(v.out,JSON.stringify({suite:v.suite,scoring:v.scoring,rotation:v.rotation,n,start,stats,rows})+'\n','utf8')
  console.log(JSON.stringify(stats))
}
if(!isMainThread&&workerData?.review){
  // The scoring comparison runs in disposable workers. The live application,
  // including viewer, difficulty, challenge and pilot code, has no such option.
  if(workerData.scoring==='original')Object.assign(pointsByCard,{standard:28,swift:17,horizon:29})
  if(workerData.scoring==='proposal')Object.assign(pointsByCard,{standard:42,swift:35,horizon:44})
  parentPort.postMessage(workerData.tasks.map(play))
}
else if(import.meta.main)await run()

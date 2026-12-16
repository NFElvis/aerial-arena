// Lethality: how matches end and where damage comes from. Both seats carry the
// same missile (or gun when --guns is passed), same jet, same pilot skill;
// 6 maps x hunter/ace x 24 games. Damage is attributed per frame to the missile
// or gun hit counter that rose. Also tracks % of match time spent inside gun range (< 1.3 km).
// Usage (repo root):
//   node tools/lethality.mjs . standard,swift,horizon [out.json]
//   node tools/lethality.mjs . classic,stream,heavy,laser --guns [out.json]
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {availableParallelism} from 'node:os'
import {writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
const repo=process.argv[2]
const byGun=process.argv.includes('--guns')
const one=process.argv.find(a=>a.startsWith('--one='))?.slice(6)
if(one){
  const R=p=>pathToFileURL(repo+'/'+p).href
  const {bot,sense,step,create,BRAIN,HZ}=await import(R('src/core.ts'))
  const {fromLink,capacity}=await import(R('src/catalog.ts'))
  const [item,skill,map,games]=one.split(',')
  const params=byGun
    ?{physics:'realistic',map,gun:item,red_gun:item,missile:'standard',red_missile:'standard'}
    :{physics:'realistic',map,missile:item,red_missile:item}
  const setup=fromLink(new URLSearchParams(params))
  const out=[]
  for(let j=0;j<+games;j++){
    const s=create(false,Math.floor(j/2),j%2?{...setup,blue:setup.red,red:setup.blue}:setup)
    const dmg=[{gun:0,msl:0,other:0},{gun:0,msl:0,other:0}],empty=[null,null]
    let actions,inGunRange=0
    while(s.winner===null){
      const life=s.p.map(p=>p.life),gh=s.p.map(p=>p.hits),mh=s.p.map(p=>p.rocketHits)
      if(s.tick%BRAIN===0)actions=[0,1].map(i=>bot(sense(s,i),skill))
      step(s,actions)
      const [a,b]=s.p
      if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1300)inGunRange++
      for(const i of [0,1]){
        const lost=life[i]-s.p[i].life,att=1-i
        if(lost>0){const k=s.p[att].rocketHits>mh[att]?'msl':s.p[att].hits>gh[att]?'gun':'other';dmg[att][k]+=lost}
        if(empty[i]===null&&s.p[i].rockets===0&&!s.p[i].flight)empty[i]=s.tick/HZ
      }
    }
    out.push({reason:s.reason,seconds:s.tick/HZ,winner:s.winner,dmg,empty,gunRangeRatio:inGunRange/Math.max(1,s.tick),
      left:s.p.map(p=>p.rockets),cap:capacity(s.p[0].gun),gun:s.p.map(p=>[p.hits,p.shots]),life:s.p.map(p=>p.life),crashed:s.p.map(p=>p.crashed)})
  }
  console.log(JSON.stringify(out));process.exit(0)
}
const args=process.argv.slice(3).filter(a=>!a.startsWith('--'))
const items=args[0].split(','),outFile=args[1]
const maps=['coast','canyon','fjord','city','caldera','pillars'],skills=['hunter','ace']
const jobs=items.flatMap(it=>skills.flatMap(s=>maps.map(mp=>[it,s,mp,24].join(','))))
const run=promisify(execFile),self=fileURLToPath(import.meta.url),res=[]
let next=0
await Promise.all(Array.from({length:Math.max(1,availableParallelism()-2)},async()=>{
  while(next<jobs.length){const j=jobs[next++]
    const cmdArgs=[self,repo,'--one='+j]
    if(byGun)cmdArgs.push('--guns')
    const {stdout}=await run(process.execPath,cmdArgs,{maxBuffer:1<<26,cwd:repo})
    for(const g of JSON.parse(stdout))res.push({job:j,...g})}
}))
res.sort((a,b)=>jobs.indexOf(a.job)-jobs.indexOf(b.job))
if(outFile)writeFileSync(outFile,JSON.stringify(res))
const by={}
for(const g of res){const k=g.job.split(',')[0];(by[k]??=[]).push(g)}
console.log((byGun?'机炮  ':'弹种  ')+'局数  击落结束  时间到  坠毁  平均时长s  每机打空率  打空时刻s  剩余弹  机炮命中率  机炮距占比  伤害来源 导弹/机炮/其他  每局总伤害  击落P10(s)  ≤15s局数')
for(const [k,gs] of Object.entries(by)){
  const n=gs.length,kill=gs.filter(g=>g.reason==='战机被击毁').length,time=gs.filter(g=>g.reason==='时间结束').length
  const durations=gs.filter(g=>g.reason==='战机被击毁').map(g=>g.seconds).sort((a,b)=>a-b)
  const crash=n-kill-time
  const emp=gs.flatMap(g=>g.empty),e=emp.filter(x=>x!==null)
  const d=gs.flatMap(g=>g.dmg),sum=f=>d.reduce((s,x)=>s+x[f],0),tot=sum('msl')+sum('gun')+sum('other')
  const gh=gs.flatMap(g=>g.gun),hits=gh.reduce((s,x)=>s+x[0],0),shots=gh.reduce((s,x)=>s+x[1],0)
  const gr=100*gs.reduce((s,g)=>s+(g.gunRangeRatio??0),0)/n
  console.log(k.padEnd(9),n,(100*kill/n).toFixed(0)+'%',(100*time/n).toFixed(0)+'%',(100*crash/n).toFixed(0)+'%',
    (gs.reduce((s,g)=>s+g.seconds,0)/n).toFixed(2),(100*e.length/emp.length).toFixed(0)+'%',
    e.length?(e.reduce((s,x)=>s+x,0)/e.length).toFixed(0):'-',(gs.flatMap(g=>g.left).reduce((s,x)=>s+x,0)/(2*n)).toFixed(1),
    (100*hits/shots).toFixed(1)+'%',gr.toFixed(1)+'%',[sum('msl'),sum('gun'),sum('other')].map(x=>(100*x/tot).toFixed(0)+'%').join('/'),(tot/n).toFixed(0),
    kill?durations[Math.ceil(kill*.1)-1].toFixed(2):'-',gs.filter(g=>g.seconds<=15).length)
}

// Lethality: how matches end and where damage comes from. Both seats carry the
// same missile (mirror), same jet, same pilot skill; 6 maps x hunter/ace x 24 games.
// Damage is attributed per frame to the missile or gun hit counter that rose.
// Usage (repo root): node tools/lethality.mjs . standard,swift,horizon [out.json]
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {availableParallelism} from 'node:os'
import {writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
const repo=process.argv[2]
const one=process.argv.find(a=>a.startsWith('--one='))?.slice(6)
if(one){
  const R=p=>pathToFileURL(repo+'/'+p).href
  const {bot,sense,step,create,BRAIN,HZ}=await import(R('src/core.ts'))
  const {fromLink,capacity}=await import(R('src/catalog.ts'))
  const [m,skill,map,games]=one.split(',')
  const setup=fromLink(new URLSearchParams({physics:'realistic',map,missile:m,red_missile:m}))
  const out=[]
  for(let j=0;j<+games;j++){
    const s=create(false,Math.floor(j/2),j%2?{...setup,blue:setup.red,red:setup.blue}:setup)
    const dmg=[{gun:0,msl:0,other:0},{gun:0,msl:0,other:0}],empty=[null,null]
    let actions
    while(s.winner===null){
      const life=s.p.map(p=>p.life),gh=s.p.map(p=>p.hits),mh=s.p.map(p=>p.rocketHits)
      if(s.tick%BRAIN===0)actions=[0,1].map(i=>bot(sense(s,i),skill))
      step(s,actions)
      for(const i of [0,1]){
        const lost=life[i]-s.p[i].life,att=1-i
        if(lost>0){const k=s.p[att].rocketHits>mh[att]?'msl':s.p[att].hits>gh[att]?'gun':'other';dmg[att][k]+=lost}
        if(empty[i]===null&&s.p[i].rockets===0&&!s.p[i].flight)empty[i]=s.tick/HZ
      }
    }
    out.push({reason:s.reason,seconds:s.tick/HZ,winner:s.winner,dmg,empty,
      left:s.p.map(p=>p.rockets),cap:capacity(s.p[0].gun),gun:s.p.map(p=>[p.hits,p.shots]),life:s.p.map(p=>p.life),crashed:s.p.map(p=>p.crashed)})
  }
  console.log(JSON.stringify(out));process.exit(0)
}
const ms=process.argv[3].split(','),maps=['coast','canyon','fjord','city','caldera','pillars'],skills=['hunter','ace']
const jobs=ms.flatMap(m=>skills.flatMap(s=>maps.map(mp=>[m,s,mp,24].join(','))))
const run=promisify(execFile),self=fileURLToPath(import.meta.url),res=[]
let next=0
await Promise.all(Array.from({length:Math.max(1,availableParallelism()-2)},async()=>{
  while(next<jobs.length){const j=jobs[next++]
    const {stdout}=await run(process.execPath,[self,repo,'--one='+j],{maxBuffer:1<<26,cwd:repo})
    for(const g of JSON.parse(stdout))res.push({job:j,...g})}
}))
if(process.argv[4])writeFileSync(process.argv[4],JSON.stringify(res))
const by={}
for(const g of res){const m=g.job.split(',')[0];(by[m]??=[]).push(g)}
console.log('弹种  局数  击落结束  时间到  坠毁  平均时长s  每机打空率  打空时刻s  剩余弹  机炮命中率  伤害来源 导弹/机炮/其他  每局总伤害')
for(const [m,gs] of Object.entries(by)){
  const n=gs.length,kill=gs.filter(g=>g.reason==='战机被击毁').length,time=gs.filter(g=>g.reason==='时间结束').length
  const crash=n-kill-time
  const emp=gs.flatMap(g=>g.empty),e=emp.filter(x=>x!==null)
  const d=gs.flatMap(g=>g.dmg),sum=k=>d.reduce((s,x)=>s+x[k],0),tot=sum('msl')+sum('gun')+sum('other')
  const gh=gs.flatMap(g=>g.gun),hits=gh.reduce((s,x)=>s+x[0],0),shots=gh.reduce((s,x)=>s+x[1],0)
  console.log(m.padEnd(9),n,(100*kill/n).toFixed(0)+'%',(100*time/n).toFixed(0)+'%',(100*crash/n).toFixed(0)+'%',
    (gs.reduce((s,g)=>s+g.seconds,0)/n).toFixed(0),(100*e.length/emp.length).toFixed(0)+'%',
    e.length?(e.reduce((s,x)=>s+x,0)/e.length).toFixed(0):'-',(gs.flatMap(g=>g.left).reduce((s,x)=>s+x,0)/(2*n)).toFixed(1),
    (100*hits/shots).toFixed(1)+'%',[sum('msl'),sum('gun'),sum('other')].map(x=>(100*x/tot).toFixed(0)+'%').join('/'),(tot/n).toFixed(0))
}

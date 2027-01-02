// Pair by opening seed, even when reports were written in another order.
// Restrict scores to identical physics, opposition and time limits.
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

function validate(r){
  if(r?.format!=='AA-R1-practice'||!r.engineSha256||!r.config?.team?.length||!Array.isArray(r.rows)||!r.rows.length)
    throw Error('需要逐局练习记录，请提供 --out 文件')
  const m=new Map()
  for(const row of r.rows){
    if(!Number.isSafeInteger(row.seed)||m.has(row.seed)||!['team','draw','boss'].includes(row.winner)||
       !Number.isFinite(row.seconds)||!Number.isInteger(row.alive)||row.planes?.length!==r.config.team.length+(r.config.rivals?.length??1))
      throw Error('开局重复或逐局记录不完整')
    m.set(row.seed,row)
  }
  return m
}

export function compare(a,b){
  const old=validate(a),now=validate(b)
  if(a.engineSha256!==b.engineSha256||(a.config.rules??'R1')!==(b.config.rules??'R1')||a.config.boss!==b.config.boss||a.config.team.length!==b.config.team.length||
     a.config.limit!==b.config.limit)throw Error('两组的引擎、对手、队伍规模和时限必须相同')
  if((a.config.map??'coast')!==(b.config.map??'coast'))throw Error('两组战区不同')
  const enemy=r=>r.config.rivals?JSON.stringify([r.config.rivals,r.config.redEntry??'cruise',(r.pilots??[])
    .filter(p=>p.id===0||p.id>r.config.team.length).map(p=>[p.id,p.sha256])]):''
  if(enemy(a)!==enemy(b))throw Error('两组红队配置或程序不同')
  if(old.size!==now.size||[...old.keys()].some(seed=>!now.has(seed)))
    throw Error('两组的开局编号不完全一致，请用相同 --seed 和 --games 重测')
  const gained=[],lost=[],both=[],neither=[]
  let survivors=0,seconds=0,friendly=0
  for(const [seed,r] of old){
    const s=now.get(seed)
    if(r.winner==='team'&&s.winner==='team'){
      both.push(seed)
      seconds+=s.seconds-r.seconds
      survivors+=s.alive-r.alive
    }else if(r.winner==='team')lost.push(seed)
    else if(s.winner==='team')gained.push(seed)
    else neither.push(seed)
    friendly+=s.planes.slice(1,1+a.config.team.length).reduce((v,p,i)=>v+p.friendly-r.planes[i+1].friendly,0)
  }
  const round=x=>+x.toFixed(3)
  return {games:old.size,winsBefore:both.length+lost.length,winsAfter:both.length+gained.length,
    gained,lost,both,neither,meanFriendlyDelta:round(friendly/old.size),
    meanSurvivorsDelta:both.length?round(survivors/both.length):null,
    meanDurationDelta:both.length?round(seconds/both.length):null}
}

async function main(files){
  if(files.length!==2)throw Error('用法 node tools/raid/train-compare.mjs 旧数据.json 新数据.json')
  const [a,b]=await Promise.all(files.map(async f=>JSON.parse(await readFile(f,'utf8'))))
  const c=compare(a,b)
  const show=seeds=>seeds.length?seeds.slice(0,10).join('、')+(seeds.length>10?' 等':''):'无'
  console.log('同开局 '+c.games+' 局，通关 '+c.winsBefore+' → '+c.winsAfter+' 局')
  console.log('新通过 '+c.gained.length+' 局，回放编号 '+show(c.gained))
  console.log('新丢失 '+c.lost.length+' 局，回放编号 '+show(c.lost))
  if(c.both.length)console.log('两次都通过 '+c.both.length+' 局，新版平均用时变化 '+c.meanDurationDelta+' 秒，平均生还变化 '+c.meanSurvivorsDelta+' 架')
  console.log('全组每局平均误伤变化 '+c.meanFriendlyDelta+' 点')
  if(JSON.stringify(a.config.team)!==JSON.stringify(b.config.team))console.log('注意，机体或配装有变化，不能把结果全部归因于驾驶程序。')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).catch(e=>{console.error('无法对照，'+e.message);process.exitCode=1})
}

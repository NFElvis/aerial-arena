// 单进程对照。格式和示例见 docs/raid/R14-WING.md。
// 程序只收到正式沙盒发给每一席的公开观察，赛后统计不回传驾驶程序。
import {readFile} from 'node:fs/promises'
import {buildEngine,loadEngine,settings} from './train.mjs'
import {openPilot} from './pilot.mjs'
import {BRAIN,HZ} from '../../src/contestRules.ts'

const [rules='R14',first='51401',count='6',candidate='wing14',opponent='auto',format='22',kit='falcon:classic:MMMMSSLB',seconds='120',zone='all']=process.argv.slice(2)
const maps=['coast','canyon','fjord','city','caldera','pillars']
const sources=await Promise.all([candidate,opponent].map(async name=>name==='auto'?null:
  readFile(name.endsWith('.js')?name:'examples/raid/'+name+'.js','utf8')))
const e=await loadEngine(await buildEngine())
const totals={wins:0,losses:0,draws:0,timeout:0,shots:0,hits:0,launch:0,damage:0,friendly:0,firstLoss:0,recovery:0,crash:0,command:0,help:0,focus:0,cover:0,bait:0,peak:0}
const round=n=>+n.toFixed(2),sum=a=>a.reduce((n,x)=>n+x,0)

async function run(k){
  const seed=+first+k,boss=format.endsWith('b'),home=+format[0],away=+format[1]
  for(const reverse of boss?[false]:[false,true]){
    const team=reverse?away:home,red=reverse?home:away,map=zone==='all'?maps[k%maps.length]:zone
    const args=['--rules',rules,'--team',String(team),'--seed',String(seed),'--seconds',seconds]
    if(!boss)args.push('--red',String(red),'--map',map)
    else args.push('--boss','elite')
    if(kit!=='mixed'){
      for(let i=1;i<=team;i++)args.push('--kit'+i,kit)
      if(!boss)for(let i=1;i<=red;i++)args.push('--redKit'+i,kit)
    }
    const {config}=await settings(args)
    const s=e.createRaid(config),seats=[],commands=[]
    const homeSeat=i=>(i>0&&i<=team)!==reverse
    const ours=s.p.map((_,i)=>i).filter(homeSeat)
    let firstKill,crash=0,launch=0
    const events={command:0,help:0,focus:0,cover:0,bait:0}
    try{
      for(let i=0;i<s.p.length;i++){
        if(boss&&!i)continue
        const code=sources[homeSeat(i)?0:1]
        if(code)seats.push([i,await openPilot(code,seed,i,rules)])
      }
      while(!s.winner){
        if(s.tick%BRAIN===0)for(const [i,vm] of seats)
          commands[i]=s.p[i].life?vm.tick(e.senseRaid(s,i)):undefined
        e.stepRaid(s,commands)
        for(const event of s.events){
          if(!homeSeat(event.actor))continue
          if(event.type==='launch')launch++
          if(event.type==='crash')crash++
          if(event.type==='command')events.command++
          if(event.type==='request'&&['help','focus'].includes(event.detail))events[event.detail]++
          if(event.type==='radio'&&['cover','bait'].includes(event.weapon))events[event.weapon]++
        }
        if(firstKill===undefined&&s.p.some(p=>!p.life)){
          const dead=s.p.flatMap((p,i)=>p.life?[]:[homeSeat(i)])
          firstKill=dead.every(Boolean)?-1:dead.every(x=>!x)?1:0
        }
      }
      const verdict=s.winner==='draw'?'draws':(s.winner==='team')!==reverse?'wins':'losses'
      totals[verdict]++
      const row={timeout:+(s.tick===config.limit),shots:sum(ours.map(i=>s.p[i].shots)),hits:sum(ours.map(i=>s.p[i].hits)),launch,
        damage:sum(ours.map(i=>s.damage[i])),friendly:sum(ours.map(i=>s.friendly[i])),
        firstLoss:+(firstKill===-1),recovery:+(firstKill===-1&&verdict==='wins'),crash,...events}
      for(const [key,value] of Object.entries(row))totals[key]+=value
      totals.peak=Math.max(totals.peak,...seats.map(([,vm])=>vm.usage.peak))
      console.log(JSON.stringify({seed,map:boss?'ember':map,side:reverse?'red':'blue',verdict,seconds:round(s.tick/HZ),
        life:s.p.map(p=>round(p.life)),...row}))
    }finally{for(const [,vm] of seats)vm.dispose()}
  }
}
if(!/^[1-3][1-3b]$/.test(format)||!Number.isInteger(+count)||+count<1)throw Error('人数示例 23、2b，组数为正整数')
for(let k=0;k<+count;k++)await run(k)
console.log(JSON.stringify({candidate,opponent,first,count,rules,format,kit,seconds,zone,...totals}))

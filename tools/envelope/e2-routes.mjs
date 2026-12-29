// Fixed-input stress tests, never scored. No obstacle-avoidance code in
// the pilot. The parent version of the game and its judge are not changed.
import {arenaIds,matchSetup} from '../../src/catalog.ts'
import {HZ} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {defaultPack} from '../../src/payload.ts'
import {ground} from '../../src/terrain.ts'
import {practiceStep,entryStep,e4Step,e5Step} from './physical.mjs'

export function route({map='coast',jet='falcon',kmh=1050,pack=defaultPack,
  yaw=0,mode='half',seconds=24,lowAssist=true,manual=false}={},fly=practiceStep){
  const setup=matchSetup(new URLSearchParams({map,jet,pack}))
  const s=fly.create(true,92,setup),a=s.p[0]
  if(a.pack!==pack||a.map!==map||a.jet!==jet)throw Error('试飞配置不符')
  Object.assign(a,{yaw,y:ground(a.x,a.z,map)+500,speed:kmh/3.6,throttle:1,lever:1})
  fly.trim(a)
  let assist=0,crash=0,first=0,peak=0,minimum=Infinity
  for(let tick=0;tick<seconds*HZ;tick++){
    const right=mode==='full'?1:mode==='half'?.5:Math.floor(tick/(3*HZ))%2?-1:1
    fly(s,[{right,lever:1,lowAssist,manual},{}])
    if(!Number.isFinite(a.speed+a.normalG+a.x+a.y+a.z)||a.returnTurn||a.returnDive)
      throw Error('试飞越界或读数错误 '+jet+' '+map)
    if(a.respawned||a.crashed){crash=s.tick;break}
    if(a.lowAssist){first||=s.tick;assist++}
    peak=Math.max(peak,Math.abs(a.normalG))
    minimum=Math.min(minimum,a.y-ground(a.x,a.z,map))
  }
  return {map,jet,kmh,pack,yaw,mode,assist,first,crash,peak,minimum}
}
function summary(name,rows){
  return {name,cases:rows.length,assisted:rows.filter(r=>r.assist>0).length,
    crashed:rows.filter(r=>r.crash>0).length,
    meanAssistSec:+(rows.reduce((n,r)=>n+r.assist,0)/(rows.length*HZ)).toFixed(3)}
}
if(import.meta.main){
  const simulate=process.argv.includes('--e5')?e5Step:process.argv.includes('--e4')?e4Step:process.argv.includes('--e3')?entryStep:practiceStep
  const modes=['full','half','reverse']
  const coast=[]
  for(const jet of jetIds)for(const kmh of [350,450,550,666,800,916,1050,1250])
    for(const pack of [defaultPack,'PPMMSSSS','--------','RRMSLLNB'])for(const mode of modes)
      coast.push(route({jet,kmh,pack,mode},simulate))
  const results=[summary('coast-24s',coast)]
  for(const lowAssist of [false,true]){
    const all=[]
    for(const map of arenaIds)for(const jet of jetIds)for(const kmh of [710,1120])
      for(const yaw of [-.61,.94])for(const mode of modes)
        all.push(route({map,jet,kmh,yaw,mode,lowAssist,seconds:22},simulate))
    const label=lowAssist?'on':'off'
    for(const map of arenaIds)results.push(summary(map+' '+label,all.filter(r=>r.map===map)))
    results.push(summary('all-22s '+label,all))
  }
  if(process.argv.includes('--extra')){
    // Out-of-sample headings, speeds and a shorter observation window.
    const more=[]
    for(const map of arenaIds)for(const jet of ['falcon','volt'])for(const kmh of [855,1000,1220])
      for(const yaw of [-.25,.28,.67,1.14])for(const mode of modes)
        more.push(route({map,jet,kmh,yaw,mode,lowAssist:true,seconds:14},simulate))
    results.push(summary('two-jets-14s',more))
  }
  console.table(results)
}

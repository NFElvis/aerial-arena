// Combat-style fingerprint of each jet against an unchanged control.
// Subject jet vs 隼影 (identical in every fleet set), both flown by the same
// built-in pilot. Only the subject's airframe changes between fleet sets, so a
// shift in how it fights comes from the airframe, not from the pilot.
// Usage: node tools/envelope/style.mjs [--fleets=original,B] [--seeds=12] [--skill=hunter] [--out=.cache/fleet]
// Child mode: node tools/envelope/style.mjs --one=fleet,jet,map,seeds,skill
import {execFile} from 'node:child_process'
import {promisify,parseArgs} from 'node:util'
import {availableParallelism} from 'node:os'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {bot,sense,step,create,ahead,BRAIN,HZ} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {installTrial,trialSets} from '../../src/fleetTrial.ts'
import {arenaIds,fromLink} from '../../src/catalog.ts'

const {values:opt}=parseArgs({options:{
  one:{type:'string'},fleets:{type:'string',default:'original,B'},seeds:{type:'string',default:'12'},
  skill:{type:'string',default:'hunter'},out:{type:'string',default:'.cache/fleet'}
}})

// One game, sampled every frame for the subject seat.
function game(setup,seed,swap,skill){
  const config=swap?{...setup,blue:setup.red,red:setup.blue}:setup
  const me=swap?1:0
  const s=create(false,seed,config)
  const t={n:0,speed:0,speed2:0,alt:0,g:0,highG:0,turnRate:0,roll:0,reversals:0,offense:0,defense:0,range:0,lowSpeed:0}
  let lastSide=0,lastYaw=s.p[me].yaw,actions
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=[0,1].map(i=>bot(sense(s,i),skill))
    step(s,actions)
    const a=s.p[me],b=s.p[1-me]
    const v=a.speed*3.6
    t.n++;t.speed+=v;t.speed2+=v*v;t.alt+=a.y
    const g=a.normalG??1
    t.g+=g;if(g>=5)t.highG++
    if(v<450)t.lowSpeed++
    let dy=a.yaw-lastYaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));lastYaw=a.yaw
    t.turnRate+=Math.abs(dy)*HZ*180/Math.PI
    t.roll+=Math.abs(a.rollVelocity??0)*180/Math.PI
    // Bank reversal: bank passes from one side beyond 45° to the other beyond 45°.
    const bank=a.bank+a.spin,side=Math.sin(bank)>Math.SQRT1_2?1:Math.sin(bank)<-Math.SQRT1_2?-1:0
    if(side&&lastSide&&side!==lastSide)t.reversals++
    if(side)lastSide=side
    // Geometry: nose-on-target within 30° and target nose pointing away (behind it) = offense.
    const dx=b.x-a.x,dyy=b.y-a.y,dz=b.z-a.z,r=Math.hypot(dx,dyy,dz)||1
    const fa=ahead(a),fb=ahead(b)
    const myAim=(fa.x*dx+fa.y*dyy+fa.z*dz)/r, theirAim=-(fb.x*dx+fb.y*dyy+fb.z*dz)/r
    if(myAim>Math.cos(Math.PI/6)&&theirAim<0)t.offense++
    if(theirAim>Math.cos(Math.PI/6)&&myAim<0)t.defense++
    t.range+=r
  }
  const won=s.winner===me?1:s.winner===2?0.5:0
  const a=s.p[me],b=s.p[1-me]
  return {n:t.n,seconds:t.n/HZ,won,reason:s.reason,
    speed:t.speed/t.n,speedSd:Math.sqrt(Math.max(0,t.speed2/t.n-(t.speed/t.n)**2)),alt:t.alt/t.n,
    g:t.g/t.n,highG:t.highG/t.n,lowSpeed:t.lowSpeed/t.n,turnRate:t.turnRate/t.n,roll:t.roll/t.n,
    reversalsPerMin:t.reversals/(t.n/HZ/60),offense:t.offense/t.n,defense:t.defense/t.n,range:t.range/t.n,
    hitsDealt:a.hits,hitsTaken:b.hits,crashed:a.crashed?1:0}
}

if(opt.one){
  const [fleet,jet,map,seeds,skill]=opt.one.split(',')
  installTrial(fleet)
  const q=new URLSearchParams({physics:'realistic',map,jet,red_jet:'falcon'})
  const setup=fromLink(q)
  const games=[]
  for(let j=0;j<2*+seeds;j++)games.push(game(setup,Math.floor(j/2),j%2===1,skill))
  console.log(JSON.stringify(games))
  process.exit(0)
}

const fleets=opt.fleets.split(',')
for(const f of fleets)if(!trialSets.includes(f))throw Error('Unknown fleet '+f)
const subjects=jetIds.filter(j=>j!=='falcon')
const jobs=fleets.flatMap(fleet=>subjects.flatMap(jet=>arenaIds.map(map=>({fleet,jet,map}))))
const self=fileURLToPath(import.meta.url),run=promisify(execFile)
const results={}
let next=0
await Promise.all(Array.from({length:Math.min(jobs.length,Math.max(1,availableParallelism()-2))},async()=>{
  while(next<jobs.length){
    const job=jobs[next++]
    const {stdout}=await run(process.execPath,[self,'--one='+[job.fleet,job.jet,job.map,opt.seeds,opt.skill].join(',')],{maxBuffer:1<<26})
    const games=JSON.parse(stdout).map(g=>({...g,map:job.map}))
    ;((results[job.fleet]??={})[job.jet]??=[]).push(...games)
  }
}))
await mkdir(opt.out,{recursive:true})
const file=join(opt.out,'style.json')
await writeFile(file,JSON.stringify({opponent:'falcon',skill:opt.skill,seeds:+opt.seeds,maps:arenaIds,results},null,1)+'\n')
const keys=['speed','alt','g','highG','lowSpeed','turnRate','roll','reversalsPerMin','offense','defense','range','seconds','won','crashed']
for(const f of fleets)for(const j of subjects){
  const gs=results[f][j],m=k=>gs.reduce((s,g)=>s+g[k],0)/gs.length
  console.log(f.padEnd(9),j.padEnd(7),gs.length,keys.map(k=>k+'='+m(k).toFixed(k==='speed'||k==='alt'||k==='range'?0:3)).join(' '))
}
console.log('wrote',file)

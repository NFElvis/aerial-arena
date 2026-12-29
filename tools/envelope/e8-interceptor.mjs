import {writeFile} from 'node:fs/promises'
// Compare the Volt pilot on an identical E7 airframe, controller and
// weapon engine. No change to the other pilot. Same decisions at 10 Hz.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {isMainThread,Worker,parentPort} from 'node:worker_threads'
import {parseArgs} from 'node:util'
import {BRAIN,HZ,LIMIT} from '../../src/core.ts'
import {arenaIds} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {sense} from '../../src/e6/observe.ts'
import {intercept} from '../../src/e8/interceptor.ts'

const kits={
  balanced:{pack:'MMMMSSLB',gun:'classic',missile:'standard'},
  gun:{pack:'PPFF----',gun:'stream',missile:'standard'}
}
const {values:{edition,workers,kit,repeat,seed,quick,detail,write}}=parseArgs({options:{
  write:{type:'boolean'},edition:{type:'string',default:'both'},workers:{type:'string',default:'3'},
  kit:{type:'string',default:'both'},repeat:{type:'string',default:'1'},
  seed:{type:'string',default:'18245'},quick:{type:'boolean'},detail:{type:'boolean'}
}})

function duel(fly,{kit,map,opponent,seed,skill,seat,policy}){
  const config=jet=>({...kits[kit],jet})
  const s=fly.create(false,seed,{physics:'realistic',map,
    blue:config(seat?opponent:'volt'),red:config(seat?'volt':opponent)})
  const a=s.p[seat],b=s.p[1-seat]
  assert.ok(a.flightModel==='E7'&&a.jet==='volt'&&a.pack===b.pack&&a.gun===b.gun)
  let actions,steps=0,speed=0,slow=0,fast=0,sprint=0,attack=0,close=0,damage=0,received=0,collision=false
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      actions=[0,1].map(i=>{
        const o=sense(s,i),action=fly.bot(o,skill)
        if(i!==seat||!o.visible)return action
        const c=policy==='old'?action:intercept(o,skill,action,policy==='trial')
        for(const k of ['fire','missile','reload','flare','select','pod'])assert.equal(action[k],c[k],k)
        steps++
        speed+=a.speed
        if(a.speed<600/3.6)slow++
        if(a.speed>=800/3.6)fast++
        if(c.boost)sprint++
        if(o.target.range<=1200)close++
        if(c.fire)attack++
        return c
      })
    }
    fly(s,actions)
    assert.ok(s.tick<=LIMIT)
    if(s.collision)collision=true
    const hit=s.strikes?.[seat],loss=s.strikes?.[1-seat]
    if(hit?.tick===s.tick)damage+=hit.loss
    if(loss?.tick===s.tick)received+=loss.loss
  }
  assert.ok(Number.isFinite(a.speed+b.speed+a.life+b.life))
  return {win:+(s.winner===seat),draw:+(s.winner===2),timeout:+(s.tick>=LIMIT),collision:+collision,
    crash:+a.crashed,empty:+(!damage&&!received),time:s.tick/HZ,damage,received,steps,speed,slow,fast,sprint,close,attack}
}
function summary(games){
  const sum=k=>games.reduce((n,g)=>n+g[k],0),round=x=>+x.toFixed(2)
  const pct=k=>round(100*sum(k)/sum('steps')),n=games.length
  return {n,wins:sum('win'),draws:sum('draw'),timeout:sum('timeout'),collision:sum('collision'),
    crash:sum('crash'),empty:sum('empty'),time:round(sum('time')/n),damage:round(sum('damage')/n),
    received:round(sum('received')/n),kmh:round(3.6*sum('speed')/sum('steps')),
    under600:pct('slow'),over800:pct('fast'),boost:pct('sprint'),near:pct('close'),firing:pct('attack')}
}
if(!isMainThread){
  const {e7Step}=await import('./physical.mjs')
  parentPort.on('message',job=>job?parentPort.postMessage({...job,...duel(e7Step,job)}):parentPort.close())
}else{
  assert.ok(+workers>=1&&+workers<=3&&Number.isInteger(+workers))
  assert.ok(+repeat>0&&+repeat<=10&&Number.isInteger(+repeat)&&Number.isSafeInteger(+seed))
  assert.ok(['old','new','both','trial','study'].includes(edition)&&['gun','balanced','both'].includes(kit))
  const jobs=[],games=[]
  for(let i=0;i<+repeat;i++)for(const [j,map] of arenaIds.entries())for(const [k,opponent] of jetIds.filter(x=>x!=='volt').entries())
    for(const [t,skill] of ['ace','hunter'].entries())for(const variant of kit==='both'?Object.keys(kits):[kit])
      for(const seat of [0,1])for(const policy of edition==='study'?['old','trial','new']:edition==='both'?['old','new']:[edition]){
        if(quick&&(j+k+t)%2)continue
        jobs.push({map,opponent,seed:+seed+j+i*arenaIds.length,skill,seat,kit:variant,policy})
      }
  let next=0
  await Promise.all(Array.from({length:+workers},async()=>{
    const w=new Worker(new URL(import.meta.url))
    const send=()=>w.postMessage(jobs[next++]??null)
    w.on('message',r=>{games.push(r);send()})
    send()
    const [code]=await once(w,'exit')
    assert.equal(code,0)
  }))
  assert.equal(games.length,jobs.length)
  const report={seed:+seed,repeat:+repeat,kits}
  for(const policy of ['old','trial','new']){
    const subset=games.filter(g=>g.policy===policy)
    if(!subset.length)continue
    const group=k=>Object.fromEntries(Object.entries(Object.groupBy(subset,g=>g[k])).map(([v,rows])=>[v,summary(rows)]))
    report[policy]={all:summary(subset),kits:group('kit'),skill:group('skill'),opponent:group('opponent')}
    console.log('E7 / '+policy)
    console.table({all:summary(subset),...group('kit'),...group('skill'),...detail?{...group('opponent'),...group('map')}:{}})
  }
  if(write){
    assert.ok(!quick&&edition==='study'&&kit==='both')
    await writeFile('docs/reports/volt-e8.json',JSON.stringify(report,null,2)+'\n')
  }
}

// Controlled film and flight comparisons. One incoming batch, same two
// Falcons, no post-match assumptions or further shots from the attacker.
import {comparison,examples,maneuvers} from './decoy-fixture.ts'
import {runs} from '../src/inbound.ts'
import {BRAIN,create,sense,step,HZ} from '../src/core.ts'
import {missiles,matchSetup} from '../src/catalog.ts'
import {trimStart} from '../src/aero.ts'
import {specials,singlePack} from '../src/payload.ts'
import {recordSight} from '../src/sight.ts'

function test(card,range,speed,mode){
  const s=create(false,0,matchSetup(new URLSearchParams({map:'coast',jet:'falcon',red_jet:'falcon',
    red_missile:card,red_pack:singlePack(card),physics:'realistic'})))
  const [defender,attacker]=s.p
  for(const p of s.p){
    Object.assign(p,{x:0,z:p===attacker?0:-range,y:1600,speed,yaw:0})
    trimStart(p)
  }
  s.sight=null
  recordSight(s)
  attacker.warming=0
  attacker.lock=missiles[card].lock
  let input={},pull=false,firstHit
  do{
    if(s.tick%BRAIN===0){
      const v=sense(s,0),eta=v.incomingTime??Infinity
      if((mode==='pull'||mode==='both'||mode==='late')&&eta<=1.15)pull=true
      const open=mode==='timed'||mode==='both'
      const flare=mode==='fixed'?v.incoming&&v.incomingRange<570:
        mode==='late'?eta<=.10:open&&eta<=.6
      input={up:pull?1:0,bodyAxes:pull,flare}
    }
    step(s,[input,{missile:s.tick===0}])
    if(s.tick===1&&s.projectiles[0]?.card!==card)throw Error('未发射 '+card)
    if(defender.life<100)firstHit??=s.tick
  }while(s.winner===null&&(attacker.flight||attacker.salvo))
  return {loss:100-defender.life,spent:defender.flares<2,firstHit}
}
const rows=[]
for(const id of specials){
  const cases=[]
  for(const speed of [155,185,278])for(const range of id==='horizon'?[1750,2100,3400]:[1050,1350,1800]){
    const out={}
    for(const mode of ['straight','fixed','timed','pull','both','late'])out[mode]=test(id,range,speed,mode)
    cases.push({speed,range,out})
  }
  const films=['head','tail','cross'].map(direction=>{
    const clip=comparison(id,direction)
    return {direction,turn:clip.turnAt,release:clip.flareAt,firstContact:clip.turn.find(s=>s.contacts.some(c=>c.part))?.tick,
      health:Object.fromEntries(examples.map(k=>[maneuvers[k],clip[k].at(-1).p[0].life]))}
  })
  const summary={name:missiles[id].name,pace:runs[id].pace*HZ,wind:(5+runs[id].wind)/HZ,n:cases.length}
  for(const key of Object.keys(cases[0].out))summary[key]=cases.filter(r=>r.out[key].loss>0).length
  rows.push({id,summary,cases,films})
}
if(process.argv.includes('--json'))console.log(JSON.stringify(rows))
else{
  console.log('同向追击 · 每种 9 个开局 · 计目标机实际受损的批次')
  console.table(rows.map(({summary:r})=>({弹种:r.name,'巡航 米/秒':r.pace,直飞:r.straight,
    直飞固定距离:r.fixed,直飞按接近时间:r.timed,只拉起:r.pull,配合诱饵:r.both,配合但晚放:r.late})))
  console.log('添加 --json 可看逐项结果与三种来向的网页试飞数据。')
}

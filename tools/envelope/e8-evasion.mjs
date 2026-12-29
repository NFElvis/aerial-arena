// Deterministic single-shot E8 practice trials. The initial conditions are
// set once. Lock, launch, warning, flight, decoy and contact all run live.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {e8Step as fly} from './physical.mjs'
import {warning,warningBand} from '../../src/warning.ts'
import {HZ} from '../../src/core.ts'
import {capturePose,sweepHull} from '../../src/projectiles.ts'
import {Vector3} from 'three'
import {missiles,runs} from '../../src/e8/weapons.ts'

const {values:{name,quick,near}}=parseArgs({options:{
  name:{type:'string',default:'e8-evade'},quick:{type:'boolean'},near:{type:'boolean'}
}})
assert.match(name,/^[a-zA-Z0-9_-]+$/)
const round=x=>+x.toFixed(3)
const configurations=near?{horizon:[350,500,650,800,950,1100]}:{standard:[800,1600,2700],horizon:[1200,2400,4100]}
const plans=[
  ['straight'],['roll','launch'],['rudder','launch'],['turn','launch'],['pull','launch'],
  ['cue','turn'],['late','break'],['flare',null,'break'],['turn+early','launch','launch'],
  ['turn+flare','launch','break'],['cue+flare','turn','break'],['late+flare','break','break']
]
const selected=near?plans.filter(([plan])=>['straight','turn','flare','cue+flare','late+flare'].includes(plan)):plans
const deg=180/Math.PI
function trial(card,range,head,side,[plan,steer,drop]){
  const kit={jet:'falcon',pack:'MMMMSSLB',gun:'classic',missile:card}
  const s=fly.create(false,18245,{physics:'realistic',map:'coast',blue:kit,red:{...kit,missile:'standard'}})
  const [a,b]=s.p
  const speed=200
  // At lock completion the closing pair has covered about 240 m.
  for(const p of s.p){
    Object.assign(p,{x:0,y:1900,z:2400,yaw:0,speed,lever:.26,throttle:.26})
    if(p===b){p.z-=range+(head?2*speed*missiles[card].lock/HZ:0);p.yaw=head?Math.PI:0}
    fly.trim(p)
  }
  assert.equal(a.flightModel,'E8')
  const at={}
  const initialFlares=b.flares
  let firstETA,launchDistance,contact,lured=false,bank=0,yaw=0,path=0,offset=0,peakG=0,closest=Infinity
  let miss=false,centerline=false
  const elapsed=()=>s.tick-at.launch
  while(s.tick<500){
    const w=warning(s,1)
    if(w.stage==='building')at.building??=s.tick
    if(w.threat){
      assert.equal(w.threat.piece.card,card)
      at.launch??=s.tick
      firstETA??=round(w.threat.time)
      launchDistance??=Math.round(w.threat.range)
      const level=warningBand(w.threat.time,card,b,s.tick-w.threat.piece.born)
      if(level!=='far')at.turn??=s.tick
      if(level==='break'||level==='close')at.break??=s.tick
      if(level==='close')at.close??=s.tick
    }
    const active=steer&&at[steer]!==undefined
    const flare=!!drop&&at[drop]===s.tick
    if(flare)at.flare=s.tick
    const command={thrust:.26,flare}
    if(active){
      at.move??=s.tick
      if(plan==='roll')command.bankKey=side
      else if(plan==='rudder')command.rudder=side
      else if(plan==='pull')command.up=1
      else command.right=side
    }
    const live=s.projectiles[0],before=live&&capturePose(b),from=live&&new Vector3().copy(live)
    fly(s,[{thrust:.26,missile:at.launch===undefined},command])
    assert.ok(!s.collision&&!s.winner,'invalid trial geometry')
    const p=s.projectiles[0]
    contact=s.contacts[0]
    if(at.launch===undefined){
      assert.ok(s.tick<=missiles[card].lock+5,'no lock '+card+' '+range)
      continue
    }
    bank=Math.max(bank,Math.abs(b.bank)*deg)
    yaw=Math.max(yaw,Math.acos(Math.min(1,Math.max(-1,Math.cos(b.yaw)*(head?-1:1))))*deg)
    path=Math.max(path,Math.atan2(Math.hypot(b.vx,b.vy),b.vz*(head?1:-1))*deg)
    offset=Math.max(offset,Math.hypot(b.x,b.y-1900))
    peakG=Math.max(peakG,b.normalG)
    // A contact consumes the round before storing the final position.
    // Its direction and speed still specify the full swept segment.
    const to=from.clone().addScaledVector(new Vector3(live.dx,live.dy,live.dz),live.pace)
    const start=from.clone().sub(before),span=to.clone().sub(b).sub(start)
    const fraction=Math.max(0,Math.min(1,-start.dot(span)/Math.max(1e-9,span.lengthSq())))
    closest=Math.min(closest,start.addScaledVector(span,fraction).length())
    if(contact?.part){
      const after=capturePose(b)
      const touch=sweepHull(from,to,before,after,b.jet,.33)
      assert.equal(touch.hit,contact.surface,'unexpected damage outside swept hull')
      assert.ok(from.clone().lerp(to,touch.time).distanceTo(contact)<1e-5)
      centerline=!!sweepHull(from,to,before,after,b.jet,0).hit
    }
    if(live.lured){at.lure??=s.tick;lured=true}
    if(p?.passed||!p){
      miss=!contact?.part
      break
    }
  }
  assert.ok(s.tick<500&&at.launch!==undefined&&Number.isFinite(closest))
  assert.equal(a.rocketHits,Number(!miss))
  assert.equal(b.life<100,!miss)
  assert.ok(!contact?.splash)
  if(at.flare!==undefined)assert.equal(b.flares,initialFlares-1)
  const time=round(elapsed()/HZ)
  const window=Object.fromEntries(Object.entries(at).map(([k,t])=>[k,round((s.tick-t)/HZ)]))
  return {card,range,centerline,aspect:head?'head':'tail',side,plan,hit:!miss,loss:100-b.life,part:contact?.part,
    launchDistance,firstETA,time,window,lured,bank:round(bank),yaw:round(yaw),path:round(path),
    offset:round(offset),peakG:round(peakG),closest:round(closest)}
}
const rows=[]
for(const [card,ranges] of Object.entries(configurations))for(const range of quick?[ranges[1]]:ranges)
  for(const head of [true,false])for(const side of [1,-1])for(const plan of selected)
    rows.push(trial(card,range,head,side,plan))
const summary={}
for(const [key,all] of Object.entries(Object.groupBy(rows,r=>r.card+'-'+r.aspect))){
  summary[key]={}
  for(const [plan,g] of Object.entries(Object.groupBy(all,r=>r.plan))){
    const avg=k=>round(g.reduce((s,r)=>s+r[k],0)/g.length)
    summary[key][plan]={n:g.length,hits:g.filter(r=>r.hit).length,lured:g.filter(r=>r.lured).length,
      degrees:avg('path'),offset:avg('offset'),bank:avg('bank'),yaw:avg('yaw'),seconds:avg('time')}
  }
  console.log(key,Object.entries(summary[key]).map(([k,v])=>k+' '+v.hits+'/'+v.n).join(', '))
}
mkdirSync('.cache',{recursive:true})
const file='.cache/'+name+(near?'-near':'')+(quick?'-quick':'')+'.json'
writeFileSync(file,JSON.stringify({baseline:{speed:200,jet:'falcon',height:1900,hz:HZ,runs},summary,rows},null,2))
console.log(file,rows.length)

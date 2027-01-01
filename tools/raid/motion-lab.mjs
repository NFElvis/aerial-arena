// Reproduce the R13 hand-flying oscillation without ever reading a live
// pointer or editing a recording. Only Projection validates and reads the
// optional AA-R12 input. Other slots continue along their recorded paths.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {angle,ahead,position} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {previewFrame} from '../../src/lead.ts'
import {SkyPilot} from '../../src/skyPilot.ts'
import {skyFrom} from '../../src/skyDirection.ts'
import {buildEngine,loadEngine} from './train.mjs'
import {engine,scene,deg,round,quantile} from './sky-lab.mjs'

function meter(){
  let count=0,bankStart,bank,travel=0,maxRate=-Infinity,minRate=Infinity
  let lastRoll=0,reversals=0,saturated=0,stalled=0,error=0,targets=0
  return {
    add(a,cmd,target){
      const roll=a.rollVelocity*deg
      if(count===0)bankStart=a.bank
      else travel+=Math.abs(angle(a.bank-bank))*deg
      count++
      bank=a.bank
      minRate=Math.min(minRate,roll)
      maxRate=Math.max(maxRate,roll)
      // Require a substantial rate in both directions. Zero crossings due to
      // roundoff, or a benign single roll-in and recovery, are not shaking.
      const sign=Math.abs(roll)>30?Math.sign(roll):0
      if(sign&&lastRoll&&lastRoll!==sign)reversals++
      if(sign)lastRoll=sign
      if(Math.abs(cmd.bankKey)>.99)saturated++
      if(a.stalled)stalled++
      if(target){error+=target.angleTo(ahead(a))*deg;targets++}
    },
    finish(){
      assert.ok(count>1)
      const net=Math.abs(angle(bank-bankStart))*deg
      return {count,travel:round(travel),net:round(net),extra:round(Math.max(0,travel-net)),
        minRate:round(minRate),maxRate:round(maxRate),reversals,saturated,stalled,
        ...(targets?{meanError:round(error/targets)}:{})}
    }
  }
}

// The standard synthetic exercise is independent of player recordings.
// Integrate the production airframe for 3.5 seconds. Evaluate the last two.
export function trackPass({jet,v,pitch=0,bank=0,h,w,cadence=1,side=1,pack='MMMMSSLB'},pathAware){
  const {a}=scene({jet,v,pitch,throttle:1,y:1800,bank:-bank*side,pack})
  const controller=new SkyPilot(pathAware),initial=a.pitch,m=meter()
  for(let i=0;i<210;i++){
    const t=(Math.floor(i/cadence)+1)*cadence/60
    const target=skyFrom(side*h*t/deg,initial+w*t/deg)
    const action=controller.command(a,target,false)
    engine.fly(a,{...action,lever:1,lowAssist:false,boost:false},false)
    assert.ok(a.life&&!a.returnDive&&!a.returnTurn,'exercise interrupted')
    if(i>=90)m.add(a,action,target)
  }
  return m.finish()
}

// The recorded commands contain no original white-ring positions. Make
// counterfactual passes with an explicit target shared by both controllers.
export async function measureTape(file){
  const data=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  const core=await loadEngine(await buildEngine())
  const film=new core.Projection(data)
  assert.ok(film.index()&&data.format==='AA-R12'&&data.ticks>=2520)
  const start=2360,first=2400,end=2520
  const initial=film.seek(start),targetId=initial.target[1]
  const original=meter()
  const trials=['smooth','mark','track'].flatMap(type=>[false,true].map(current=>({
    type,current,jet:structuredClone(initial.p[1]),driver:new SkyPilot(current),metrics:meter()
  })))
  const initYaw=initial.p[1].yaw,initPitch=initial.p[1].pitch
  const lead=(a,b)=>{
    const point=previewFrame(a,b)
    assert.ok(point,'exercise requires a continuously visible lead cue')
    return point.sub(position(a)).normalize()
  }
  for(let tick=start;tick<end;tick++){
    const leadJet=film.state.p[1],other=film.state.p[targetId]
    const dt=(tick-start)/60
    const smooth=skyFrom(initYaw+25*dt/deg,initPitch-9*dt/deg)
    const mark=lead(leadJet,other)
    for(const trial of trials){
      trial.target=trial.type==='smooth'?smooth:trial.type==='mark'?mark:lead(trial.jet,other)
    }
    assert.ok(film.next())
    const recorded=film.state.actions[1]
    assert.ok(recorded.bodyAxes&&!recorded.manual&&!recorded.lowAssist)
    if(film.state.tick>=first)original.add(film.state.p[1],recorded)
    for(const {jet,driver,metrics,target} of trials){
      // Retain throttle, flaps, zoom and payload. Replace the three axes
      // of the lead jet in a separate local aircraft, never the film state.
      const command=driver.command(jet,target,false)
      engine.fly(jet,{...recorded,...command},false)
      if(film.state.tick>=first)metrics.add(jet,command,target)
    }
  }
  const result={format:data.format,signature:data.signature,ticks:data.ticks,original:original.finish()}
  for(const t of trials)result[t.type+(t.current?'New':'Old')]=t.metrics.finish()
  return result
}

const combos=spec=>Object.entries(spec).reduce((rows,[name,values])=>
  rows.flatMap(x=>values.map(v=>({...x,[name]:v}))),[{}])
export function cases(){
  return {
    level:combos({jet:jetIds,v:[135,192,278],h:[3,6,11,15],w:[0],cadence:[1,4]}),
    climb:combos({jet:jetIds,v:[127,158],h:[17,23,29],w:[-12,-6,0],pitch:[34,57],bank:[72]}),
    slash:combos({jet:jetIds,v:[150,213,277],h:[6,13,19],w:[-7,4],pitch:[-12,13],cadence:[2]}),
    reserve:combos({jet:jetIds,v:[121,149,176],h:[18,26],w:[-13,-9,-4],pitch:[39,53],bank:[83],side:[-1,1],cadence:[1,3]})
  }
}
function summary(rows){
  const stat=key=>[.5,.9,1].map(p=>round(quantile(rows.map(r=>r[key]),p)))
  return {n:rows.length,oscillating:rows.filter(r=>r.reversals>=4).length,
    stalled:rows.filter(r=>r.stalled>0).length,extra:stat('extra'),meanError:stat('meanError')}
}
export function suite(trials){
  return Object.fromEntries([['old',false],['current',true]].map(([name,flag])=>[
    name,summary(trials.map(t=>trackPass(t,flag)))
  ]))
}

if(import.meta.main){
  const args=process.argv.slice(2)
  const file=args.find(x=>!x.startsWith('--'))
  if(file)console.log('tape',JSON.stringify(await measureTape(file)))
  if(!file||args.includes('--all')){
    for(const [type,trials] of Object.entries(cases()))console.log(type,JSON.stringify(suite(trials)))
  }
}

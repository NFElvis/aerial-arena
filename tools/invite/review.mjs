import {HZ,BRAIN,edition,rulesId,forfeit,sides,budget} from '../../src/contestRules.ts'
import {opening,result,runContest} from '../../src/contest.ts'
import {step,skyDist,clone} from '../../src/core.ts'
import {recordedAction} from '../../src/programAction.ts'
import {weaponReceipt} from '../../src/weaponReport.ts'
import {encodeSortie,decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {arenas} from '../../src/venues.ts'
import {sha} from './draw.mjs'
import assert from 'node:assert/strict'

export function alias(card,id,namespace){
  const identity='id:s1.'+namespace+'.'+id
  return {callsign:id,author:'赛事席位',identity,engine:edition,rules:rulesId,kit:card.kit,sha256:sha(identity)}
}
const labels={action:'动作无效',program:'程序错误',load_limit:'启动超额',pilot_limit:'决策超额'}
// Rebuild the public header, including a non-source digest. Never trust an
// exception string supplied by either pilot, even in a one-seat practice.
export async function publicTape(r,game,namespace,judge,observer){
  const ids=[game.blue,game.red]
  const masked={format:r.format,engine:r.engine,fixture:{map:r.fixture.map,draw:r.fixture.draw,
    players:r.fixture.players.map((card,i)=>alias(card,ids[i],namespace))},actions:r.actions,checkpoints:r.checkpoints,
    decision:{...r.decision,failures:r.decision.failures.map(f=>({...f,detail:labels[f.code]??'违规'}))}}
  const text=await encodeSortie(masked)
  const copy=await decodeSortie(text,judge)
  validateFrames(copy,judge,observer)
  return text
}
// Rechecking an existing game can consume the original verifier's frames
// directly. Fresh recordings already have a live report and retain none.
export function validateFrames(record,judge,observer){
  const result=reviewSortie(record,judge,!!observer)
  assert.equal(result.corrections,0)
  if(observer)for(const frame of result.frames)observer(frame)
}
export const eventColumns=['no','tick','seconds','kind','by','to','weapon','part','loss','blueLife','redLife','rangeM','blueAlt','redAlt']
const add=(obj,k,n=1)=>obj[k]=(obj[k]??0)+n
const round=n=>Math.round(n*1000)/1000
const key=p=>p.gun??p.card??p.kind
// Both live practice and archived matches feed the same observer. It only
// retains counters and the current frame. A forfeit can repeat a tick.
export function gameReport(game,{detail=true,training=false}={}){
  const ids=[game.blue,game.red],events=[]
  const stats=sides.map(()=>({shots:{},hits:{},damage:{},damageAt:{},parts:{},flares:0,blind:0,
    bestBurst:0,ground:0,collision:0,stall:0,border:0,peakG:0,
    ...(training?{firstHitSeconds:null,damage30:0}:{})}))
  let s,nearest,seen,priorFlares,first=null,last=null,firstWeapon=null,loserAt=null
  const lead=[0,0,0],before=[100,100]
  let tick=-1
  const row=(event,i=null,weapon='',part='',loss=0)=>{
    if(!detail)return
    events.push([game.no,s.tick,round(s.tick/HZ),event,['terrain','collision'].includes(event)?'':ids[i]??'',i===null||!['terrain','collision','hit','kill','launch'].includes(event)?'':ids[1-i],weapon,part,loss,
      ...s.p.map(p=>p.life),Math.round(skyDist(...s.p)),...s.p.map(p=>Math.round(p.y))])
  }
  const distance=()=>Math.round(skyDist(...s.p))
  function frame(state){
    s=state
    if(s.tick===tick)return
    tick=s.tick
    // recordSight runs after movement, once for both seats. Only a
    // sighting stamped with this tick represents a currently visible rival.
    const visible=s.sight?.tick===tick
    if(tick===0){
      nearest=distance()
      priorFlares=s.p.map(a=>a.flares)
      seen=visible
      return
    }
    const d=distance()
    nearest=Math.min(nearest,d)
    const gap=s.p[1].life-s.p[0].life
    lead[0]=Math.max(lead[0],gap)
    lead[1]=Math.max(lead[1],-gap)
    for(const p of s.projectiles)if(p.born===s.tick){
      add(stats[p.owner].shots,key(p))
      if(p.kind==='chaser')row('launch',p.owner,key(p))
    }
    for(const i of sides){
      const a=s.p[i],b=s.p[1-i],v=stats[i]
      if(a.flares<priorFlares[i]){v.flares++;row('flare',i)}
      priorFlares[i]=a.flares
      if(a.stalled)v.stall++
      if(a.returnTurn||a.returnDive)v.border++
      v.peakG=Math.max(v.peakG,Math.abs(a.normalG))
      if(s.tick%BRAIN===0){
        if(!visible)v.blind++
        if(visible!==seen)row(visible?'sight':'lost',i)
      }
      const loss=before[1-i]-b.life
      if(loss<=0)continue
      first??=s.tick;last=s.tick
      const hit=weaponReceipt(s,i,key)
      if(hit){
        firstWeapon??=s.tick
        if(training){
          v.firstHitSeconds??=round(s.tick/HZ)
          if(s.tick<=30*HZ)v.damage30+=hit.loss
        }
        const strike=s.strikes[i]
        for(const c of hit.contacts){add(v.hits,c.key);if(c.points)add(v.damage,c.key,c.points)}
        if(hit.shared)add(v.damage,'joint',hit.loss)
        add(v.damageAt,d<300?'0-299':d<600?'300-599':d<1000?'600-999':'1000+',hit.loss)
        add(v.parts,strike.part,hit.loss)
        if(strike.gun)v.bestBurst=Math.max(v.bestBurst,strike.total)
        row(hit.fatal?'kill':'hit',i,hit.key,strike.part,hit.loss)
      }
      const extra=loss-(hit?.loss??0)
      assert.ok(extra>=0)
      if(extra){
        const terrain=b.crashed
        stats[1-i][terrain?'ground':'collision']+=extra
        row(terrain?'terrain':'collision',i,'','',extra)
      }
      if(!b.life)loserAt=s.tick
    }
    if(s.tick%BRAIN===0)seen=visible
    before[0]=s.p[0].life
    before[1]=s.p[1].life
  }
  function finish({score,failures,usage,contact}){
    assert.deepEqual(result(s),score)
    for(const i of sides){
      const v=stats[i]
      v.peakG=round(v.peakG);v.blind=round(v.blind*BRAIN/HZ)
      v.stall=round(v.stall/HZ);v.border=round(v.border/HZ)
      const inflicted=Object.values(v.damage).reduce((n,d)=>n+d,0),o=stats[1-i]
      assert.equal(inflicted+o.ground+o.collision,100-score.life[1-i])
    }
    for(const failure of failures)row('fault',failure.seat,failure.code)
    row('end')
    return {summary:{...game,arena:arenas[game.map].name,seconds:round(score.tick/HZ),tick:score.tick,
      life:score.life,points:score.points,winner:ids[score.winner]??null,verdict:score.verdict,reason:score.reason,
      contact,nearest,first,last,firstWeapon,loserAt,comeback:lead[score.winner],stats,usage,
      faults:failures.map(e=>e.seat),violations:failures.map(f=>({seat:f.seat,tick:f.tick,code:f.code}))},events}
  }
  return {frame,finish}
}

// Observe the match while the action and checkpoint rows are collected.
// The wire format (including the repeated tick on forfeits) is fixed by
// sortie.recordContest. Independent decoding and replay still run before
// either the report or its public tape can be published.
export async function recordGame(pair,game,judge,progress,{detail=true,training=false,run=runContest}={}){
  const {map,draw}=game
  const live=gameReport(game,{detail,training})
  const actions=[],checkpoints=[]
  const decision=await run(pair,map,draw,{
    action:(tick,input)=>actions.push([tick,input[0],input[1]]),
    frame(s){
      live.frame(s)
      if(s.tick%HZ===0||s.winner!==null){
        if(checkpoints.at(-1)?.tick===s.tick)checkpoints.pop()
        checkpoints.push(clone(s))
      }
    },progress
  })
  const engine={...judge,version:edition,rules:rulesId,hz:HZ,cadence:BRAIN,budget}
  const fixture={draw,map,players:[pair[0].card,pair[1].card]}
  const record={format:'aerial-sortie-1',engine,fixture,actions,checkpoints,decision}
  return {record,report:live.finish(decision)}
}

export function analyse(r,game,options){
  const {score,failures}=r.decision
  const report=gameReport(game,options)
  const s=opening(r.fixture)
  report.frame(s)
  let input=[{},{}]
  while(s.tick<score.tick){
    if(s.tick%BRAIN===0){
      const a=r.actions[s.tick/BRAIN]
      assert.equal(a[0],s.tick)
      input=[recordedAction(a[1]),recordedAction(a[2])]
    }
    step(s,input)
    if(s.winner!==null&&s.tick<score.tick)throw Error('记录提前终局')
    report.frame(s)
  }
  if(failures.length)forfeit(s,failures.some(e=>!e.seat),failures.some(e=>e.seat))
  return report.finish(r.decision)
}

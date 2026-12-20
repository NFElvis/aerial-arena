import {HZ,BRAIN,edition,rulesId,forfeit,sides} from '../../src/contestRules.ts'
import {opening,result} from '../../src/contest.ts'
import {step,skyDist} from '../../src/core.ts'
import {observeRival} from '../../src/sight.ts'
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
export async function publicTape(r,game,namespace,judge){
  const ids=[game.blue,game.red]
  const masked={format:r.format,engine:r.engine,fixture:{map:r.fixture.map,draw:r.fixture.draw,
    players:r.fixture.players.map((card,i)=>alias(card,ids[i],namespace))},actions:r.actions,checkpoints:r.checkpoints,
    decision:{...r.decision,failures:r.decision.failures.map(f=>({...f,detail:labels[f.code]??'违规'}))}}
  const text=await encodeSortie(masked)
  const copy=await decodeSortie(text,judge)
  assert.equal(reviewSortie(copy,judge,false).corrections,0)
  return text
}
export const eventColumns=['no','tick','seconds','kind','by','to','weapon','part','loss','blueLife','redLife','rangeM','blueAlt','redAlt']
const add=(obj,k,n=1)=>obj[k]=(obj[k]??0)+n
const round=n=>Math.round(n*1000)/1000
const key=p=>p.gun??p.card??p.kind
export function analyse(r,game,{detail=true,training=false}={}){
  const {score,failures,usage,contact}=r.decision
  const ids=[game.blue,game.red],events=[]
  const stats=sides.map(()=>({shots:{},hits:{},damage:{},damageAt:{},parts:{},flares:0,blind:0,
    bestBurst:0,ground:0,collision:0,stall:0,border:0,peakG:0,
    ...(training?{firstHitSeconds:null,damage30:0}:{})}))
  let lead=0,nearest=Infinity,first=null,last=null,firstWeapon=null,loserAt=null
  const s=opening(r.fixture)
  let input=[{},{}],before=[100,100],priorFlares=s.p.map(a=>a.flares)
  const seen=sides.map(i=>observeRival(s,i).visible)
  const row=(event,i=null,weapon='',part='',loss=0)=>{
    if(!detail)return
    events.push([game.no,s.tick,round(s.tick/HZ),event,['terrain','collision'].includes(event)?'':ids[i]??'',i===null||!['terrain','collision','hit','kill','launch'].includes(event)?'':ids[1-i],weapon,part,loss,
      ...s.p.map(p=>p.life),Math.round(skyDist(...s.p)),...s.p.map(p=>Math.round(p.y))])
  }
  const distance=()=>Math.round(skyDist(...s.p))
  nearest=distance()
  while(s.tick<score.tick){
    if(s.tick%BRAIN===0){
      const a=r.actions[s.tick/BRAIN]
      assert.equal(a[0],s.tick)
      input=[recordedAction(a[1]),recordedAction(a[2])]
    }
    step(s,input)
    if(s.winner!==null&&s.tick<score.tick)throw Error('记录提前终局')
    const d=distance()
    nearest=Math.min(nearest,d)
    if(score.winner!==2)lead=Math.max(lead,s.p[1-score.winner].life-s.p[score.winner].life)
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
        const visible=observeRival(s,i).visible
        if(!visible)v.blind++
        if(visible!==seen[i]){seen[i]=visible;row(visible?'sight':'lost',i)}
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
    before=[s.p[0].life,s.p[1].life]
  }
  if(failures.length)forfeit(s,failures.some(e=>!e.seat),failures.some(e=>e.seat))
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
    contact,nearest,first,last,firstWeapon,loserAt,comeback:lead,stats,usage,
    faults:failures.map(e=>e.seat),violations:failures.map(f=>({seat:f.seat,tick:f.tick,code:f.code}))},events}
}

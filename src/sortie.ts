import {clone,step,type Match,type Slot} from './core.ts'
import {edition,rulesId,budget,forfeit,BRAIN,HZ,LIMIT,EXTRA,sides,type Pair} from './contestRules.ts'
import {digest,opening,runContest,result,validDraw,type Fixture,type Entry,type Card,type Control,type Decision} from './contest.ts'
import {recordedAction} from './programAction.ts'
import {parsePack,packed,primaryIds,specials} from './payload.ts'
import {arenaIds,type Arena} from './catalog.ts'
import {jetIds} from './fleet.ts'

export type Build={commit:string,fingerprint:string}
export type Judge=Build&{runtime:string}
export type ActionRow=[number,...Control]
export type Sortie={
  format:'aerial-sortie-1'
  engine:Judge&{version:string,rules:string,hz:number,cadence:number,budget:typeof budget}
  fixture:Fixture
  actions:ActionRow[]
  checkpoints:Match[]
  decision:Decision
}
export const maxSortieBytes=16*1024*1024

// The two seat programs never enter an archive. The fingerprint is of
// the submitted text, not the code used to reconstruct a replay.
export async function recordContest(entries:Pair<Entry>,map:Arena,draw:string,judge:Judge,progress?:(tick:number)=>void):Promise<Sortie>{
  const actions:ActionRow[]=[],checkpoints:Match[]=[]
  const decision=await runContest(entries,map,draw,{
    action:(tick,c)=>actions.push([tick,c[0],c[1]]),
    frame:s=>{
      if(s.tick%HZ===0||s.winner!==null){
        if(checkpoints.at(-1)?.tick===s.tick)checkpoints.pop()
        checkpoints.push(clone(s))
      }
    },progress
  })
  const engine={...judge,version:edition,rules:rulesId,hz:HZ,cadence:BRAIN,budget}
  return {format:'aerial-sortie-1',engine,fixture:{draw,map,players:[entries[0].card,entries[1].card]},actions,checkpoints,decision}
}

export async function encodeSortie(record:Sortie){
  const body=JSON.stringify(record)
  const sha256=await digest(body)
  const text='{"sha256":"'+sha256+'","record":'+body+'}'
  if(new TextEncoder().encode(text).byteLength>maxSortieBytes)throw Error('该场记录超过 16 MiB')
  return text
}
const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const label=(v:unknown,n:number)=>typeof v==='string'&&v.trim()!==''&&[...v].length<=n&&!/[\p{Cc}\u2028\u2029]/u.test(v)
function card(p:Card){
  const kit=p?.kit
  if(!kit||!label(p.callsign,20)||!label(p.author,48)||!label(p.identity,256)||!hash(p.sha256)
    ||p.rules!==rulesId||p.engine!==edition||!jetIds.includes(kit.jet)
    ||!primaryIds.some(id=>id===kit.gun)||!specials.some(id=>id===kit.missile)
    ||!kit.pack||parsePack(kit.pack)!==kit.pack||packed(kit,kit.pack).missile!==kit.missile)
    throw Error('参赛信息或整备无效')
}
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
function checkFormat(r:Sortie,build:Build){
  if(r?.format!=='aerial-sortie-1'||!r.engine)throw Error('无法识别的比赛记录')
  const {engine:e,fixture:f,decision:d}=r
  if(e.version!==edition||e.rules!==rulesId||e.hz!==HZ||e.cadence!==BRAIN||!equal(e.budget,budget))
    throw Error('比赛规则不同，需要 '+String(e.version).slice(0,18)+' / '+String(e.rules).slice(0,50))
  if(!hash(e.fingerprint)||e.fingerprint!==build.fingerprint)
    throw Error('模拟代码不匹配，需要原比赛构建 '+String(e.commit).slice(0,16))
  if(!label(e.runtime,256)||!label(e.commit,64)||!f||!validDraw(f.draw)||!arenaIds.includes(f.map)
    ||!Array.isArray(f.players)||f.players.length!==2)throw Error('比赛开局不完整')
  f.players.forEach(card)
  const end=d?.score?.tick
  if(!Number.isInteger(end)||end<0||end>LIMIT+EXTRA||
    !Array.isArray(r.actions)||r.actions.length!==Math.ceil(end/BRAIN)||
    !Array.isArray(r.checkpoints)||r.checkpoints.length!==Math.ceil(end/HZ)+1)
    throw Error('操作或校验帧数量不符')
  if(!Array.isArray(d.failures)||d.failures.length>2||!Array.isArray(d.usage)||d.usage.length!==2)
    throw Error('选手记录不完整')
  const seatKeys=new Set<Slot>()
  for(const f of d.failures){
    if(!sides.includes(f.seat)||seatKeys.has(f.seat)||f.tick!==end||end%BRAIN||
      !['program','action','load_limit','pilot_limit'].includes(f.code)||
      !['load','tick'].includes(f.phase)||f.phase==='load'&&end!==0||
      typeof f.detail!=='string'||f.detail.length>200)throw Error('程序判罚事件无效')
    if(f.code==='load_limit'||f.code==='pilot_limit'){
      const z=f.event
      if(!z||z.type!==f.code||z.phase!==f.phase||z.unit!=='interrupts')throw Error('计算限额事件无效')
      const cap=z.type==='load_limit'?budget.loadLimit:z.scope==='match'?budget.matchLimit:budget.tickLimit
      if(z.limit!==cap||(z.type==='pilot_limit'&&z.scope==='match'?z.totalInterrupts:z.interrupts)!==cap)
        throw Error('计算用量与判罚不一致')
    }
    seatKeys.add(f.seat)
  }
  const calls=r.actions.length+(d.failures[0]?.phase==='tick'?1:0)
  for(const u of d.usage){
    if(!u||u.calls!==calls||![u.load,u.peak,u.total].every(x=>Number.isSafeInteger(x)&&x>=0)||
      u.load>budget.loadLimit||u.peak>budget.tickLimit||u.total>budget.matchLimit)
      throw Error('席位计数无效')
  }
}
export async function decodeSortie(text:string,build:Build):Promise<Sortie>{
  if(text.length>maxSortieBytes||new TextEncoder().encode(text).byteLength>maxSortieBytes)
    throw Error('比赛文件过大')
  let parsed
  try{parsed=JSON.parse(text)}catch{throw Error('无法读取比赛文件，请选择 .sortie.json')}
  if(!hash(parsed?.sha256)||!parsed.record||await digest(JSON.stringify(parsed.record))!==parsed.sha256)
    throw Error('记录摘要不符，文件可能被修改或未写完')
  checkFormat(parsed.record,build)
  return parsed.record
}

// Same-build engines may disagree in the last few bits of Math.sin etc.
// Accept only a tiny numeric difference, with identical shape and discrete
// events. Re-anchor every second, before drift can accumulate. Never play
// through a real disagreement in contacts, scores or pilot inputs.
function agrees(local:unknown,original:unknown,depth=0):boolean{
  if(local===original)return true
  if(typeof local==='number'&&typeof original==='number')
    return Number.isFinite(original)&&Math.abs(local-original)<=1e-7
  if(!local||!original||typeof local!=='object'||typeof original!=='object'||depth>16||
    Array.isArray(local)!==Array.isArray(original))return false
  const a=local as Record<string,unknown>,b=original as Record<string,unknown>
  if(Object.keys(a).length!==Object.keys(b).length)return false
  return Object.keys(a).every(k=>Object.hasOwn(b,k)&&agrees(a[k],b[k],depth+1))
}

export function reviewSortie(record:Sortie,build:Build,keepFrames=true){
  checkFormat(record,build)
  const {actions,checkpoints,decision,fixture}=record
  const frames:Match[]=[]
  let s=opening(fixture),cursor=0,corrections=0,contact=false,lastDamage=0
  const end=decision.score.tick
  let next:Control=[{},{}]
  for(;;){
    if(s.tick===end&&decision.failures.length){
      forfeit(s,decision.failures.some(f=>f.seat===0),decision.failures.some(f=>f.seat===1))
    }
    if(s.tick%HZ===0||s.tick===end){
      const saved=checkpoints[cursor++]
      const local=JSON.stringify(s),truth=JSON.stringify(saved)
      if(!saved||saved.tick!==s.tick)throw Error('缺少第 '+s.tick+' 步校验帧')
      if(local!==truth){
        if(!agrees(JSON.parse(local),saved))throw Error('第 '+s.tick+' 步校验失败，已停止回放')
        s=clone(saved)
        corrections++
      }
    }
    if(keepFrames)frames.push(clone(s))
    if(s.tick===end||s.winner!==null)break
    if(s.tick%BRAIN===0){
      const row=actions[s.tick/BRAIN]
      if(!Array.isArray(row)||row.length!==3||row[0]!==s.tick)throw Error('缺少第 '+s.tick+' 步操作')
      next=[recordedAction(row[1]),recordedAction(row[2])]
    }
    const before=s.p[0].life+s.p[1].life
    step(s,next)
    if(s.collision)contact=true
    if(s.p[0].life+s.p[1].life<before)lastDamage=s.tick
  }
  if(s.winner===null||cursor!==checkpoints.length||!equal(result(s),decision.score)||
    decision.contact!==contact||decision.lastDamage!==lastDamage)
    throw Error('操作重放与裁判结果不符')
  return {frames,corrections}
}

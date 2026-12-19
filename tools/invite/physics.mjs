// Development only. This is bundled separately from the client, the judge
// and all example flyers. Never run user code here on the organiser machine.
import {create,clone,step,sense} from '../../src/core.ts'
import {opening} from '../../src/contest.ts'
import {contestView,selfFields} from '../../src/contestView.ts'
import {decodeAction,recordedAction} from '../../src/programAction.ts'
import {trimStart} from '../../src/aero.ts'
import {recordSight} from '../../src/sight.ts'
import {ground,obstacle} from '../../src/terrain.ts'
import {HZ,BRAIN,edition,rulesId} from '../../src/contestRules.ts'
import {arenaIds} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {packed,parsePack,defaultPack,primaryIds,specials} from '../../src/payload.ts'
import {createHash} from 'node:crypto'
import {practiceDraw} from './draw.mjs'
import {frozen} from './version.mjs'

export const rate=HZ/BRAIN, engine=edition, rules=rulesId
export {ground,obstacle,practiceDraw}
export function kit(input={}){
  const {jet='falcon',gun='classic',missile=input.first??'standard',pack=defaultPack}=input
  if(!jetIds.includes(jet)||!primaryIds.includes(gun)||!specials.includes(missile)||!parsePack(pack))
    throw Error('无效的试飞机型、主武器、挂载或导弹编号')
  return packed({jet,gun,missile},pack)
}
export function start({map='coast',seed=1,lane,blue,red}={}){
  if(!arenaIds.includes(map))throw Error('试飞地图不存在')
  const draw=practiceDraw(map,seed,lane)
  return opening({map,draw,players:[{kit:kit(blue)},{kit:kit(red)}]})
}
export function fork(state){return clone(state)}
export function observe(state,seat=0){
  if(seat!==0&&seat!==1)throw Error('seat 取 0 或 1')
  return JSON.parse(JSON.stringify(contestView(sense(state,seat))))
}
const command=(state,i,cmd)=>decodeAction(JSON.stringify(cmd),sense(state,i),true)
const increment=(s,commands,n=BRAIN,visit)=>{
  for(let j=0;j<n&&s.winner===null;j++){
    step(s,commands)
    visit?.(s)
  }
}
export function advance(state,actions=[{},{}]){
  if(state.tick%BRAIN||state.winner!==null)throw Error('请从未终局的决策步开始')
  if(!Array.isArray(actions)||actions.length!==2)throw Error('两席动作须按蓝、红排列')
  increment(state,[command(state,0,actions[0]),command(state,1,actions[1])])
  return state
}
// Recreate the exact pre-decision state. Never execute a string from the
// record. The standalone replay viewer also verifies the final decision.
export function restore(packet,decision=0){
  if(typeof packet==='string'||Buffer.isBuffer(packet))packet=JSON.parse(String(packet))
  const r=packet.record
  if(!r||r.format!=='aerial-sortie-1'||r.engine.fingerprint!==frozen.fingerprint||r.engine.rules!==rulesId||
    r.engine.version!==edition||r.engine.hz!==HZ||r.engine.cadence!==BRAIN||
    createHash('sha256').update(JSON.stringify(r)).digest('hex')!==packet.sha256)throw Error('记录或比赛内核校验不通过')
  if(!Number.isSafeInteger(decision)||decision<0||decision>1800||decision*BRAIN>r.decision.score.tick)
    throw Error('决策序号超出录像')
  const tick=decision*BRAIN
  const check=r.checkpoints.findLast(row=>row.tick<=tick)
  if(!check||check.tick%HZ&&check.tick!==r.decision.score.tick||tick-check.tick>=HZ)
    throw Error('缺少校验状态')
  const s=structuredClone(check)
  if(s.tick<tick&&s.winner!==null)throw Error('校验状态已终局')
  while(s.tick<tick){
    const row=r.actions[s.tick/BRAIN]
    if(!row||row[0]!==s.tick)throw Error('记录缺少双方动作')
    increment(s,[recordedAction(row[1]),recordedAction(row[2])])
    if(s.winner!==null&&s.tick<tick)throw Error('回放提前终止')
  }
  return s
}
export function sample(a){
  return {x:a.x,y:a.y,z:a.z,vx:a.vx,vy:a.vy,vz:a.vz,speed:a.speed,bank:a.bank,yaw:a.yaw,pitch:a.pitch,
    g:a.normalG,stall:a.stalled,boost:a.boost,clearance:a.y-ground(a.x,a.z,a.map),boundary:!!(a.returnTurn||a.returnDive),
    life:a.life,crash:a.crashed,obstacle:obstacle(a.x,a.y,a.z,a.map)||null}
}
function segment(plan){
  if(!Array.isArray(plan)||!plan.length)throw Error('至少需要一段动作')
  let length=0
  for(const p of plan){
    length+=p.steps
    if(!Number.isSafeInteger(p.steps)||p.steps<1||length>1800)throw Error('steps 以 0.1 秒为单位，总长不能超过 1800')
  }
  return plan
}
// Exact counterfactual on a *public* initial state or a released recording.
// No access to the actual program on either seat. An opponent's inputs are
// an explicit hypothesis, never a privileged response from the organiser.
export function branch(initial,plan){return simulate(initial,plan)}

// The recorded, post-decoding controls (including a pilot's pointer) are
// kept verbatim unless a replacement is explicitly given. Stop at the
// final original step. There is no program to consult beyond that horizon.
export function retest(packet,decision,plan){
  if(typeof packet==='string'||Buffer.isBuffer(packet))packet=JSON.parse(String(packet))
  return simulate(restore(packet,decision),plan,packet.record)
}
function simulate(initial,plan,record){
  const s=clone(initial),track=[],clearance=s.p.map(p=>sample(p).clearance)
  const end=record?.decision.score.tick??Infinity
  if(s.tick%BRAIN||s.winner!==null||s.tick>=end)throw Error('请选择仍可决策的录影片段')
  for(const part of segment(plan)){
    if(Object.keys(part).some(key=>!['steps','blue','red'].includes(key)))throw Error('只接受 steps、blue、red')
    for(let i=0;i<part.steps&&s.winner===null&&s.tick<end;i++){
      const saved=record?.actions[s.tick/BRAIN]
      if(record&&saved?.[0]!==s.tick)throw Error('记录缺少双方动作')
      const commands=['blue','red'].map((side,k)=>saved&&!Object.hasOwn(part,side)?
        recordedAction(saved[k+1]):command(s,k,part[side]??{}))
      increment(s,commands,Math.min(BRAIN,end-s.tick),m=>m.p.forEach((p,k)=>{
        clearance[k]=Math.min(clearance[k],p.y-ground(p.x,p.z,p.map))
      }))
      track.push({tick:s.tick,planes:s.p.map(sample)})
    }
  }
  return {track,clearance,state:s,atTapeEnd:s.tick===end}
}
// One-aircraft forecast reconstructed only from the legal public view.
// Instructor memory not present in the observation starts at neutral.
// No hidden rival, projectiles, referee state, draw or future actions.
export function predict(view,plan){
  const from=view.self
  const s=create(true,0,{map:from.map,physics:'realistic',blue:kit({jet:from.jet,gun:view.loadout?.gun??from.gun,pack:from.pack})})
  const a=s.p[0]
  for(const name of selfFields)if(from[name]!=null)a[name]=from[name]
  const track=[]
  let minClearance=sample(a).clearance,peakG=Math.abs(a.normalG)
  for(const {steps,action={}} of segment(plan)){
    const {fire,missile,pod,select,flare,reload,...control}=action
    for(let i=0;i<steps;i++){
      const cmd=command(s,0,control)
      for(let k=0;k<BRAIN;k++){
        step(s,[cmd,{}])
        if(a.respawned)return {track,minClearance,peakG,impactAt:s.tick/HZ,approximate:true}
        peakG=Math.max(peakG,Math.abs(a.normalG))
        minClearance=Math.min(minClearance,a.y-ground(a.x,a.z,a.map))
      }
      track.push(sample(a))
    }
  }
  return {track,minClearance,peakG,impactAt:null,approximate:true}
}
// Controlled trials for pilots comparing turn geometry at different entry
// speeds. Reset every variable in trimStart before sampling the view.
export function place(initial,seat,pose){
  const s=clone(initial)
  if(s.tick!==0||![0,1].includes(seat))throw Error('只能调整试飞开局')
  const a=s.p[seat]
  for(const key of ['x','y','z','yaw','speed']){
    if(!Object.hasOwn(pose,key))continue
    if(!Number.isFinite(pose[key])||key==='speed'&&pose.speed<=0)throw Error('无效姿态 '+key)
    a[key]=pose[key]
  }
  trimStart(a);s.sight=null;recordSight(s)
  return s
}

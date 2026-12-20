// File cup 06. All inputs are either the pilot's public self projection or
// explicit hypotheses. Never accept the live Match, draw, actions or enemy.
import {create,step,openView,HZ,BRAIN} from '../../../src/core.ts'
import {maxRollRate,loadEnvelope,stallSpeed} from '../../../src/aero.ts'
import {flapTravel} from '../../../src/flaps.ts'
import {jetIds} from '../../../src/fleet.ts'
import {selfFields} from '../../../src/contestView.ts'
import {decodeAction} from '../../../src/programAction.ts'
import {ground} from '../../../src/terrain.ts'
import {roof} from '../../../src/regions.ts'
import {packed,primaryIds,specials} from '../../../src/payload.ts'
import {spawnPiece,advancePieces,capturePose} from '../../../src/projectiles.ts'
import {makeAPI} from './api.mjs'

export const allowance=Object.freeze({perTurn:36,calls:8,perGame:10800,request:4096,flightTicks:30,shotTicks:90})
const finite=(n,bound)=>Number.isFinite(n)&&Math.abs(n)<=bound
const point=p=>p&&finite(p.x,16000)&&finite(p.y,9000)&&finite(p.z,16000)
const moving=p=>point(p)&&finite(p.vx,700)&&finite(p.vy,700)&&finite(p.vz,700)
const okTicks=(n,max)=>Number.isInteger(n)&&n>0&&n<=max
const check=b=>{if(!b)throw Error('请核对 PHYSICS.md 中的参数、范围和单位')}
const own=(view)=>view.self
const height=(x,z,map)=>Math.max(ground(x,z,map),map==='city'?roof(x,z,5):0)
const empty={}
// Public motion is supplied in world axes. Optional pose is an independent
// aircraft in trim-neutral controller memory, not a reference to a rival.
function hypothetical(p,map){
  check(moving(p)&&jetIds.includes(p.jet))
  const speed=Math.hypot(p.vx,p.vy,p.vz)
  const a={map,jet:p.jet,x:p.x,y:p.y,z:p.z,vx:p.vx,vy:p.vy,vz:p.vz,speed,
    yaw:p.yaw??Math.atan2(-p.vx,-p.vz),pitch:p.pitch??Math.atan2(p.vy,Math.hypot(p.vx,p.vz)),
    bank:p.bank??0,spin:0,realistic:true,life:100,flareAge:20}
  for(const k of ['yaw','pitch','bank'])check(finite(a[k],8))
  for(const k of ['rollVelocity','pitchVelocity','yawVelocity','alpha','beta']){
    a[k]=p[k]??0;check(finite(a[k],12))
  }
  for(const k of ['wing','tail','engine','port','starboard','hull','sustained','flapPosition']){
    a[k]=p[k]??0;check(finite(a[k],1)&&a[k]>=0)
  }
  return a
}
function sample(a,tick){
  const {x,y,z,vx,vy,vz,speed,yaw,pitch,bank,alpha,beta,normalG,rollVelocity,pitchVelocity,yawVelocity,
    flapPosition,stalled,returnDive,returnTurn}=a
  return {tick,x,y,z,vx,vy,vz,speed,yaw,pitch,bank,alpha,beta,normalG,rollVelocity,pitchVelocity,yawVelocity,
    flapPosition,stalled,boundary:!!(returnDive||returnTurn),clearance:y-ground(x,z,a.map)}
}
function fly(state,plan,trace){
  const a=state.p[0],track=[]
  for(const {ticks,action={}} of plan){
    const cmd=decodeAction(JSON.stringify(action),{self:a},true)
    for(const k of ['fire','missile','pod','select','flare','reload'])delete cmd[k]
    for(let j=0;j<ticks;j++){
      if(j%BRAIN===0&&j&&action.pointer)Object.assign(cmd,decodeAction(JSON.stringify({pointer:action.pointer}),{self:a},true))
      step(state,[cmd,empty])
      // Free flight resets the aircraft on impact. Never report that spawn
      // as the predicted end position.
      if(a.respawned)return {impactAt:state.tick/HZ,tick:state.tick,...(trace?{track}:{})}
      if(trace)track.push(sample(a,state.tick))
    }
  }
  return {...sample(a,state.tick),impactAt:null,...(trace?{track}:{})}
}
function shot(state,weapon,target,ticks,options){
  const a=state.p[0],b=hypothetical(target,a.map)
  const rocket=specials.includes(weapon)
  check(rocket||primaryIds.includes(weapon)||weapon==='pod')
  const lane=rocket?(options.slot??0):weapon==='pod'?(options.side==='right'?-2:-1):-1
  check(Number.isInteger(lane)&&lane>=-2&&lane<=7&&(!rocket||lane>=0))
  const flare=options.flareAt
  check(flare==null||okTicks(flare,ticks))
  state.free=false;state.p[1]=b
  if(rocket)a.missile=weapon
  else if(weapon!=='pod')a.shots++
  spawnPiece(state,0,lane,1,rocket?a.gun:weapon)
  const p=state.projectiles[0]
  const track=[{tick:0,x:p.x,y:p.y,z:p.z}]
  for(let i=1;i<=ticks;i++){
    state.tick=i
    const old=capturePose(b)
    b.x+=b.vx/HZ;b.y+=b.vy/HZ;b.z+=b.vz/HZ
    b.flareAge=i===flare?0:b.flareAge+1/HZ
    advancePieces(state,[null,old])
    const c=state.contacts[0],q=c??p
    if(c||i%BRAIN===0||i===ticks||!state.projectiles.length)track.push({tick:i,x:q.x,y:q.y,z:q.z})
    if(c||!state.projectiles.length)break
  }
  const c=state.contacts[0]
  return {track,contact:c?{surface:c.surface,part:c.part??null,splash:!!c.splash,power:c.power??0}:null,
    active:!!state.projectiles.length,diverted:p.lured,passed:!!p.passed}
}
export function createMeter(){
  let view,base,remaining=allowance.perGame,turn=0,calls=0
  function begin(input){
    view=input;base=undefined
    turn=Math.min(remaining,allowance.perTurn);calls=allowance.calls
  }
  function trial(pose){
    const a=own(view),map=a.map
    if(pose){
      const p=hypothetical(pose,map)
      check(p.speed>=40&&p.speed<=600)
      const pack=pose.pack??'--------'
      check(typeof pack==='string'&&pack.length===8&&/^[MDSLNRPFB-]+$/.test(pack))
      const s=create(true,0,{map,physics:'realistic',blue:packed({jet:p.jet,gun:'classic',missile:'standard'},pack)})
      Object.assign(s.p[0],p)
      return s
    }
    if(!base){
      base=create(true,0,{map,physics:'realistic',blue:packed({jet:a.jet,gun:a.gun,missile:a.missile},a.pack)})
      for(const k of selfFields)if(a[k]!=null)base.p[0][k]=a[k]
    }
    // No mutable object is shared between candidate moves.
    return {...base,p:[{...base.p[0]},{...base.p[1]}],projectiles:[],contacts:[]}
  }
  function debit(n){
    if(n>turn)return false
    remaining-=n;turn-=n;return true
  }
  function ask(input){
    if(!view||calls<=0)return null
    calls--
    const [op,x,y,z,w]=input
    if(op==='budget')return {turn,calls,remaining}
    if(!debit(1))return null
    const a=own(view),map=a.map
    if(op==='envelope')return {...loadEnvelope(a),maxRoll:maxRollRate(a,true),stallSpeed:stallSpeed(a),flapLimit:flapTravel(a.speed)}
    if(op==='terrain'){
      check(finite(x,16000)&&finite(y,16000))
      return {ground:ground(x,y,map),surface:height(x,y,map)}
    }
    if(op==='line'){
      check(point(x)&&point(y))
      if(!debit(2))return null
      return openView({x:x.x,y:x.y,z:x.z,map},{x:y.x,y:y.y,z:y.z,map})
    }
    if(op==='flight'){
      check(Array.isArray(x)&&x.length&&x.length<=5)
      let n=0
      for(const [i,row] of x.entries()){
        check(okTicks(row?.ticks,allowance.flightTicks)&&(i===x.length-1||row.ticks%BRAIN===0))
        n+=row.ticks
      }
      check(n<=allowance.flightTicks)
      return debit(n)?fly(trial(y),x,z):null
    }
    if(op==='shot'){
      check(okTicks(z,allowance.shotTicks))
      return debit(Math.ceil(z/3))?shot(trial(),x,y,z,w):null
    }
    check(false)
  }
  return {begin,ask,available:()=>!!view&&calls>0}
}
// Shared wire format for Node and the isolated development evaluator.
export function requests(view){
  const meter=createMeter()
  meter.begin(view)
  return request=>{
    const json=JSON.stringify(request)
    if(json.length>allowance.request)throw Error('推演输入过长')
    return JSON.parse(JSON.stringify(meter.ask(JSON.parse(json))))
  }
}
export const tools=view=>makeAPI(requests(view))

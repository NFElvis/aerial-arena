import {aimRequest} from '../aero.ts'
import {clamp,relative,skyDist} from '../core.ts'
import type {EnemyView,RaidInput,RaidSense,RadioLog} from './types.ts'

type Mate=RaidSense['allies'][number]
type Point={x:number,y:number,z:number}
type Track=Point&{vx:number,vy:number,vz:number}
type Call=NonNullable<RaidSense['requests']>[number]
type Duty={mate:Mate,request?:Call,foe?:EnemyView,score:number}
const numberName=['','一','二','三']
const to=(a:Track,b:Point)=>((b.x-a.x)*a.vx+(b.y-a.y)*a.vy+(b.z-a.z)*a.vz)/
  (Math.max(1,skyDist(a,b))*Math.max(1,Math.hypot(a.vx,a.vy,a.vz)))
const name=(v:RaidSense,k:number)=>v.mode==='raid'?'余烬':(v.side==='red'?'蓝':'红')+numberName[k?k-2:1]
const track=(e:EnemyView)=>e.visible&&e.x!==undefined?e as Track:e.shared

// Only observable velocity and relative position matter. A request for help
// describes the pilot in trouble, not necessarily the bandit in his sights.
function pursuer(v:RaidSense,m:Track){
  let best:EnemyView|undefined,score=0
  for(const e of v.enemies??[]){
    const b=track(e)
    if(!b)continue
    const d=skyDist(b,m)
    if(d>1680||d<60)continue
    const facing=to(b,m),behind=to(m,b)
    if(facing<.61||behind>-.05&&facing<.93)continue
    const rank=2*facing-.78*behind-d/1320+(e.visible?.14:0)
    if(rank>score){best=e;score=rank}
  }
  return best
}
function eligible(v:RaidSense){
  const a=v.self
  return !a.stalled&&!a.lowAssist&&!a.returnTurn&&!a.returnDive&&!v.obstacleAhead&&v.edge>860&&
    v.clearance>225+Math.max(-a.vy,0)*2&&a.y-v.terrainAhead>240&&a.y<3950&&
    (v.incomingTime??10)>2.1&&!v.warning&&!v.bursts?.length
}
function response(v:RaidSense,q:Call,m:Mate,foe?:EnemyView){
  // Elect one responder using public velocity, health and team telemetry.
  // A short claim survives a crossing. If the best placed pilot is human,
  // busy or running another program, let the other wing take over.
  const point=(q.kind==='focus'&&foe&&track(foe))||m,help=q.kind==='help'
  function claimed(call?:RadioLog){
    if(!call||v.time-(call.sentAt??call.tick)/60>=.35)return false
    return help?call.intent==='cover'&&(call.tag==='接应'+numberName[q.from]+'号'||call.tag==='接应'&&v.requests?.length===1):
      call.intent==='engage'&&call.data?.[0]===q.targetId
  }
  function cost(p:Track&{life:number},id:number,call?:RadioLog){
    const committed=claimed(call)
    const d=skyDist(p,point),rate=Math.hypot(p.vx,p.vy,p.vz)
    return d/clamp(rate,150,330)+(1-to(p,point))*2.25+Math.max(0,32-p.life)*.08-
      (committed?7:0)+id*.001
  }
  const myCost=cost(v.self,v.id,v.ownRadio)
  for(const b of v.allies){
    if(b.id===m.id)continue
    const state=v.allyStates?.find(t=>t.id===b.id)
    if(state?.underThreat||state?.radio?.intent==='evade'&&v.time-(state.radio.sentAt??state.radio.tick)/60<.4)continue
    const theirCost=cost(b,b.id,state?.radio)
    if(claimed(state?.radio)&&!claimed(v.ownRadio))return false
    if(theirCost<myCost&&(q.age<.85||claimed(state?.radio)))return false
  }
  return true
}
function choose(v:RaidSense,rookie:boolean){
  let duty:Duty|undefined
  for(const q of v.requests??[]){
    const m=v.allies.find(b=>b.id===q.from)
    if(!m)continue
    const help=q.kind==='help'
    const explicit=v.enemies?.find(e=>e.id===q.targetId)
    const foe=help?pursuer(v,m)??(v.mode==='raid'?explicit:undefined):explicit
    if(!help&&!foe||!response(v,q,m,foe))continue
    const score=(help?30:20)+(m.id===v.leaderId?1:0)-q.age
    if(!duty||score>duty.score)duty={mate:m,foe,request:q,score}
  }
  if(duty||rookie||v.mode!=='battle')return duty
  for(const m of v.allies){
    const foe=pursuer(v,m)
    if(!foe||!foe.visible)continue
    const p=track(foe)!,cover=v.order==='cover'&&m.id===v.leaderId
    if(v.id===v.leaderId&&!cover&&v.visible&&v.target.range<1700)continue
    if(!cover&&(skyDist(m,p)>1050||skyDist(v.self,p)>2100||to(v.self,p)<.2))continue
    const score=(cover?5:0)+to(v.self,p)-skyDist(v.self,p)/3000
    if(!duty||score>duty.score)duty={mate:m,foe,score}
  }
  return duty
}
function steer(v:RaidSense,base:RaidInput,point:Point,pace:number){
  const a=v.self,r=relative(a,point)
  const pitchFloor=(v.clearance<460||a.y-v.terrainAhead<450)?-.06-a.pitch:-.52
  return {...base,...aimRequest(a,clamp(r.right,-1.38,1.38),clamp(Math.max(pitchFloor,r.up),-.55,.72),true),
    thrust:clamp((pace-a.speed)*.018+.55,-.28,1),boost:pace-a.speed>32&&a.boost>14,
    fire:false,missile:false,track:undefined}
}
function support(v:RaidSense,base:RaidInput,d:Duty,rookie:boolean):RaidInput{
  const {mate:m,foe,request:q}=d,a=v.self,help=q?.kind!=='focus'
  const pos=foe&&track(foe),turn=foe&&foe.id!==v.targetId
  const side=v.id>m.id?1:-1
  let c=base
  const cross=!!(pos&&skyDist(a,pos)<1150&&foe?.visible&&!turn)
  if(pos&&!cross){
    const gap=skyDist(a,pos),t=clamp(gap/(a.speed+210),.35,rookie?1.35:2.7)
    const offset=clamp((gap-1180)*.19,0,rookie?180:470)*side
    const dx=pos.x-a.x,dz=pos.z-a.z,r=Math.max(1,Math.hypot(dx,dz))
    c=steer(v,c,{x:pos.x+pos.vx*t-dz/r*offset,z:pos.z+pos.vz*t+dx/r*offset,
      y:Math.max(v.terrainAhead+310,pos.y+pos.vy*t+Math.abs(offset)*.32)},rookie?235:281)
  }else if(!pos){
    // No targeting solution. Move to the caller's flank on friendly data only.
    const t=clamp(skyDist(a,m)/650,.2,2.6)-1.25
    const speed=Math.max(50,Math.hypot(m.vx,m.vz)),offset=(rookie?255:375)*side
    c=steer(v,c,{x:m.x+m.vx*t-m.vz*offset/speed,z:m.z+m.vz*t+m.vx*offset/speed,
      y:Math.max(v.terrainAhead+320,m.y+105)},skyDist(a,m)>1100?261:m.speed+8)
  }
  if(foe&&v.mode==='battle'&&pos)c={...c,targetId:foe.id}
  if(turn||foe&&!foe.visible)c={...c,fire:false,missile:false,track:undefined}
  const label=help?(q?'接应':'掩护')+numberName[m.id]+'号':(pos?'集火':'搜索')+name(v,q.targetId)
  return {...c,radio:{intent:help?'cover':'engage',tag:label,data:[foe?.id??v.targetId,c.missile?1:0,Math.ceil(a.life),a.rockets]}}
}

// An endangered automatic pilot can lead the pursuer across the announced
// interceptor's nose. Move past its flank, never aim at the teammate itself.
function drag(v:RaidSense,base:RaidInput){
  const a=v.self
  if(v.mode!=='battle'||v.clearance<450||a.speed<145||v.edge<1450||a.y-v.terrainAhead<410)return
  const call=v.allyStates?.find(m=>m.radio?.intent==='cover'&&
    m.radio.tag?.endsWith(numberName[v.id]+'号')&&v.time-(m.radio.sentAt??m.radio.tick)/60<.3)
  if(!call||call.underThreat)return
  const mate=v.allies.find(b=>b.id===call.id),tail=pursuer(v,a)
  if(!mate||!tail?.visible||tail.id!==call.targetId)return
  const b=track(tail)!,dist=skyDist(a,mate)
  if(to(a,b)>-.23||dist<540||dist>2240||to(a,mate)<-.38||to(mate,b)<.2||skyDist(a,b)>1320)return
  const side=relative(a,mate).right<0?-1:1
  const span=side*390/Math.max(50,Math.hypot(mate.vx,mate.vz))
  const point={x:mate.x+mate.vx*1.4-mate.vz*span,z:mate.z+mate.vz*1.4+mate.vx*span,
    y:Math.max(v.terrainAhead+420,mate.y+135)}
  return {...steer(v,base,point,295),radio:{intent:'bait' as const,tag:'带离追兵',data:[tail.id,0,Math.ceil(a.life),a.rockets]}}
}

// The caller retains its own weapon logic, stall recovery and obstacle avoidance.
// With nothing useful to contribute the best intervention is often no change.
export function wingman14(v:RaidSense,base:RaidInput,role:'rookie'|'ace'|'guest'):RaidInput{
  if(!v.leaderId||!v.allies.length)return base
  const a=v.self,rookie=role==='rookie',busy=v.requests?.length
  if(!eligible(v)){
    if(!busy&&!(v.incomingTime!==null&&v.incomingTime<1.7))return base
    const danger=(v.incomingTime??10)<=2.1||v.warning||v.bursts?.length
    return {...base,radio:{intent:'evade',tag:danger?'规避中':'脱离调整'}}
  }
  if(v.allies.some(b=>skyDist(a,b)<105))return base
  const shot=v.visible&&(base.missile||base.fire&&v.target.range<800)
  if(!shot&&role==='ace'&&!busy){
    const bait=drag(v,base)
    if(bait)return bait
  }
  const d=choose(v,role!=='ace')
  if(d){
    const rear=pursuer(v,a)
    if(rear?.visible&&rear.id!==d.foe?.id&&rear.range!<860&&to(a,track(rear)!)<-.4){
      return {...base,radio:{intent:'evade',tag:'被咬住，规避'}}
    }
    if(!d.request&&v.visible&&d.foe?.id!==v.targetId&&v.ownRadio?.intent==='cover'&&
      v.time-v.ownRadio.tick/60<1.35&&v.ownRadio.data?.[0]===v.targetId)return {...base,targetId:v.targetId}
    if(shot&&(!d.foe||d.foe.id!==v.targetId))return base
    if(shot&&d.foe?.id===v.targetId){
      const c=support(v,base,d,rookie)
      return {...base,radio:c.radio,...(v.mode==='battle'?{targetId:v.targetId}:{})}
    }
    return support(v,base,d,rookie)
  }
  if(shot||role==='guest')return base
  // Preserve a chosen intercept through the merge. Otherwise the stock
  // selector and deconfliction can fight over the same lock every 0.1 s.
  const last=v.ownRadio
  if(last&&v.mode==='battle'&&v.visible&&last.data?.[0]===v.targetId&&
    v.time-(last.sentAt??last.tick)/60<.32&&last.intent==='flank'&&
    v.order==='attack'&&Math.abs(v.target.right)<1.13&&v.target.range>1100){
    return {...base,targetId:v.targetId,radio:{intent:'flank',tag:last.tag,data:[v.targetId]}}
  }
  const lead=v.allies.find(m=>m.id===v.leaderId)
  if(lead&&v.order==='cover'&&(!v.visible||v.target.range>1580)&&skyDist(a,lead)>720){
    return support(v,base,{mate:lead,score:0},rookie)
  }
  if(lead&&v.order==='split'&&v.visible&&v.target.range>2250&&Math.abs(v.target.right)<1.22&&skyDist(a,lead)<1720){
    const dir=v.id===2?-1:1
    const spread=dir*clamp((v.target.range-1800)/5300,.12,rookie?.31:.48)
    return {...base,...aimRequest(a,clamp(v.target.right+spread),clamp(v.target.up-dir*.07+(a.y<780?.14:0)),true),
      fire:false,missile:false,thrust:1,radio:{intent:'flank',tag:dir<0?'向左分进':'向右分进'}}
  }
  if(rookie||v.mode!=='battle'||v.order!=='attack'||v.id===v.leaderId||!v.visible||v.locked||v.target.range<1550)return base
  // Stagger the first pass instead of towing all three aircraft behind
  // the same contact. Keep the better shot when a diversion is too costly.
  const crowd=v.allyStates?.filter(b=>b.targetId===v.targetId&&b.id<v.id)??[]
  if(!crowd.length||a.lock>0||v.target.range>3860||v.time<.55)return base
  const alternate=v.enemies?.filter(e=>e.visible&&e.id!==v.targetId&&(e.range??Infinity)<v.target.range+580&&
    Math.abs(e.right!)<.85&&!v.allyStates?.some(b=>b.id<v.id&&b.targetId===e.id))
    .sort((p,q)=>p.range!-q.range!+740*(Math.abs(p.right!)-Math.abs(q.right!)))[0]
  if(!alternate)return base
  return {...base,targetId:alternate.id,fire:false,missile:false,track:undefined,
    radio:{intent:'flank',tag:'牵制'+name(v,alternate.id),data:[alternate.id]}}
}

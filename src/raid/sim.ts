import {enterFlight} from './approach15b.ts'
import {captain14,transmit14,transfer14} from './team14.ts'
import {linkTeam,switchContact,formationOrder,teamResult} from './formation.ts'
import {arrival,splitEntry} from './approach15c.ts'
import {battleMap,since,tactical} from './rules.ts'
import {ahead} from '../core.ts'
import {checkGround,deploy,finishBreak,fly} from 'arena:e8'
import {BRAIN,HZ} from '../contestRules.ts'
import {roof} from '../regions.ts'
import {ground,obstacle} from '../terrain.ts'
import {isPrimary,parsePack} from '../payload.ts'
import {jetIds} from '../fleet.ts'
import {nearPair,separate} from 'arena:raid-contact'
import {practiceStep} from '../e8/session.ts'
import {setStores} from '../e6/armament.ts'
import {capturePose} from '../projectiles.ts'
import {beforeAce,afterAce,aceKit,fitAce} from './ace.ts'
import {type World,automatic,chooseTarget,updateTracks} from './physicsPilot.ts'
import {combat} from './physicsCombat.ts'
import type {Raid,RaidConfig,RaidInput} from './types.ts'
import {initMission,transition,outcome} from './mission.ts'
import {channel} from './channel.ts'
import {watchSix} from './rearGuard.ts'
import {evaluateRun} from './intercept.ts'
import {formatRadioLine} from './coop.ts'
export {senseRaid} from './physicsPilot.ts'

export function createRaid(config:RaidConfig):Raid{
  if(!Number.isSafeInteger(config.seed)||!Number.isInteger(config.limit)||config.limit<1||
    !['spar','ace','elite'].includes(config.boss)||!Array.isArray(config.team)||
    config.team.length<1||config.team.length>3)throw Error('无效的编队或时限')
  if(config.rivals!==undefined&&(!since(config.rules,11)||config.boss!=='spar'||!Array.isArray(config.rivals)||config.rivals.length<1||config.rivals.length>3))throw Error('无效的普通战编队')
  const normalise=(k:RaidConfig['team'][number])=>{
    const pack=parsePack(k.pack??'MMMMSSLB')
    if(!jetIds.includes(k.jet)||!isPrimary(k.gun)||!pack)throw Error('飞行编队装备无效')
    return {...k,pack}
  }
  const team=config.team.map(normalise),rivals=config.rivals?.map(normalise)
  const map=battleMap(config)
  const settings={...config,team,...(rivals?{rivals}:{}),...(since(config.rules,13)&&rivals?{map}:{})}
  const red=rivals?.[0]??aceKit(settings)
  const start=(i:number,enemy=red)=>practiceStep.create(false,config.seed,{physics:'realistic',map,blue:team[i],red:enemy})
  const [lead,boss]=start(0).p,p=[boss,lead]
  // Five seconds of level flight at each seat's own initial speed.
  // Include the public city roof volume: bare-earth height misses towers.
  function clearLane(a:typeof lead){
    for(let k=0;k<=5*HZ;k++){
      const x=a.x+a.vx*k/HZ,z=a.z+a.vz*k/HZ
      const floor=Math.max(ground(x,z,map),map==='city'?roof(x,z,12):0)
      a.y=Math.max(a.y,floor+150)
      while(a.y<4000&&obstacle(x,a.y,z,map))a.y+=20
      if(a.y>=4000)throw Error('编队进场航线受阻')
    }
  }
  function formWing(captain:typeof lead,wing:typeof lead[]){
    const plan=captain===lead?config.entry:config.redEntry
    if(config.rules==='R15C'){
      arrival(captain,wing,config.seed,captain===lead)
      if(plan==='left'||plan==='right'||plan==='mask'){
        splitEntry(captain,wing,plan,clearLane);p.push(...wing);return
      }
    }
    if(tactical(config.rules)&&plan!=='left'&&plan!=='right'&&plan!=='mask'&&wing.length&&plan&&plan!=='cruise'){
      enterFlight(captain,wing,config.seed,clearLane,plan)
      p.push(...wing)
      return
    }
    clearLane(captain)
    if(!wing.length)return
    // Test whole formations, never splice independently chosen lanes.
    // Lateral and trailing distances in metres. Narrow valleys favour
    // staggered pairs or an echelon beside the open side of a wall.
    const patterns=[
      [-550,240,550,240],[-300,240,300,240],[-165,240,165,240],
      [-95,170,95,330],[-150,175,-310,325],[150,175,310,325],
      [-50,155,-225,230],[50,155,225,230]
    ]
    const sn=Math.sin(captain.yaw),cs=Math.cos(captain.yaw)
    let best=Infinity,chosen:typeof wing=[]
    for(const layout of patterns){
      const trial=wing.map((a,i)=>{
        const side=layout[i*2],back=layout[i*2+1]
        const slot={...a,x:captain.x+(side*cs+back*sn),z:captain.z+(-side*sn+back*cs),
          y:map==='coast'?a.y+(i===0?130:-130):captain.y}
        clearLane(slot)
        return slot
      })
      // Preserve the open sea approach. Else accept a wide formation
      // within 20 m of the leader. If none fits, minimise the worst
      // climb without moving the leader or reading opposing positions.
      const rise=Math.max(...trial.map(a=>a.y-captain.y))
      if(rise<best){chosen=trial;best=rise}
      if(map==='coast'||best<=20)break
    }
    p.push(...chosen)
  }
  const addWing=(a:typeof lead,i:number)=>{
    const side=i===1?-1:1
    const sn=Math.sin(a.yaw),cs=Math.cos(a.yaw)
    a.x+=side*550*cs+240*sn;a.z+=-side*550*sn+240*cs;a.y-=side*130
    // Original starts guarantee room along the leader's course only.
    // Inspect the first three seconds of every additional lane.
    for(let k=0;k<=3*HZ;k++){
      const x=a.x+a.vx*k/HZ,z=a.z+a.vz*k/HZ
      a.y=Math.max(a.y,ground(x,z,a.map)+150)
      while(a.y<4000&&obstacle(x,a.y,z,a.map))a.y+=20
      if(a.y>=4000)throw Error('编队进场航线受阻')
    }
    p.push(a)
  }
  if(since(config.rules,13)&&rivals){
    formWing(lead,team.slice(1).map((_,i)=>start(i+1).p[0]))
    formWing(boss,rivals!.slice(1).map(r=>start(0,r).p[1]))
  }else{
    for(let i=1;i<team.length;i++)addWing(start(i).p[0],i)
    if(rivals)for(let i=1;i<rivals.length;i++)addWing(start(0,rivals[i]).p[1],i)
  }
  const s:World={config:settings,p,tick:0,projectiles:[],contacts:[],events:[],
    target:p.map((_,i)=>i?0:1),winner:null,reason:'',order:'attack',
    actions:p.map(()=>({})),damage:p.map(()=>0),friendly:p.map(()=>0),
    ...(since(settings.rules,14)?{requests:p.map(()=>undefined)}:{}),
    ...(since(settings.rules,10)?{comms:p.map(()=>undefined)}:{}),
    switchAfter:0,tracks:p.map(()=>({sight:null,clarity:1,clouded:false}))}
  if(since(settings.rules,11))for(const a of s.p)a.inertial=true
  if(rivals&&since(settings.rules,15))for(const a of s.p)a.battle15=true
  if(rivals&&tactical(settings.rules))for(const a of s.p)a.tactical15=true
  if(rivals)linkTeam(s)
  else{initMission(s);fitAce(s)}
  updateTracks(s)
  return s
}

function command(s:World,overrides:(RaidInput|undefined)[]){
  if(s.network){
    // Decide against a shared pre-command frame. Each line has its own
    // history and each pilot a private lock. Neither team goes first.
    const decision=s.tick%BRAIN===0
    s.actions=s.p.map((a,i)=>!a.life?{}:overrides[i]!==undefined?{...overrides[i]}:
      decision?automatic(s,i):s.actions[i])
    for(let i=0;i<s.p.length;i++){
      if(!s.p[i].life)continue
      const cmd=s.actions[i]
      formationOrder(s,i,cmd)
      if(decision||cmd.targetId!==undefined||!s.p[s.target[i]].life)switchContact(s,i,cmd.targetId)
    }
  }else{
  const lead=s.requests?captain14(s,1):1
  const order=lead>=0&&s.p[lead].life&&overrides[lead]?.order
  if(order&&order!==s.order&&(order==='split'||order==='attack'||order==='cover')){
    s.order=order
    s.events.push({tick:s.tick+1,type:'order',actor:lead,target:0,detail:order})
  }
  // Target selection is simulation state, including when the replay supplies
  // all four input streams. An early kill must interrupt the old command.
  const decision=s.tick%BRAIN===0
  if(decision&&since(s.config.rules,9))watchSix(s)
  const changed=(decision||!s.p[s.target[0]].life)&&chooseTarget(s)
  if(decision&&since(s.config.rules,5))evaluateRun(s)
  s.actions=s.p.map((a,i)=>{
    if(!a.life)return {}
    const c=overrides[i]
    if(c!==undefined)return {...c}
    return decision||i===0&&changed?automatic(s,i):s.actions[i]
  })
  }
  if(s.requests&&s.tick%BRAIN===0)transmit14(s)
  if(since(s.config.rules,10)){
    const comms=s.comms??=s.p.map(()=>undefined)
    for(let i=s.network?0:1;i<s.p.length;i++){
      const r=s.actions[i]?.radio,prev=comms[i],fresh=!!s.p[i].inertial
      if(!s.p[i].life||!r){
        if(fresh&&prev&&(!s.p[i].life||s.tick+1-(prev.sentAt??prev.tick)>=120))comms[i]=undefined
        continue
      }
      // A pilot transmits once per decision. A held input is not a new packet.
      if(fresh&&s.tick%BRAIN!==0)continue
      const changedMsg=!prev||prev.intent!==r.intent||prev.focus!==r.focus||prev.tag!==r.tag
      const urgentRepeat=!!prev&&s.tick+1-prev.tick>=90&&(r.intent==='evade'||r.intent==='bait'||r.intent==='vent'||r.intent==='module')
      if(changedMsg||urgentRepeat){
        comms[i]={...r,tick:s.tick+1,...(fresh?{sentAt:s.tick+1}:{})}
        s.events.push({tick:s.tick+1,type:'radio',actor:i,target:0,weapon:r.intent,detail:formatRadioLine(r)})
      }else if(prev){
        comms[i]={
          intent:prev.intent,
          ...(prev.focus?{focus:prev.focus}:{}),
          ...(prev.tag?{tag:prev.tag}:{}),
          ...(r.data?{data:r.data}:{}),
          tick:prev.tick,...(fresh?{sentAt:s.tick+1}:{})
        }
      }
    }
  }
}

function movement(s:World,active:number[]){
  const p=s.p,close:[number,number,NonNullable<ReturnType<typeof nearPair>>][]=[]
  for(const i of active)for(const j of active)if(i<j){
    const pair=nearPair(p[i],p[j])
    if(pair)close.push([i,j,pair])
  }
  for(const i of active){
    const a=p[i],cmd=s.actions[i]
    setStores(a,cmd)
    const stunned=!i&&since(s.config.rules,10)&&(a.moduleStun??0)>0
    if(!i)beforeAce(s,cmd)
    const flightCmd=stunned?{...cmd,
      ...(cmd.right!==undefined?{right:cmd.right*.45}:{}),
      ...(cmd.up!==undefined?{up:cmd.up*.45}:{}),
      ...(cmd.cursorX!==undefined?{cursorX:cmd.cursorX*.45}:{}),
      ...(cmd.cursorY!==undefined?{cursorY:cmd.cursorY*.45}:{})}:cmd
    fly(a,flightCmd,false)
    if(!i)afterAce(s)
  }
  for(const [i,j,prior] of close)if(separate(p[i],p[j],prior,s.tick)){
    checkGround(p[i],false);checkGround(p[j],false)
  }
  for(const i of active){
    const a=p[i]
    if(!a.life){
      s.events.push({type:'crash',tick:s.tick,actor:i,target:i,detail:a.crashed?'触地':'相撞'})
      continue
    }
    const stock=a.flares
    deploy(a,s.actions[i])
    if(a.flares<stock){
      s.events.push({type:'flare',tick:s.tick,actor:i,target:i})
      if(a.tactical15||since(s.config.rules,10)&&i===0&&a.relic){
        let bestTime=Infinity,dir:[number,number,number]|undefined
        for(const q of s.projectiles){
          if(q.kind!=='chaser'||q.target!==i||q.passed)continue
          const dx=q.x-a.x,dy=q.y-a.y,dz=q.z-a.z,dist=Math.hypot(dx,dy,dz)
          const eta=dist/Math.max(1,q.pace)
          if(dist>1&&eta<bestTime){bestTime=eta;dir=[dx/dist,dy/dist,dz/dist]}
        }
        if(!dir){
          const back=ahead(a).negate()
          dir=[back.x,back.y,back.z]
        }
        a.flareDir=dir
      }
    }
  }
}

function finish(s:World){
  const result=s.network?teamResult(s,s.tick>=s.config.limit):outcome(s,s.tick>=s.config.limit)
  if(!result)return
  s.winner=result.winner;s.reason=result.reason
  s.events.push({tick:s.tick,type:'end',actor:0,target:0,detail:s.reason})
}

// Authoritative 60 Hz world. No camera, animation frame or wall clock enters
// the simulation. An explicit override replaces a pilot's input for this step.
export function stepRaid(state:Raid,overrides:(RaidInput|undefined)[]=[]):void{
  if(state.winner!==null)return
  const s=state as World
  s.events=[];s.contacts=[]
  transition(s)
  command(s,overrides)
  s.tick++
  const active:number[]=[]
  for(let i=0;i<s.p.length;i++)if(s.p[i].life)active.push(i)
  const before=s.projectiles.length?s.p.map(capturePose):[]
  movement(s,active)
  updateTracks(s)
  combat(s,active,before)
  if(s.requests&&active.some(i=>!s.p[i].life))transfer14(s,active)
  // Never leave a pilot observing a dead target for its next decision.
  if(s.network)for(const i of active)if(!s.p[s.target[i]].life)switchContact(s,i,undefined,s.tick)
  if(s.tick%BRAIN===0&&s.tick>=30*HZ){
    const p=s.p.filter(a=>a.life>0)
    if(p.length)finishBreak({tick:s.tick,p})
  }
  finish(s)
  channel(s)
}

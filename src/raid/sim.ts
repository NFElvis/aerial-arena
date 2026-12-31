import {since} from './rules.ts'
import {checkGround,deploy,finishBreak,fly} from 'arena:e8'
import {BRAIN,HZ} from '../contestRules.ts'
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
export {senseRaid} from './physicsPilot.ts'

export function createRaid(config:RaidConfig):Raid{
  if(!Number.isSafeInteger(config.seed)||!Number.isInteger(config.limit)||config.limit<1||
    !['spar','ace','elite'].includes(config.boss)||!Array.isArray(config.team)||
    config.team.length<1||config.team.length>3)throw Error('无效的编队或时限')
  const team=config.team.map(k=>{
    const pack=parsePack(k.pack??'MMMMSSLB')
    if(!jetIds.includes(k.jet)||!isPrimary(k.gun)||!pack)throw Error('飞行编队装备无效')
    return {...k,pack}
  })
  const settings={...config,team}
  const red=aceKit(settings)
  const start=(i:number)=>practiceStep.create(false,config.seed,{physics:'realistic',map:'coast',blue:team[i],red})
  const [lead,boss]=start(0).p,p=[boss,lead]
  for(let i=1;i<team.length;i++){
    const a=start(i).p[0],side=i===1?-1:1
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
  const s:World={config:settings,p,tick:0,projectiles:[],contacts:[],events:[],
    target:p.map((_,i)=>i?0:1),winner:null,reason:'',order:'attack',
    actions:p.map(()=>({})),damage:p.map(()=>0),friendly:p.map(()=>0),
    switchAfter:0,tracks:p.map(()=>({sight:null,clarity:1,clouded:false}))}
  initMission(s)
  fitAce(s)
  updateTracks(s)
  return s
}

function command(s:World,overrides:(RaidInput|undefined)[]){
  const order=s.p[1].life&&overrides[1]?.order
  if(order&&order!==s.order&&(order==='split'||order==='attack'||order==='cover')){
    s.order=order
    s.events.push({tick:s.tick+1,type:'order',actor:1,target:0,detail:order})
  }
  // Target selection is simulation state, including when the replay supplies
  // all four input streams. An early kill must interrupt the old command.
  const decision=s.tick%BRAIN===0
  if(decision&&s.config.rules==='R9')watchSix(s)
  const changed=(decision||!s.p[s.target[0]].life)&&chooseTarget(s)
  if(decision&&since(s.config.rules,5))evaluateRun(s)
  s.actions=s.p.map((a,i)=>{
    if(!a.life)return {}
    const c=overrides[i]
    if(c!==undefined)return {...c}
    return decision||i===0&&changed?automatic(s,i):s.actions[i]
  })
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
    if(!i)beforeAce(s,cmd)
    fly(a,cmd,false)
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
    if(a.flares<stock)s.events.push({type:'flare',tick:s.tick,actor:i,target:i})
  }
}

function finish(s:World){
  const result=outcome(s,s.tick>=s.config.limit)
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
  if(s.tick%BRAIN===0&&s.tick>=30*HZ){
    const p=s.p.filter(a=>a.life>0)
    if(p.length)finishBreak({tick:s.tick,p})
  }
  finish(s)
  channel(s)
}

import {readFileSync} from 'node:fs'
import {airframes,flightRevision} from '../../../src/airdata.ts'
import {fleet,jetIds} from '../../../src/fleet.ts'
import {anchors} from '../../../src/stage.ts'
import {flapTravel} from '../../../src/flaps.ts'
import {durability,thrustFraction} from '../../../src/damage.ts'
import {HZ,BRAIN,EDGE,CEILING,MAX_DECOYS,DECOY_CD,create,step} from '../../../src/core.ts'
import {loadEnvelope,stallSpeed,maxRollRate} from '../../../src/aero.ts'
import {runs} from '../../../src/inbound.ts'
import {channelWidth} from '../../../src/catalog.ts'
import {horizonWarmup} from '../../../src/stores.ts'
import {decoySpan} from '../../../src/projectiles.ts'
import {rampLength,restBeforeCharge,rapidGap,podPause} from '../../../src/armament.ts'
import {sightRange,memorySeconds} from '../../../src/sight.ts'
import {packed} from '../../../src/payload.ts'
import {start,place} from '../../invite/physics.mjs'
import {sha} from '../../invite/draw.mjs'
import {allowance} from './predict.mjs'
import {notes} from '../materials.mjs'
const json=x=>JSON.stringify(x,null,2)+'\n'
const source=file=>readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r\n','\n')
const selected=('aero airdata rigidBody flaps damage impactResponse hitFeedback core ride flight '+
 'programAction contestRules contestView armament projectiles inbound stage stores payload fleet catalog '+
 'separation planform outerShape sight weather terrain terrainFan pillars regions approaches '+
 'victoria/blocks victoria/ground victoria/sight victoria/data').split(' ')
const between=(s,left,right,replace='')=>{
 const a=s.indexOf(left),b=right?s.indexOf(right,a):s.length
 if(a<0||b<=a)throw Error('请重新检查公开源码范围 '+left)
 return s.slice(0,a)+replace+s.slice(b)
}
function publicCode(file){
 let text=source('../../../src/'+file+'.ts')
 if(file==='core'){
   text=between(text,'export function bot(','const num=')
   text=between(text,'export function assist(','function breakDuration(')
   text=text.replace(/^import .*from '\.\/(?:valley|fleetPilot|combatPilot)\.ts'\n/gm,'')
     .replaceAll('PilotMemory&','').replace(',rotateStores','')
   text=between(text,'export type Pilot=', 'export const skyDist=', 'type Location={x:number,y:number,z:number}\n')
 }
 if(file==='stores')text=between(text,'// Keep each pilot',null)
 if(file==='payload')text=between(text,'// Featured hangar recipes','export const defaultPack')
 if(file==='contestView')text=between(text,'// Sent only to the competition VM',null)
 if(['catalog','payload','fleet'].includes(file))text=text.replace(/note:'([^']*)'/g,"note:''")
 if(/\b(?:classicPilot|valleyPilot|rotateStores|fleetFlight|searchFlight|combatPilot|challengers|pilotProfile|function pilot)\b/.test(text)
   ||[...notes].some(note=>text.includes(note)))throw Error('公开文件存在策略内容 '+file)
 return text
}
const byJet=fn=>Object.fromEntries(jetIds.map(j=>[j,fn(j)]))
function responseTrials(){
 const rows=[]
 for(const jet of jetIds){
   const initial=place(start({seed:57,map:'coast',blue:{jet,pack:'MMMMSSLB',gun:'classic'}}),0,{x:0,y:2000,z:2800,yaw:0,speed:185})
   for(const axis of ['right','up','rudder']){
     const s=structuredClone(initial),a=s.p[0],samples=[]
     s.free=true
     for(let i=0;i<3*BRAIN;i++){
       step(s,[{manual:true,thrust:1,[axis]:i<BRAIN?.5:0},{}])
       samples.push({tick:s.tick,bank:a.bank,pitch:a.pitch,yaw:a.yaw,rollVelocity:a.rollVelocity,
         pitchVelocity:a.pitchVelocity,yawVelocity:a.yawVelocity,normalG:a.normalG})
     }
     rows.push({jet,axis,initialPitch:initial.p[0].pitch,samples})
   }
 }
 return {conditions:{map:'coast',seed:57,pack:'MMMMSSLB',gun:'classic',x:0,y:2000,z:2800,yaw:0,speed:185,
   manual:true,thrust:1,pulse:.5,holdTicks:BRAIN,angle:'rad',rate:'rad/s'},rows}
}
export function openMaterials(files,toolHash){
 const hashes={}
 for(const file of selected){
   const key='reference/'+file+'.ts'
   files[key]=publicCode(file)
   hashes[key]=sha(files[key])
 }
 for(const file of ['api','predict']){
   const key='reference/'+file+'.mjs'
   files[key]=source('./'+file+'.mjs').replaceAll("from '../../../src/","from './")
   hashes[key]=sha(files[key])
 }
 const aircraft=byJet(j=>{
   const {name,code,role,top,drain,charge,response,yaw,distance,tip,trailZ}=fleet[j]
   const body=airframes[j]
   return {name,code,role,...body,wingLoading:body.mass/body.area,top,drain,charge,response,yaw,distance,tip,trailZ}
 })
 files['data/aircraft.json']=json(aircraft)
 const constants=files['reference/aero.ts']
 const get=name=>{
   const m=constants.match(new RegExp('\\b'+name+'=([.0-9]+)'))
   if(!m)throw Error('找不到物理常数 '+name)
   return Number(m[1])
 }
 const aero=Object.fromEntries(['g','liftSlope','liftAtZero','incidenceGain','yawDamping','rudderRate','sideSlope'].map(k=>[k,get(k)]))
 const reference=byJet(jet=>{
   const a=create(true,0,{map:'coast',physics:'realistic',blue:packed({jet,gun:'classic',missile:'standard'},'MMMMSSLB')}).p[0]
   a.y=2000;a.speed=185
   return {maxRollRadS:maxRollRate(a,true),stallSpeed:stallSpeed(a),...loadEnvelope(a)}
 })
 files['data/flight-model.json']=json({flightRevision,HZ,BRAIN,substeps:2,EDGE,CEILING,sightRange,memorySeconds,
    aircraft,aero,durability,stations:byJet(anchors),units:{mass:'kg',area:'m²',inertia:'kg m²',moments:'N m',axes:'roll, pitch, yaw',
      thrust:'N',boostThrust:'N',top:'m/s',wingLoading:'kg/m²',angles:'rad',angularRates:'rad/s',time:'s'},
    flapBySpeed:[145,185,245].map(speed=>({speed,limit:flapTravel(speed)})),
    engineWear:[0,.25,.5,.75,1].map(damage=>({damage,fraction:thrustFraction(damage)})),
    cleanAt2000m185mps:reference,sourceHashes:hashes})
 const weapon=JSON.parse(files['data/weapons.json'])
 for(const [id,data]of Object.entries(weapon.secondary)){
   const {turn,wind,hold}=runs[id]
   Object.assign(data,{turn,wind,hold,channelRad:channelWidth(id)})
 }
 Object.assign(weapon,{rampLength,restBeforeCharge,rapidGap,podPause,horizonWarmup,
   baseFlares:MAX_DECOYS,decoyCooldownTicks:DECOY_CD,decoySpanSeconds:decoySpan})
 files['data/weapons.json']=json(weapon)
 files['data/response.json']=json(responseTrials())
 files['data/tools.json']=json({division:'A',version:6,allowance,toolHash})
 files['PHYSICS.md']=source('../kit/PHYSICS.md')
 files['EXPERIMENTS.md']+='\n'+source('../kit/LAB.md')
 files['RULES.md']=files['RULES.md'].replace('预测工具只在开发环境可用。','完整的 physics.cjs 只能在开发时使用。比赛中允许直接调用 AA，执行预算和预测额度同时生效，详见 PHYSICS.md。')
   .replace('公开全场首轮回放，包括其他人的对战与动作。','只有本人参与的首轮对局提供回放。')
   +'\n## 06.4 开放工具赛 · A 类\n\n所有席位都可阅读 reference/、数据和实验笔记，允许自行实现计算。主办方提供的 AA 和运行环境不占交卷字数。禁止获取其他选手和陪练源码。正式计算始终使用主办人封存的版本。\n'
}

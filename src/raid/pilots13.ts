import {teams14,diversity15,balance15,wargame15} from '../missionHost.ts'
import {wingman14} from './wingman14.ts'
import {crew,isOpponent,opponents} from '../challengers.ts'
import {trainingPilot,trainingKit} from '../training.ts'
import {practicePilot} from '../e8/session.ts'
import type {Kit} from '../catalog.ts'
import type {RaidInput,RaidSense} from './types.ts'
import {ahead} from '../core.ts'

const academy={
  evade:['雏燕','机动规避，不还击'],
  guns:['游隼','主炮点射'],
  armed:['夜枭','全装对抗']
}
export function preset(id?:string){
  if(diversity15&&id==='pass15c')return {name:'掠阵',description:'高速穿插 · 拖带接应与二次切入'}
  if(balance15&&id==='hook15b')return {name:'回钩',description:'双机分工 · 诱敌与接应'}
  if(balance15&&id==='ridge15b')return {name:'越岭',description:'高低分进 · 借地形切入'}
  if(wargame15&&id==='brace15')return {name:'疾矢·侧切',description:'侧向切入，低速抢内圈 · 推荐飞萤'}
  if(wargame15&&id==='press15')return {name:'疾矢·追射',description:'近距追射，压迫尾后 · 推荐逆翎'}
  if(teams14&&id==='wing14')return {name:'雁阵',description:'编队范例 · 交叉接应、集火与诱敌'}
  if(isOpponent(id))return {name:crew[id].callsign,description:crew[id].signature+' · '+crew[id].move}
  if(id&&Object.hasOwn(academy,id)){
    const [name,description]=academy[id as keyof typeof academy]
    return {name,description}
  }
}
export function pilotPicker(){
  return '<div class="pilot13"><button data-mode="preset"><b>飞行员</b></button><select id="pilotList13" aria-label="选择飞行员">'+
    (teams14?'<optgroup label="编队范例">'+(diversity15?'<option value="pass15c">掠阵</option>':'')+'<option value="wing14">雁阵</option>'+(balance15?'<option value="hook15b">回钩</option><option value="ridge15b">越岭</option>':'')+(wargame15?'<option value="brace15">疾矢·侧切</option><option value="press15">疾矢·追射</option>':'')+'</optgroup>':'')+
    '<optgroup label="训练对手">'+Object.entries(academy).map(([id,[name,info]])=>'<option value="'+id+'">'+name+'　'+info+'</option>').join('')+
    '</optgroup><optgroup label="特邀飞行员">'+opponents.map(id=>'<option value="'+id+'">'+crew[id].callsign+'　'+crew[id].signature+'</option>').join('')+
    '</optgroup></select><span id="pilotInfo13"></span></div>'
}
export function practiceKit(k:Kit,id?:string){
  return id==='evade'||id==='guns'?trainingKit(k,id==='evade'?'rookie':'hunter'):k
}
export function practiceCommand(v:RaidSense,id:string,limit:number):RaidInput{
  return trainingPilot(v,id==='evade'?'rookie':id==='guns'?'hunter':'ace',(obs,skill)=>practicePilot(obs,skill,limit))
}
// Match the old pilots to allied airspace using only their public observation.
// Do not alter player input or external competitors' decisions.
export function withTeam(v:RaidSense,input:RaidInput):RaidInput{
  if(!v.allies.length)return input
  const a=v.self,axis=ahead(a)
  const cmd={...input}
  for(const b of v.allies){
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
    const along=axis.x*x+axis.y*y+axis.z*z
    if(along>0&&along<Math.min(v.target.range||1200,1800)&&x*x+y*y+z*z-along*along<(26+.046*along)**2){
      cmd.fire=cmd.missile=cmd.pod=false
    }
    // Separate vertically on a converging crossing only with room to dive.
    const u=b.vx-a.vx,w=b.vy-a.vy,q=b.vz-a.vz
    const t=-(x*u+y*w+z*q)/Math.max(1,u*u+w*w+q*q)
    if(t>0&&t<1.45&&Math.hypot(x+t*u,y+t*w,z+t*q)<47){
      const high=v.clearance>370&&a.y-v.terrainAhead>330&&!v.obstacleAhead
      return {thrust:1,up:high&&b.id<v.id?-.54:.94,right:0,flare:cmd.flare,radio:{intent:'evade',tag:'交叉脱离'}}
    }
  }
  if(v.visible&&v.target.range<1600)cmd.radio={intent:'engage',data:[v.targetId],tag:'接敌'}
  return v.leaderId?wingman14(v,cmd,'guest'):cmd
}

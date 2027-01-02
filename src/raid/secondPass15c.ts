import {aimRequest} from '../aero.ts'
import {clamp,skyDist} from '../core.ts'
import type {RaidInput,RaidSense} from './types.ts'

export type SecondPass={start?:number,until:number,ready:number,heading:number}
// Only the built-in autopilot. Independent pilot decisions and human input
// never pass through this planner. A break is cancelled on lost mutual sight.
export function secondPass(v:RaidSense,base:RaidInput,state:SecondPass):RaidInput{
 const a=v.self,b=v.allies.find(m=>m.id===v.leaderId),t=v.time,r=v.target
 const mate=v.allyStates?.find(o=>o.id===b?.id)
 const release=()=>{state.until=0;state.start=undefined;return base}
 if(!b||!mate?.visible||mate.targetId!==v.targetId||!v.visible||v.enemies?.length!==1||
    v.id===v.leaderId||v.allies.some(p=>p.id>v.id)||v.requests?.length||v.order!=='attack')return release()
 if(a.stalled||a.lowAssist||a.returnTurn||a.returnDive||v.obstacleAhead||(v.incomingTime??9)<2.5||
    v.edge<1450||a.y>3500||v.clearance<360||a.y+Math.min(a.vy*2,0)-v.terrainAhead<300||
    (v.terrainFan?.center.eta??10)<3.6||skyDist(a,b)<236||a.speed<125)return release()
 if(r.range>1480||r.range<260||skyDist(b,v.other)>1450)return release()
 state.start??=t
 if(base.fire||base.missile||base.pod&&Math.abs(r.right)<.2)return release()
 if(t>=state.ready&&t-state.start>=4.8&&Math.abs(r.right)>.5&&Math.abs(r.up)<.56&&a.boost>6){
   state.until=t+3.2;state.ready=t+15;state.heading=a.yaw
 }
 if(state.until<=t)return base
 const climbing=state.until-t>1.15
 const side=climbing?Math.atan2(Math.sin(a.yaw-state.heading),Math.cos(a.yaw-state.heading)):r.right
 const up=climbing?.49-a.pitch:Math.max(-.29,r.up+.09)
 const sector=side<-.15?v.terrainFan?.left:side>.15?v.terrainFan?.right:v.terrainFan?.center
 if(sector&&((sector.eta??10)<3.4||sector.near+205>a.y))return release()
 return {...aimRequest(a,clamp(side),clamp(up),true),thrust:1,boost:true,flare:base.flare,
    radio:{intent:'flank',tag:'二次切入',data:[v.targetId]}}
}

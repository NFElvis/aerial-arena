// Compatibility for a live 06.5 director started before it knew about
// signed service interruptions. Advance a sealed, compensated local seat
// only after its own signed halftime envelope has arrived. Never begin it.
import {existsSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {Station} from '../duet/station.mjs'
import {inRoot,need,readJSON} from '../duet/files.mjs'
import {applyGrant} from '../duet/service-window.mjs'
import {envelope} from '../duet/cup-policy.mjs'
import {readPlan,eventAt,verifySeat,checkReturn,observe} from './meet.mjs'
import {authorizedService} from './service.mjs'
import {clean} from './events.mjs'

export function stageUnstartedFinal(station,first,verifyIdle){
  const prior=station.current
  need(station.phase==='first'&&prior.closed&&prior.serviceGrant&&prior.serviceGrant===first.serviceGrant&&
    prior.receipt?.hash===first.receipt.hash&&prior.start===first.start&&prior.closed===first.closed&&
    !station.state.final.start&&!station.state.final.closed,'首轮收据、补时证明或阶段不符')
  applyGrant(station,prior.serviceGrant)
  // Use the same operation as the issued host's "2" command. enable() calls
  // loadMid before saving; it neither extracts files nor starts a clock.
  const save=station.save.bind(station)
  station.save=()=>{verifyIdle();save()}
  try{station.enable('final')}finally{station.save=save}
  need(station.phase==='final'&&station.current.start===null&&station.current.deadline===null,'不可提前开钟')
}
export async function prepareCompensated(name){
  const {meet,plan}=await readPlan(name)
  const ids=meet.seats.filter(id=>authorizedService({id,meet,plan,player:plan.players[id]}))
  need(ids.length>0,'没有需要准备的补时席')
  const pending=new Set(ids)
  const stopped=()=>existsSync(join(meet.home,'stop.request'))||existsSync(join(meet.home,'stop-mid-ready.request'))
  for(;;){
    if(stopped())return
    const state=eventAt(meet.dir)
    if(state.locked.final)return
    if(!state.reports.first||!state.locked.first){await delay(4000);continue}
    for(const id of pending){
      const seat=meet.seat(id)
      const inbox=inRoot(seat,'Inbox/'+envelope(id))
      const info=observe(meet,id)
      if(info.phase!=='first'||!info.first?.serviceGrant){pending.delete(id);continue}
      if(!existsSync(inbox))continue
      const live=inRoot(seat,'Work/relay/live')
      const idle=()=>{
        need(!stopped()&&(!existsSync(live)||Date.now()-statSync(live).mtimeMs>12000),'本席裁判活动中，禁止并发操作')
        const saved=observe(meet,id)
        need(saved.phase==='first'&&saved.first.closed===info.first.closed&&saved.last===info.last,'本席状态已变化')
      }
      idle()
      verifySeat(meet,id)
      const v=checkReturn(meet,id,'first')
      need(v?.receipt?.hash===state.locked.first[id]?.hash&&v.serviceGrant,'交卷与已锁定首版不符')
      const config=readJSON(inRoot(seat,'Judge/station.json'))
      const station=new Station({dir:seat,config,run:()=>{throw Error('禁止运行选手或练习')}})
      stageUnstartedFinal(station,v,idle)
      console.log(id+' 席 · 中场文件已按原裁判接口核验。未开钟、未解包。')
      pending.delete(id)
    }
    if(!pending.size)return
    await delay(500)
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  prepareCompensated(process.argv[2]).catch(e=>{console.error(clean(e.message,150));process.exitCode=1})
}
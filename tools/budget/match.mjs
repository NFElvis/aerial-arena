import {compile,PilotTimeout} from '../../src/brain.ts'
import {create,step,sense,bot,BRAIN} from '../../src/core.ts'
import {matchSetup} from '../../src/catalog.ts'

export const seed=10,setup=matchSetup(new URLSearchParams({map:'pillars',physics:'realistic'}))

// Node 和静音浏览器共用同一个入口。计时包含接口开销，不含感知、对手和模拟。
export async function match(source,competition){
  const s=create(false,seed,setup),counts=[],callMs=[]
  let p,load,loadMs,event=null,actions
  const start=performance.now()
  try{
    p=await compile(source,{competition})
    loadMs=performance.now()-start
    load=p.usage().load
    while(s.winner===null){
      if(s.tick%BRAIN===0){
        const view=sense(s,0),before=performance.now()
        let action
        try{action=p.tick(view)}
        finally{
          callMs.push(performance.now()-before)
          counts.push(p.usage().tick)
        }
        actions=[action,bot(sense(s,1),'hunter')]
      }
      step(s,actions)
    }
  }catch(e){
    if(!(e instanceof PilotTimeout))throw e
    event=e.event
    if(!p){
      loadMs=performance.now()-start
      load=event.interrupts
    }
    // 只记录中止原因，不替裁判写入胜负。
  }finally{p?.dispose()}
  return {load,counts,frame:s.tick,winner:s.winner,reason:s.reason,event,loadMs,callMs}
}

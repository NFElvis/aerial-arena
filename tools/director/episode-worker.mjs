// Only the verified tournament bundle runs submitted programs, in its own interpreter.
import {parentPort,workerData} from 'node:worker_threads'
import {createRequire} from 'node:module'
import {gameReport} from '../invite/review.mjs'
import {recoverHostAbort} from '../duet/concurrency.mjs'
const {runContest}=createRequire(import.meta.url)(workerData.judge)
parentPort.on('message',async ({pair,game,training})=>{
  try{
    let retries=0
    const result=await recoverHostAbort(async()=>{
      const report=training?gameReport(game,{training:true,detail:false}):null
      const d=await runContest(pair,game.map,game.draw,report?{frame:report.frame}:{})
      if(report)return report.finish(d).summary
      const {life,tick,reason,points,winner,verdict}=d.score
      return {life,tick,reason,points,winner,verdict,contact:d.contact,faults:d.failures.map(e=>e.seat)}
    },()=>retries++)
    parentPort.postMessage({result,retries})
  }catch(e){parentPort.postMessage({error:String(e.message).slice(0,200)})}
})

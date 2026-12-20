import {parentPort,workerData} from 'node:worker_threads'
import {checkPilot,train} from '../invite/practice.mjs'
import {selftest} from './driving.mjs'
// This exact bundle also runs on the organiser machine. Only a practice
// worker owns coaches. In host mode the exports have no mailbox listeners.
export {recordContest} from '../../src/sortie.ts'
export {programSeat,runContest} from '../../src/contest.ts'
export {checkPilot,train,selftest}
if(workerData?.coaches){
globalThis.__aaOpponents=workerData.coaches
const beat=()=>parentPort.postMessage({beat:true})
parentPort.on('message',async item=>{
  try{
    const data=item.op==='practice'?await train(item.payload,beat):
      item.op==='selftest'?await selftest(item.payload,beat):await checkPilot(item.payload.file)
    parentPort.postMessage({data})
  }catch{
    // No exception text from another seat is returned.
    parentPort.postMessage({error:'裁判未完成本次核验，请再次运行，未计入练习。'})
  }
})
}

import {parentPort,workerData} from 'node:worker_threads'
import {checkPilot,train} from '../invite/practice.mjs'
import {selftest} from './driving.mjs'
// The four available coaches are supplied only in the private judge process.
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

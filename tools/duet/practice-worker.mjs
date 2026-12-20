import {parentPort,workerData} from 'node:worker_threads'
import {target} from './roster.mjs'
import {fieldCheck} from './field-check.mjs'
import {checkPilot as qualify,train as play} from '../invite/practice.mjs'
import {selftest} from './driving.mjs'
// This exact bundle also runs on the organiser machine. Only a practice
// worker owns coaches. In host mode the exports have no mailbox listeners.
export {recordContest} from '../../src/sortie.ts'
export {programSeat,runContest} from '../../src/contest.ts'
export {selftest}
export async function checkPilot(file,inspect=false){
  const report=await qualify(file)
  if(inspect===true&&report.step!=='file')report.fields=await fieldCheck(file)
  return report
}
export function train(payload,beat){
  const args={vs:target,...payload.args}
  return play({...payload,args},beat,workerData?.coaches??{})
}
if(workerData?.coaches){
const beat=()=>parentPort.postMessage({beat:true})
parentPort.on('message',async item=>{
  try{
    const data=item.op==='practice'?await train(item.payload,beat):
      item.op==='selftest'?await selftest(item.payload,beat):await checkPilot(item.payload.file,item.payload.inspect)
    parentPort.postMessage({data})
  }catch{
    // No exception text from another seat is returned.
    parentPort.postMessage({error:'裁判未完成本次核验，请再次运行，未计入练习。'})
  }
})
}

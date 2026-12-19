import {parentPort} from 'node:worker_threads'
import {checkPilot,train} from './practice.mjs'
import {register} from '../../src/contest.ts'
import {recordContest,encodeSortie} from '../../src/sortie.ts'
import {analyse,publicTape} from './review.mjs'
const beat=()=>parentPort.postMessage({beat:true})
async function official({game,files,namespace,judge}){
  const pair=await Promise.all(files.map(file=>register(file)))
  const record=await recordContest(pair,game.map,game.draw,judge,beat)
  const {summary,events}=analyse(record,game)
  const anonymous=await publicTape(record,game,namespace,judge)
  return {summary,events,anonymous,original:await encodeSortie(record)}
}
parentPort.on('message',async job=>{
  try{
    const data=job.kind==='contest'?await official(job):job.kind==='practice'?await train(job,beat):await checkPilot(job.file)
    parentPort.postMessage({data})
  }catch(e){parentPort.postMessage({error:String(e?.message??e).slice(0,280)})}
})

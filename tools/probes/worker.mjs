import {parentPort,workerData} from 'node:worker_threads'
import {play} from './matches.mjs'

parentPort.on('message',async job=>{
  try{
    parentPort.postMessage(await play(job,workerData.scripts,workerData.kit))
  }catch(error){
    parentPort.postMessage({error:error.message,job})
  }
})

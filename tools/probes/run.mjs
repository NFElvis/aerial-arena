import {Worker} from 'node:worker_threads'

export async function run(jobs,scripts,kit,workers){
  const pool=[],rows=new Array(jobs.length)
  let next=0,done=0
  try{
    await Promise.all(Array.from({length:Math.min(workers,jobs.length)},()=>new Promise((resolve,reject)=>{
      const worker=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:{scripts,kit},execArgv:[]})
      pool.push(worker)
      let index
      function assign(){
        index=next++
        if(index<jobs.length)worker.postMessage(jobs[index])
        else resolve()
      }
      worker.on('error',reject)
      worker.on('message',row=>{
        if(row.error)return reject(Error(JSON.stringify(row)))
        rows[index]=row
        if(++done%300===0)console.error(done+'/'+jobs.length)
        assign()
      })
      assign()
    })))
    return rows
  }finally{
    await Promise.all(pool.map(worker=>worker.terminate()))
  }
}

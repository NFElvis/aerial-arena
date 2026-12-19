import {Worker} from 'node:worker_threads'
// A pilot timeout is scored only by the frozen judge. A worker outage is
// infrastructure: the organiser retries the same draw, never invents a loss.
export class Lane{
  constructor(timeout=45000){this.timeout=timeout}
  run(job){
    if(this.busy)throw Error('此工作线程仍在运行')
    this.busy=true
    const w=this.worker??=new Worker(new URL('./worker.mjs',import.meta.url),{
      execArgv:process.execArgv.filter(a=>a==='--experimental-strip-types'),
      resourceLimits:{maxOldGenerationSizeMb:384,stackSizeMb:5}})
    return new Promise((resolve,reject)=>{
      const finish=()=>{
        clearTimeout(timer)
        w.off('error',fail);w.off('exit',died);w.off('message',message)
        this.busy=false
      }
      const fail=e=>{finish();this.close();reject(e)}
      const died=()=>fail(Error('裁判线程离线'))
      const timer=setTimeout(()=>fail(Error('主办机长时间无响应')),this.timeout)
      const message=m=>{
        if(m.beat){timer.refresh();return}
        if(m.error){fail(Error(m.error));return}
        finish();resolve(m.data)
      }
      w.on('message',message);w.once('error',fail);w.once('exit',died)
      try{w.postMessage(job)}catch(e){fail(e)}
    })
  }
  close(){const w=this.worker;this.worker=undefined;return w?.terminate()}
}
export async function runAlone(job){
  const lane=new Lane()
  try{return await lane.run(job)}finally{await lane.close()}
}

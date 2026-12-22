import {availableParallelism,freemem} from 'node:os'
import {Worker,parentPort} from 'node:worker_threads'

// Keep map caches warm between batches of public, independent trials.
// The official practice queue and pilot interpreter never use this pool.
export function capacity(){
  const memory=process.availableMemory?.()??freemem()
  return Math.max(1,Math.min(24,availableParallelism()-1,Math.floor(memory/(192*1024*1024))))
}

export function serveTask(run){
  parentPort.on('message',task=>{
    try{parentPort.postMessage({data:run(task)})}
    catch(e){parentPort.postMessage({error:String(e?.message||'计算未完成').slice(0,240)})}
  })
}

// Workers take the next available job, while results stay in input order.
// Abort the whole batch on error. Never reuse a worker with a pending reply.
export function taskPool(entry,kind,limit=capacity()){
  if(!Number.isInteger(limit)||limit<1||limit>24)throw Error('线程数应在 1 到 24 之间')
  const workers=[]
  let busy=false,idle
  function close(){
    clearTimeout(idle)
    return Promise.all(workers.splice(0).map(w=>w.terminate()))
  }
  async function run(tasks,group){
    if(busy)throw Error('请等待本批计算完成')
    if(!Array.isArray(tasks))throw Error('请提供任务数组')
    if(!tasks.length)return []
    clearTimeout(idle)
    busy=true
    const results=new Array(tasks.length)
    let aborted=false
    try{
      const count=Math.min(limit,tasks.length)
      // Prefer a warm map. Once it runs out, help the longest queue.
      const groups=new Map()
      for(let i=0;i<tasks.length;i++){
        const key=group(tasks[i])
        if(!groups.has(key))groups.set(key,[])
        groups.get(key).push(i)
      }
      const queues=Array.from(groups.values(),q=>q.reverse())
      while(workers.length<count){
        const w=new Worker(entry,{workerData:{kind},execArgv:[],
          resourceLimits:{maxOldGenerationSizeMb:384,stackSizeMb:5}})
        workers.push(w)
      }
      await Promise.all(workers.slice(0,count).map((w,slot)=>new Promise((resolve,reject)=>{
        let index,queue=queues[slot%queues.length]
        function send(){
          if(!queue.length)for(const q of queues)if(q.length>queue.length)queue=q
          if(aborted||!queue.length){
            w.off('message',receive)
            w.off('error',reject)
            w.off('exit',exit)
            w.unref()
            resolve()
            return
          }
          index=queue.pop()
          try{w.postMessage(tasks[index])}catch(e){reject(e)}
        }
        function exit(){reject(Error('计算线程意外退出'))}
        function receive(msg){
          if(msg.error){reject(Error('第 '+(index+1)+' 条路线。'+msg.error));return}
          results[index]=msg.data
          send()
        }
        w.ref()
        w.on('message',receive)
        w.once('error',reject)
        w.once('exit',exit)
        send()
      })))
      idle=setTimeout(close,90000).unref()
      return results
    }catch(e){
      aborted=true
      await close()
      throw e
    }finally{busy=false}
  }
  return {run,close}
}

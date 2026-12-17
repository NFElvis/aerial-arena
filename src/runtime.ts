import type {Observation, Action} from './core.ts'
declare const WORKER_CODE:string
let script:string
// A fresh Worker owns each QuickJS VM. The main page only sends JSON-compatible match state.
export class Program{
  worker:Worker
  reject?:(e:Error)=>void
  constructor(){
    script??=URL.createObjectURL(new Blob([WORKER_CODE],{type:'text/javascript'}))
    this.worker=new Worker(script)
  }
  request(data:{source?:string,view?:Observation,history?:Observation[]}):Promise<Action>{
    return new Promise((resolve,reject)=>{
      const timer=window.setTimeout(()=>{this.worker.terminate();reject(Error('计算超时，请检查循环和内存使用'))},data.source?8000:1200)
      const finish=()=>{clearTimeout(timer);this.reject=undefined}
      this.reject=(e)=>{finish();reject(e)}
      this.worker.onmessage=e=>{
        finish()
        if(e.data.error)reject(Error(e.data.error))
        else resolve(e.data.result)
      }
      this.worker.onerror=e=>{finish();reject(Error(e.message||'脚本运行环境初始化失败'))}
      this.worker.postMessage(data)
    })
  }
  close(){this.worker.terminate();this.reject?.(Error('已停止'))}
}

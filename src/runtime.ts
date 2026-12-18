import type {Observation, Action} from './core.ts'
import type {Entry} from './contest.ts'
import type {Pair} from './contestRules.ts'
import type {Leg} from './contestSeries.ts'
import type {Judge,Sortie} from './sortie.ts'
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
  request(data:{source?:string,builtIn?:boolean,view?:Observation,history?:Observation[]}):Promise<Action>{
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

// A new worker per official game. Never run a submission or count its
// budget on the rendering thread. User cancellation is not a pilot fault.
export function umpire(players:Pair<Entry>,leg:Leg,judge:Judge,signal:AbortSignal,onProgress:(tick:number)=>void){
  return new Promise<Sortie>((resolve,reject)=>{
    signal.throwIfAborted()
    script??=URL.createObjectURL(new Blob([WORKER_CODE],{type:'text/javascript'}))
    const w=new Worker(script)
    let timer:number
    const stop=()=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      w.terminate()
    }
    const cancel=()=>{stop();reject(signal.reason)}
    const timeout=()=>{stop();reject(Error('裁判进程中止'))}
    const reset=()=>{clearTimeout(timer);timer=window.setTimeout(timeout,30000)}
    signal.addEventListener('abort',cancel,{once:true})
    w.onmessage=e=>{
      if(e.data.tick!==undefined){reset();onProgress(e.data.tick);return}
      stop()
      if(e.data.record)resolve(e.data.record)
      else reject(Error(e.data.error??'未收到有效结果'))
    }
    w.onmessageerror=timeout
    w.onerror=timeout
    reset()
    w.postMessage({contest:{players,leg,judge}})
  })
}

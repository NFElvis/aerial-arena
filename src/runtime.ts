import type {Observation, Action} from './core.ts'
import type {Entry} from './contest.ts'
import type {Pair} from './contestRules.ts'
import type {Leg} from './contestSeries.ts'
import type {CupFilm} from './cupArchive.ts'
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
  request(data:{source?:string,builtIn?:boolean,cupSeed?:number,view?:Observation,history?:Observation[]}):Promise<Action>{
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

// Ordinary trials use one worker per game. Cups reuse only the engine and
// static maps within a single run. runContest still constructs and disposes
// two private QuickJS contexts and meters for every leg.
export function cupUmpires(judge:Judge){
  const idle:Worker[]=[]
  return {
    play:(players:Pair<Entry>,leg:Leg,signal:AbortSignal,progress:(tick:number)=>void)=>
      requestLeg<CupFilm>(players,leg,judge,signal,progress,idle),
    close(){for(const w of idle.splice(0))w.terminate()}
  }
}

// User cancellation is not a pilot fault. Never reuse a timed out, aborted
// or failed worker, even on a retry of the very same draw.
export function umpire(players:Pair<Entry>,leg:Leg,judge:Judge,signal:AbortSignal,onProgress:(tick:number)=>void){
  return requestLeg<Sortie>(players,leg,judge,signal,onProgress)
}
function requestLeg<T extends Sortie|CupFilm>(players:Pair<Entry>,leg:Leg,judge:Judge,signal:AbortSignal,onProgress:(tick:number)=>void,idle?:Worker[]){
  return new Promise<T>((resolve,reject)=>{
    signal.throwIfAborted()
    script??=URL.createObjectURL(new Blob([WORKER_CODE],{type:'text/javascript'}))
    const w=idle?.pop()??new Worker(script)
    let timer:number
    const stop=(completed=false)=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      w.onmessage=w.onmessageerror=w.onerror=null
      if(completed&&idle)idle.push(w)
      else w.terminate()
    }
    const cancel=()=>{stop();reject(signal.reason)}
    const timeout=()=>{stop();reject(Error('裁判进程中止'))}
    const reset=()=>{clearTimeout(timer);timer=window.setTimeout(timeout,30000)}
    signal.addEventListener('abort',cancel,{once:true})
    w.onmessage=e=>{
      if(e.data.tick!==undefined){reset();onProgress(e.data.tick);return}
      stop(!!e.data.record)
      if(e.data.record)resolve(e.data.record)
      else reject(Error(e.data.error??'未收到有效结果'))
    }
    w.onmessageerror=timeout
    w.onerror=timeout
    reset()
    try{w.postMessage({contest:{players,leg,judge,film:!!idle}})}
    catch(e){stop();reject(e)}
  })
}

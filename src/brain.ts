import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {newQuickJSWASMModuleFromVariant} from 'quickjs-emscripten-core'
import type {Action,Observation} from './core.ts'
import {aimRequest} from './aero.ts'
import {specials} from './payload.ts'

const engine=()=>newQuickJSWASMModuleFromVariant((variant as any).default || variant)
const axes=['right','up','thrust','roll','bankKey','rudder']
const commands=[...axes,'bodyAxes','boost','flaps','fire','manual','level','lowAssist','missile','flare','reload','pod']
let modulePromise:ReturnType<typeof engine>|undefined
export async function compile(source:string,options:{competition?:CompetitionBudget}={}) {
  if(source.length>32768) throw new Error('代码最多 32768 个字符')
  const meter=options.competition===undefined?undefined:competitionMeter(options.competition)
  const quick=await (modulePromise??=engine())
  const vm=quick.newContext()
  vm.runtime.setMemoryLimit(8*1024*1024)
  vm.runtime.setMaxStackSize(256*1024)
  let deadline=0
  vm.runtime.setInterruptHandler(meter?.poll??(()=>performance.now()>deadline))
  // Parsing the whole pilot at startup can coincide with a cold WASM
  // compilation. Keep the per-decision budget independent of that one cost.
  function run(src:string,phase:Phase='tick') {
    if(meter)meter.begin(phase)
    else deadline=performance.now()+(phase==='load'?80:14)
    const r=vm.evalCode(src,'pilot.js')
    if(r.error){
      // Dumping a thrown object can itself run guest code (e.g. toJSON).
      const message=vm.dump(r.error)
      r.error.dispose()
      meter?.finish()
      throw new Error(String(message?.message || message || '求值失败').slice(0,150))
    }
    const res=vm.getString(r.value)
    r.value.dispose()
    meter?.finish()
    return res
  }
  try{
    run('"use strict";\n'+source+'\n;if(typeof pilot!=="function")throw Error("需要定义 pilot(view) 函数"); "ok"','load')
  }catch(e){vm.dispose();throw e}
  return {
    ...(meter?{usage:meter.usage}:{}),
    tick(view:Observation):Action{
      const raw=run('JSON.stringify(pilot('+JSON.stringify(view)+'))')
      if(!raw || raw.length>1024||!raw.startsWith('{'))throw Error('pilot 应返回一个操作对象')
      const out=JSON.parse(raw)
      const clean:Record<string,number|boolean>={}
      for(const k of commands){
        if (!(k in out)) continue
        if(axes.includes(k)? !Number.isFinite(out[k]):typeof out[k]!=='boolean')
          throw Error(k+' 的类型不正确')
        clean[k]=out[k]
      }
      const command:Action={...clean}
      // The program supplies the direction itself. No other seat or future
      // frame is consulted. The same instructor controls a player's cursor.
      if(Object.hasOwn(out,'pointer')){
        const p=out.pointer
        if(!p||!Number.isFinite(p.right)||!Number.isFinite(p.up))throw Error('pointer 需要有限的 right 和 up')
        if(command.manual||command.bodyAxes)throw Error('pointer 不能与手动轴同时使用')
        if(view.self.realistic){
          const limit=(n:number)=>Math.max(-1,Math.min(1,n))
          Object.assign(command,aimRequest(view.self,limit(p.right),limit(p.up),true))
        }
      }
      if(Object.hasOwn(out,'select')){
        if(!specials.includes(out.select))throw Error('select 必须是有效的挂载编号')
        command.select=out.select
      }
      return command
    },
    dispose(){vm.dispose()}
  }
}

// Count QuickJS polls, not instructions. Loading is separate from this seat's match total.
export type CompetitionBudget={loadLimit:number,tickLimit:number,matchLimit?:number,watchdogMs:number}
type Phase='load'|'tick'
export type BudgetEvent={phase:Phase,limit:number,interrupts:number,totalInterrupts:number}&(
  | {type:'load_limit',unit:'interrupts'}
  | {type:'pilot_limit',unit:'interrupts',scope:'tick'|'match'}
  | {type:'host_abort',unit:'ms'}
)
export class PilotTimeout extends Error{
  event:BudgetEvent
  constructor(event:BudgetEvent){super(event.type);this.event=event}
}

function competitionMeter({loadLimit,tickLimit,matchLimit,watchdogMs}:CompetitionBudget){
  const limits=[loadLimit,tickLimit,watchdogMs]
  if(matchLimit!==undefined)limits.push(matchLimit)
  for(const n of limits)
    if(!Number.isSafeInteger(n)||n<1)throw Error('比赛预算和看门狗毫秒数须为正安全整数')
  let phase:Phase='load',deadline=0,load=0,tick=0,total=0
  let stopped:PilotTimeout|undefined
  // Check again on return, even if QuickJS never polled. Keep the first cause on retry.
  function check(){
    if(!stopped&&performance.now()>=deadline)
      stopped=new PilotTimeout({type:'host_abort',phase,unit:'ms',limit:watchdogMs,
        interrupts:phase==='load'?load:tick,totalInterrupts:total})
    return stopped
  }
  return {
    usage:()=>({load,tick,total}),
    begin(next:Phase){
      if(stopped)throw stopped
      phase=next
      tick=0
      deadline=performance.now()+watchdogMs
    },
    finish(){if(check())throw stopped},
    poll(){
      if(stopped)return true
      if(phase==='load')load++
      else {tick++;total++}
      if(check())return true
      if(phase==='load'&&load>=loadLimit)
        stopped=new PilotTimeout({type:'load_limit',phase,unit:'interrupts',limit:loadLimit,
          interrupts:load,totalInterrupts:total})
      const match=matchLimit!==undefined&&total>=matchLimit
      if(phase==='tick'&&(tick>=tickLimit||match)){
        stopped=new PilotTimeout({type:'pilot_limit',phase,unit:'interrupts',scope:match?'match':'tick',
          limit:match?matchLimit:tickLimit,interrupts:tick,totalInterrupts:total})
      }
      return !!stopped
    }
  }
}

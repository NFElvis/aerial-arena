import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {newQuickJSWASMModuleFromVariant} from 'quickjs-emscripten-core'
import type {Action,Observation} from './core.ts'
import {contestPrelude,contestView} from './contestView.ts'
import {decodeAction,PilotError} from './programAction.ts'

const engine=()=>newQuickJSWASMModuleFromVariant((variant as any).default || variant)
let modulePromise:ReturnType<typeof engine>|undefined
export async function compile(source:string,options:{competition?:CompetitionBudget,randomSeed?:number}={}) {
  if(source.length>32768) throw new Error('代码最多 32768 个字符')
  const meter=options.competition===undefined?undefined:competitionMeter(options.competition)
  const official=options.randomSeed!==undefined
  if(official&&!meter)throw Error('比赛程序缺少计算额度')
  const prelude=official?contestPrelude(options.randomSeed!):''
  // A Promise otherwise serializes to {} and looks like a valid idle tick.
  const encode=official?'(v=>{if(v&&typeof v.then==="function")throw Error("pilot 必须同步返回操作");return JSON.stringify(v)})':'JSON.stringify'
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
      const detail=typeof message?.message==='string'?message.message:typeof message==='string'?message:'程序求值失败'
      if(official)throw new PilotError('program',detail.slice(0,150))
      throw new Error(detail.slice(0,150))
    }
    const res=vm.getString(r.value)
    r.value.dispose()
    meter?.finish()
    return res
  }
  try{
    run('"use strict";\n'+prelude+source+'\n;if(typeof pilot!=="function")throw Error("需要定义 pilot(view) 函数"); "ok"','load')
  }catch(e){vm.dispose();throw e}
  return {
    ...(meter?{usage:meter.usage}:{}),
    tick(view:Observation):Action{
      const input=official?contestView(view):view
      return decodeAction(run(encode+'(pilot('+JSON.stringify(input)+'))'),view,official)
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

// Local practice only. Each seat gets a fresh QuickJS context per sortie.
// A worker owns the loaded module; no pilot JS is loaded as a Node module.
import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {newQuickJSWASMModuleFromVariant} from 'quickjs-emscripten-core'
import {contestPrelude} from '../../src/contestView.ts'
import {budget} from '../../src/contestRules.ts'
import {buildPilotView,parsePilotAction} from '../../src/raid/coop.ts'

let engine
export const pilotView=(v,rules='R1')=>buildPilotView(v,rules)
export const readCommand=(text,view,rules='R1')=>parsePilotAction(text,view,rules)

export async function openPilot(source,seed,id,rules='R1'){
  if(typeof source!=='string'||!source.trim()||source.length>32768)throw Error('程序长度须为 1 至 32768 个字符')
  const mod=await(engine??=newQuickJSWASMModuleFromVariant(variant.default||variant))
  const vm=mod.newContext()
  const usage={calls:0,load:0,peak:0,total:0}
  let fn,deadline,polls,loading=true,cause
  // Same limits as the original cup; the different observation schema and
  // call boundary mean poll counts cannot be compared to old cup totals.
  vm.runtime.setMemoryLimit(8*1024*1024)
  vm.runtime.setMaxStackSize(256*1024)
  vm.runtime.setInterruptHandler(()=>{
    polls++
    if(performance.now()>=deadline)cause='主机超时'
    else if(loading&&polls>=budget.loadLimit)cause='程序初始化超过预算'
    else if(!loading&&(polls>=budget.tickLimit||usage.total+polls>=budget.matchLimit))cause='驾驶决策超过预算'
    return !!cause
  })
  function run(f){
    deadline=performance.now()+budget.watchdogMs
    polls=0
    const r=f()
    if(!cause&&performance.now()>=deadline)cause='主机超时'
    if(r.error||cause){
      // Never call toString()/toJSON() on guest exceptions.
      r.error?.dispose();r.value?.dispose()
      throw Error(cause||(loading?'请检查语法并定义 pilot(view)':'pilot 执行出错，请检查观察字段与同步返回值'))
    }
    if(loading)usage.load=polls
    else{usage.calls++;usage.peak=Math.max(usage.peak,polls);usage.total+=polls}
    return r.value
  }
  try{
    const salt=(seed^Math.imul(id,0x9e3779b9))>>>0
    const src='"use strict";\n'+contestPrelude(salt)+source+
      '\n;if(typeof pilot!=="function")throw Error("pilot");'+
      '(function(parse,encode){return function(serial){const v=pilot(parse(serial));'+
      'if(!v||typeof v!=="object"||Array.isArray(v)||typeof v.then==="function")throw Error("action");'+
      'return encode(v)}})(JSON.parse,JSON.stringify)'
    fn=run(()=>vm.evalCode(src,'pilot.js'))
    loading=false
  }catch(e){vm.dispose();throw e}
  return {
    usage,
    tick(v){
      const input=vm.newString(JSON.stringify(pilotView(v,rules)))
      let response
      try{
        response=run(()=>vm.callFunction(fn,vm.undefined,input))
        if(vm.typeof(response)!=='string')throw Error('无法读取操作对象')
        return readCommand(vm.getString(response),v,rules)
      }finally{response?.dispose();input.dispose()}
    },
    dispose(){fn.dispose();vm.dispose()}
  }
}

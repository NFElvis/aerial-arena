import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {newQuickJSWASMModuleFromVariant,type QuickJSHandle,type QuickJSSyncVariant,type QuickJSWASMModule} from 'quickjs-emscripten-core'
import {contestPrelude} from '../contestView.ts'
import {budget} from '../contestRules.ts'
import {buildPilotView,parsePilotAction} from './coop.ts'
import {createRaid,senseRaid} from './sim.ts'
import type {RaidConfig,RaidInput,RaidSense} from './types.ts'

export const sandboxSupported=true
export type SandboxUsage={calls:number,load:number,peak:number,total:number}
export type SandboxPilot={
  usage:SandboxUsage
  tick(v:RaidSense):RaidInput
  dispose():void
}
export type PilotCheckResult=
  {ok:true,sampleAction:RaidInput,loadPolls:number,tickPolls:number}|
  {ok:false,error:string}

let modulePromise:Promise<QuickJSWASMModule>|undefined
function getModule(){
  const v=(variant as {default?:QuickJSSyncVariant}).default??(variant as unknown as QuickJSSyncVariant)
  return modulePromise??=newQuickJSWASMModuleFromVariant(v)
}

export async function openBrowserPilot(source:string,seed:number,id:number,rules:RaidConfig['rules']='R10'):Promise<SandboxPilot>{
  if(typeof source!=='string'||!source.trim()||source.length>32768)
    throw Error('程序长度须为 1 至 32768 个字符')
  const mod=await getModule()
  const vm=mod.newContext()
  const usage:SandboxUsage={calls:0,load:0,peak:0,total:0}
  let fn:QuickJSHandle|undefined
  let deadline=0,polls=0,loading=true,cause=''
  vm.runtime.setMemoryLimit(8*1024*1024)
  vm.runtime.setMaxStackSize(256*1024)
  vm.runtime.setInterruptHandler(()=>{
    polls++
    if(performance.now()>=deadline)cause='主机超时'
    else if(loading&&polls>=budget.loadLimit)cause='程序初始化超过预算'
    else if(!loading&&(polls>=budget.tickLimit||usage.total+polls>=budget.matchLimit))cause='驾驶决策超过预算'
    return !!cause
  })
  function run(f:()=>{error?:QuickJSHandle,value?:QuickJSHandle}):QuickJSHandle{
    deadline=performance.now()+budget.watchdogMs
    polls=0
    const r=f()
    if(!cause&&performance.now()>=deadline)cause='主机超时'
    if(r.error||cause){
      r.error?.dispose()
      r.value?.dispose()
      throw Error(cause||(loading?'请检查语法并定义 pilot(view)':'pilot 执行出错，请检查观察字段与同步返回值'))
    }
    if(loading)usage.load=polls
    else{usage.calls++;usage.peak=Math.max(usage.peak,polls);usage.total+=polls}
    return r.value!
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
  }catch(e){
    vm.dispose()
    throw e
  }
  let disposed=false
  return {
    usage,
    tick(v:RaidSense):RaidInput{
      if(disposed)throw Error('沙盒已释放')
      const input=vm.newString(JSON.stringify(buildPilotView(v,rules)))
      let response:QuickJSHandle|undefined
      try{
        response=run(()=>vm.callFunction(fn!,vm.undefined,input))
        if(vm.typeof(response)!=='string')throw Error('无法读取操作对象')
        return parsePilotAction(vm.getString(response),v,rules)
      }finally{
        response?.dispose()
        input.dispose()
      }
    },
    dispose(){
      if(disposed)return
      disposed=true
      fn?.dispose()
      vm.dispose()
    }
  }
}

export async function validatePilotSource(source:string,config:RaidConfig,seat:number):Promise<PilotCheckResult>{
  let vm:SandboxPilot|undefined
  try{
    const s=createRaid(config)
    const id=Math.min(Math.max(config.rivals?0:1,seat),s.p.length-1)
    vm=await openBrowserPilot(source,config.seed,id,config.rules??'R10')
    const sampleAction=vm.tick(senseRaid(s,id))
    return {ok:true,sampleAction,loadPolls:vm.usage.load,tickPolls:vm.usage.peak}
  }catch(e){
    return {ok:false,error:e instanceof Error?e.message:String(e)}
  }finally{
    vm?.dispose()
  }
}

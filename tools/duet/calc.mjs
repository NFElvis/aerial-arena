import {readFileSync} from 'node:fs'
import {makeAPI} from './open/api.mjs'
import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {newQuickJSWASMModuleFromVariant} from 'quickjs-emscripten-core'

// The contestant's expression lives in QuickJS. Only JSON crosses this
// boundary. Dispatch to a fixed, packaged lab, never to the editable Work.
const methods=['start','place','fork','observe','advance','branch','predict','sample','restore',
  'retest','ground','obstacle','kit','practiceDraw']
function laboratory(vm,until){
  const lab=require('./physics.cjs')
  const sets=[]
  const invoke=vm.newFunction('flightTrial',(op,raw)=>{
    try{
      const key=vm.getString(op)
      if(![...methods,'newTools','query'].includes(key)||performance.now()>until)throw Error('试飞方法无效或超时')
      const json=vm.getString(raw)
      if(json.length>12_000_000)throw Error('试飞输入过大')
      const args=JSON.parse(json)
      if(!Array.isArray(args)||args.length>8)throw Error('请用 FLIGHT.md 中的参数')
      let value
      if(key==='newTools'){
        if(sets.length>=256)throw Error('请分批试飞')
        value=sets.push(lab.requests(args[0]))-1
      }else if(key==='query'){
        const [i,...request]=args
        if(!Number.isInteger(i)||!sets[i])throw Error('请先创建试飞工具')
        value=sets[i](request)
      }else value=lab[key](...args)
      const result=JSON.stringify({ok:true,value})
      if(result.length>6_000_000)throw Error('请缩短试飞时长')
      return vm.newString(result)
    }catch(e){return vm.newString(JSON.stringify({ok:false,message:String(e.message).slice(0,160)}))}
  })
  vm.setProp(vm.global,'flightTrial',invoke)
  invoke.dispose()
  const code='globalThis.lab=Object.freeze({tools:v=>{const i=JSON.parse(flightTrial("newTools",JSON.stringify([v]))).value;return ('+makeAPI.toString()+')(a=>{const r=JSON.parse(flightTrial("query",JSON.stringify([i,...a])));if(!r.ok)throw Error(r.message);return r.value})},rate:10,engine:'+JSON.stringify(lab.engine)+',rules:'+JSON.stringify(lab.rules)+
    ',...Object.fromEntries('+JSON.stringify(methods)+'.map(k=>[k,(...args)=>{const r=JSON.parse(flightTrial(k,JSON.stringify(args)));'+
    'if(!r.ok)throw Error(r.message);if(k==="advance"){Object.assign(args[0],r.value);return args[0]}return r.value}]))})'
  const result=vm.evalCode(code)
  if(result.error){result.error.dispose();throw Error('试飞工具未就绪')}
  result.value.dispose()
}
async function run(){
  const {code,files,flight}=JSON.parse(readFileSync(0,'utf8'))
  const quick=await newQuickJSWASMModuleFromVariant(variant.default??variant)
  const vm=quick.newContext()
  vm.runtime.setMemoryLimit(112*1024*1024)
  vm.runtime.setMaxStackSize(512*1024)
  const end=performance.now()+4800
  vm.runtime.setInterruptHandler(()=>performance.now()>=end)
  if(flight)laboratory(vm,end)
  const list=vm.newArray()
  files.forEach((s,i)=>{const h=vm.newString(s);vm.setProp(list,i,h);h.dispose()})
  vm.setProp(vm.global,'files',list);list.dispose()
  const result=vm.evalCode('"use strict"; JSON.stringify((\n'+code+'\n))')
  if(result.error){
    const e=vm.dump(result.error)
    result.error.dispose()
    process.stdout.write('表达式未完成，检查返回值或减少输入。'+String(e?.message??'').slice(0,200))
  }else{
    const value=result.value
    process.stdout.write(vm.typeof(value)==='string'?vm.getString(value).slice(0,50000):'没有可返回的 JSON 值')
    value.dispose()
  }
  vm.dispose()
}
run().catch(()=>{process.exitCode=1})

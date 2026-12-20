import {makeAPI} from './api.mjs'
import {allowance,createMeter} from './predict.mjs'

// The bridge exists only during the initial prelude. The pilot sees a frozen
// AA object and numeric/JSON results. No native object or VM handle crosses.
export function attach(vm){
  const meter=createMeter()
  const bridge=vm.newFunction('openTrial',arg=>{
    try{
      if(!meter.available())return vm.newString('{"result":null}')
      const input=JSON.parse(vm.getString(arg))
      const result=meter.ask(input)
      return vm.newString(JSON.stringify({result}))
    }catch{return vm.newString('{"error":true}')}
  })
  vm.setProp(vm.global,'__openTrial',bridge)
  bridge.dispose()
  const prelude=`(()=>{
    const call=globalThis.__openTrial
    delete globalThis.__openTrial
    const {parse,stringify}=JSON
    const api=(${makeAPI.toString()})(args=>{
      const value=stringify(args)
      if(typeof value!=='string'||value.length>${allowance.request})throw Error('推演输入过长')
      const reply=parse(call(value))
      if(reply.error)throw Error('AA 参数无效，请检查 PHYSICS.md')
      return reply.result
    })
    Object.defineProperty(globalThis,'AA',{value:api,writable:false,configurable:false})
  })();\n`
  return {prelude,begin:meter.begin}
}

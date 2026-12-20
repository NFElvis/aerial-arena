import {readFile} from 'node:fs/promises'

// Only the 06 judge is built with this adapter. Keep the frozen engine,
// browser, 05 judge, input validation, interrupt meter and recording untouched.
// Refuse to build after upstream changes instead of silently skipping a hook.
export const openTools={name:'cup06',setup(build){
  build.onLoad({filter:/[\\/]src[\\/]brain\.ts$/},async ({path})=>{
    let code=await readFile(path,'utf8')
    const replace=(key,body)=>{
      if(code.split(key).length!==2)throw Error('请核对冻结运行器接入点 '+key)
      code=code.replace(key,()=>body)
    }
    replace('vm.runtime.setMaxStackSize(256*1024)','vm.runtime.setMaxStackSize(256*1024)\n  const open=official?attach(vm):null')
    replace('+prelude+source+',"+prelude+(open?.prelude??'')+source+")
    // Only a separately compiled observation probe may return field names.
    replace('return decodeAction(run(encode',`open?.begin(input)
      if(options.fieldProbe)return JSON.parse(run('('+options.fieldProbe+')(pilot,'+JSON.stringify(input)+')'))
      return decodeAction(run(encode`)
    return {loader:'ts',contents:"import {attach} from '../tools/duet/open/bridge.mjs'\n"+code}
  })
}}

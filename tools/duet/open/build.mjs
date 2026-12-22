import {readFile} from 'node:fs/promises'

// The 06 file judge and new web contests use the same metered API.
// A web worker processing a legacy tournament selects its original prelude.
// Refuse to build after upstream changes instead of silently skipping a hook.
export const openTools={name:'cup06',setup(build){
  const web=build.initialOptions.platform==='browser'
  build.onLoad({filter:/[\\/]src[\\/]brain\.ts$/},async ({path})=>{
    let code=await readFile(path,'utf8')
    const replace=(key,body)=>{
      if(code.split(key).length!==2)throw Error('请核对冻结运行器接入点 '+key)
      code=code.replace(key,()=>body)
    }
    const allowed=web?'official&&webContest.open':'official'
    replace('vm.runtime.setMaxStackSize(256*1024)','vm.runtime.setMaxStackSize(256*1024)\n  const open='+allowed+'?attach(vm):null')
    replace('+prelude+source+',"+prelude+(open?.prelude??'')+source+")
    // Only a separately compiled observation probe may return field names.
    replace('return decodeAction(run(encode',`open?.begin(input)
      if(options.fieldProbe)return JSON.parse(run('('+options.fieldProbe+')(pilot,'+JSON.stringify(input)+')'))
      return decodeAction(run(encode`)
    const policy=web?"import {webContest} from './webContest.ts'\n":''
    return {loader:'ts',contents:policy+"import {attach} from '../tools/duet/open/bridge.mjs'\n"+code}
  })
}}

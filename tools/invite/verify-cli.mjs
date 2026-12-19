import {verify} from './verify.mjs'
verify(process.cwd(),process.argv[2]).then(result=>console.log('已复核',result))
  .catch(error=>{console.error('复核不通过',String(error).slice(0,350));process.exitCode=1})

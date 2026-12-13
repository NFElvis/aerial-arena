import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

const port=Number(process.env.PORT??4179)
const url='http://127.0.0.1:'+port+'/'
const game=new URL('../dist/index.html',import.meta.url)

async function ready(page){
  let res
  try{
    res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(3000)})
  }catch(err){
    if(err.cause?.code==='ECONNREFUSED')return false
    throw new Error('无法连接本机游戏服务，请检查端口 '+port+'。')
  }
  // A listener on this port could belong to an unrelated application.
  if(res.status!==200||Number(res.headers.get('content-length'))!==page.length||
    !page.equals(Buffer.from(await res.arrayBuffer()))){
    throw new Error('端口 '+port+' 返回了其他内容。为避免打开错误的页面，已取消启动。')
  }
  return true
}

async function launch(){
  const page=await readFile(game)
  if(!await ready(page)){
    const server=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url))],{
      detached:true,windowsHide:true,stdio:'ignore',env:{...process.env,PORT:String(port)}
    })
    let failure
    server.once('error',err=>{failure=err})
    server.unref()
    for(let i=0;i<50;i++){
      await delay(100)
      if(failure)throw failure
      if(await ready(page))return
      if(server.exitCode!==null)break
    }
    throw new Error('游戏服务未能启动，请检查端口 '+port+' 是否可用。')
  }
}

launch().then(()=>console.log('游戏已就绪  '+url)).catch(err=>{
  console.error(err.code==='ENOENT'?'找不到 dist/index.html，请先构建游戏。':err.message)
  process.exitCode=1
})

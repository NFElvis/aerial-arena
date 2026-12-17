// Loopback only. Never serve a directory, resolve a client-provided path,
// evaluate code in Node or send a pilot's source back in a response.
import {createServer} from 'node:http'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {edition,rulesId} from '../src/contestRules.ts'
import {selfFields} from '../src/contestView.ts'
import {coaches,practice} from './pilot-lab.mjs'

if(!isMainThread){
 try{
  const result=await practice(workerData,()=>parentPort.postMessage({progress:true}))
  parentPort.postMessage({result})
 }catch(e){parentPort.postMessage({error:e instanceof Error?e.message.slice(0,240):'试赛中止'})}
}
export function coachServer(port=4186){
 let active=0
 const server=createServer({requestTimeout:15000},async(req,res)=>{
  const send=(status,obj)=>{if(!res.destroyed&&!res.headersSent)res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(obj))}
  if(req.headers.host!=='127.0.0.1:'+server.address().port||req.headers.origin||req.headers['x-arena']!==rulesId)return send(403,{error:'仅限本机选手包'})
  if(req.method==='GET'&&req.url==='/info')return send(200,{edition,rulesId,coaches,selfFields})
  if(req.method!=='POST'||req.url!=='/practice'||req.headers['content-type']!=='application/json')return send(404,{error:'无此功能'})
  const data=[]
  try{
   let size=0
   for await(const chunk of req){
    size+=chunk.length
    if(size>410000)return send(413,{error:'请求过大'})
    data.push(chunk)
   }
   if(active>=4)return send(429,{error:'陪练忙，稍后重试'})
   const value=JSON.parse(Buffer.concat(data).toString('utf8'))
   const worker=new Worker(new URL(import.meta.url),{workerData:value})
   active++
   let done=false
   function finish(status,value){
    if(done)return
    done=true;active--;clearTimeout(timer)
    void worker.terminate()
    send(status,value)
   }
   const fault=()=>finish(503,{error:'陪练进程中止，本次不计成绩'})
   const timer=setTimeout(fault,30000)
   res.on('close',()=>{if(!done)fault()})
   worker.on('error',fault).on('exit',fault)
   worker.on('message',m=>{
    if(m.progress){timer.refresh();return}
    if(m.error)finish(400,{error:m.error})
    else finish(200,m.result)
   })
  }catch{send(400,{error:'无法读取练习请求'})}
 })
 return server.listen(port,'127.0.0.1')
}
if(isMainThread&&import.meta.main)coachServer().once('listening',()=>console.log('Aerial Arena '+edition+' · practice · 127.0.0.1:4186'))

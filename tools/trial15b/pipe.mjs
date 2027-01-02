import net from 'node:net'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {readJSON,atom} from '../duet/files.mjs'
const file=(root,id)=>join(root,'seats',id,'control','local.json')
function channel(){
 const nonce=randomUUID()
 return process.platform==='win32'?'\\\\.\\pipe\\aa-'+nonce:'/tmp/aa-'+nonce+'.sock'
}
export async function hostTools(root,id,seat){
 const address=channel()
 const sockets=new Set()
 const server=net.createServer(socket=>{
   sockets.add(socket)
   socket.on('close',()=>sockets.delete(socket))
   socket.on('error',()=>{})
   let input=''
   socket.setEncoding('utf8')
   socket.on('data',async chunk=>{
     input+=chunk
     if(input.length>2000000){socket.destroy();return}
     if(!input.endsWith('\n'))return
     try{
       const {op,args}=JSON.parse(input)
       const value=await seat.act(op,args)
       socket.end(JSON.stringify({value}))
     }catch(e){socket.end(JSON.stringify({error:e.code?'本席文件或操作异常':String(e.message).split('\n')[0].slice(0,500).replaceAll(root,'[本席]')}))}
   })
 })
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(address,resolve)})
 atom(file(root,id),JSON.stringify({address}))
 return async()=>{
   server.close()
   for(const s of sockets)s.destroy()
   await seat.close()
 }
}
export function call(root,id,op,args){
 return new Promise((resolve,reject)=>{
   const {address}=readJSON(file(root,id))
   const socket=net.createConnection(address)
   let data=''
   socket.setEncoding('utf8')
   socket.on('connect',()=>socket.write(JSON.stringify({op,args})+'\n'))
   socket.on('data',s=>data+=s)
   socket.on('error',()=>reject(Error('本席工具已离线')))
   socket.on('end',()=>{
     try{const r=JSON.parse(data);if(r.error)reject(Error(r.error));else resolve(r.value)}
     catch{reject(Error('本席操作中断'))}
   })
 })
}

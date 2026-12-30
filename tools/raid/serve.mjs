import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const port=Number(process.env.PORT??4192)
const game=new URL('../../dist/raid/index.html',import.meta.url)
createServer(async(req,res)=>{
  if(!['GET','HEAD'].includes(req.method)||!['/','/index.html'].includes(req.url.split('?')[0])){res.writeHead(404);res.end();return}
  try{
    const body=await readFile(game)
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':body.length})
    res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(503);res.end('Run node tools/raid/build.mjs')}
}).listen(port,'127.0.0.1',()=>console.log('R1 http://127.0.0.1:'+port+'/'))

import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {loadSelection,serveSelection} from './local-selection.mjs'
const port=Number(process.env.PORT??4179)
const file=new URL('../dist/index.html',import.meta.url)
const tracks=loadSelection().catch(()=>new Map())
createServer(async(req,res)=>{
  if(req.url.startsWith('/flight-music/')){
    try{await serveSelection(req,res,await tracks,port)}
    catch{if(!res.headersSent)res.writeHead(404).end();else res.destroy()}
    return
  }
  if(!['/','/index.html'].includes(req.url.split('?')[0])){res.writeHead(404).end();return}
  try{
    const content=await readFile(file)
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':content.length})
    res.end(content)
  }catch{res.writeHead(503).end('Please run npm run build.')}
}).listen(port,'127.0.0.1',()=>console.log('AERIAL ARENA http://127.0.0.1:'+port+'/'))

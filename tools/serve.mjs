import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {readFile,stat} from 'node:fs/promises'
import {loadSelection,serveSelection,segment} from './local-selection.mjs'
import {soundtrack} from '../src/featuredMusic.ts'

const site=process.argv.includes('--public-sites')
const port=Number(process.env.PORT??(site?4189:4179))
const file=new URL(site?'../dist-public/index.html':'../dist/index.html',import.meta.url)
// Keep the preview on a separate origin, with an exact list of public URLs.
// It never reads the private playlist, even on the developer's computer.
const tracks=site?undefined:loadSelection().catch(()=>new Map())
const assets=new Map(soundtrack.map(t=>['/media/bgm/'+t.file,t]))
const types={mp3:'audio/mpeg',wav:'audio/wav',flac:'audio/flac'}
async function media(req,res,track){
  const url=new URL('media/bgm/'+track.file,file)
  const {size}=await stat(url)
  const part=segment(req.headers.range,size)
  if(!part){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return}
  const {start,end}=part
  const headers={'Content-Type':types[track.format],'Accept-Ranges':'bytes',
    'Content-Length':end-start+1,'X-Content-Type-Options':'nosniff'}
  if(req.headers.range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
  res.writeHead(req.headers.range?206:200,headers)
  if(req.method==='HEAD'){res.end();return}
  createReadStream(url,{start,end}).on('error',()=>res.destroy()).pipe(res)
}
createServer(async(req,res)=>{
  const path=req.url.split('?')[0]
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
  if(tracks&&path.startsWith('/flight-music/')){
    try{await serveSelection(req,res,await tracks,port)}
    catch{if(!res.headersSent)res.writeHead(404).end();else res.destroy()}
    return
  }
  if(site&&assets.has(path)){
    try{await media(req,res,assets.get(path))}
    catch{if(!res.headersSent)res.writeHead(404).end();else res.destroy()}
    return
  }
  const localPage=!site&&(path==='/trials'?'试飞中心.html':path==='/range'?'武器试飞.html':undefined)
  if(!localPage&&!['/','/index.html'].includes(path)){res.writeHead(404).end();return}
  try{
    const content=await readFile(localPage?new URL(localPage,file):file)
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':content.length})
    res.end(req.method==='HEAD'?undefined:content)
  }catch{res.writeHead(503).end('Please run npm run '+(site?'build:site':'build'))}
}).listen(port,'127.0.0.1',()=>console.log('AERIAL ARENA http://127.0.0.1:'+port+'/'))

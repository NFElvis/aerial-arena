// Optional machine-local selection. Neither this manifest nor the recordings
// is part of the source bundle. Only explicitly listed MP3s are available.
import {readFile,realpath,stat} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {pipeline} from 'node:stream/promises'

export async function loadSelection(dir=fileURLToPath(new URL('../music/',import.meta.url))){
  const tracks=new Map()
  let manifest
  try{manifest=JSON.parse(await readFile(resolve(dir,'selection.json'),'utf8'))}
  catch(e){
    if(e.code!=='ENOENT')console.warn('本机精选清单不可用')
    return tracks
  }
  if(!Array.isArray(manifest))return tracks
  const root=await realpath(dir)
  for(const row of manifest.slice(0,32)){
    try{
      const {key,name,title,scene,album,duration,path,sha256}=row
      if(typeof key!=='string'||!(/^[a-z0-9-]{1,40}$/).test(key)||tracks.has(key)||
        ![name,title,scene,album].every(x=>typeof x==='string'&&x.length>0&&x.length<100)||
        !Number.isFinite(duration)||duration<=0||duration>1200||!path.endsWith('.mp3'))continue
      const file=await realpath(resolve(root,path))
      if(!file.startsWith(root+sep))continue
      const meta=await stat(file)
      if(!meta.isFile()||meta.size<512||meta.size>32*1048576)continue
      const hash=createHash('sha256')
      for await(const chunk of createReadStream(file))hash.update(chunk)
      if(hash.digest('hex')!==sha256)continue
      const trim=Number.isFinite(row.trim)&&row.trim>0&&row.trim<=1?row.trim:1
      tracks.set(key,{entry:{key,name,title,scene,album,duration,trim},file,size:meta.size,mtime:meta.mtimeMs,sha256})
    }catch{console.warn('跳过不可用的本机曲目')}
  }
  return tracks
}
export const catalog=tracks=>Array.from(tracks.values(),t=>t.entry)

// The media element seeks using a single byte range, including previews.
export function segment(range,size){
  if(range===undefined)return {start:0,end:size-1}
  const match=/^bytes=(\d*)-(\d*)$/.exec(range)
  if(!match||!match[1]&&!match[2])return
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]))
  const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1
  if(start>end||start>=size)return
  return {start,end}
}

export async function serveSelection(req,res,tracks,port){
  const host='127.0.0.1:'+port
  if(!['GET','HEAD'].includes(req.method)||req.headers.host!==host||
    req.headers.origin&&req.headers.origin!=='http://'+host||
    req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'){
    res.writeHead(403).end();return
  }
  const headers={'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin',
    'X-Content-Type-Options':'nosniff'}
  if(req.url==='/flight-music/catalog'){
    res.writeHead(200,{...headers,'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify(catalog(tracks)));return
  }
  const key=/^\/flight-music\/([a-z0-9-]+)\.mp3$/.exec(req.url)?.[1]
  const track=tracks.get(key)
  if(!track){res.writeHead(404).end();return}
  const {file,size,mtime}=track
  const meta=await stat(file)
  if(meta.size!==size||meta.mtimeMs!==mtime||await realpath(file)!==file){res.writeHead(404).end();return}
  const range=segment(req.headers.range,size)
  if(!range){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return}
  const {start,end}=range
  if(req.headers.range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
  res.writeHead(req.headers.range?206:200,{...headers,'Accept-Ranges':'bytes','Content-Type':'audio/mpeg',
    'Content-Length':end-start+1})
  if(req.method==='HEAD'){res.end();return}
  await pipeline(createReadStream(file,range),res)
}

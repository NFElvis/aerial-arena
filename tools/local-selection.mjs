// Optional machine-local selection. Neither this manifest nor the recordings
// is part of the source bundle. Serve only the explicitly pinned recordings.
import {readFile,realpath,stat} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {createHash} from 'node:crypto'
import {extname,isAbsolute,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {pipeline} from 'node:stream/promises'

const media={mp3:'audio/mpeg',m4a:'audio/mp4',flac:'audio/flac'}
export async function inspectRecording(root,path){
  if(typeof path!=='string'||isAbsolute(path)||/[:\0]/.test(path)||path.split(/[\\/]/).includes('..'))return
  const format=extname(path).slice(1).toLowerCase()
  if(!Object.hasOwn(media,format))return
  const file=await realpath(resolve(root,path))
  if(!file.startsWith(root+sep)||extname(file).toLowerCase()!=='.'+format)return
  const meta=await stat(file)
  if(!meta.isFile()||meta.size<512||meta.size>128*1048576)return
  const hash=createHash('sha256')
  let header
  for await(const chunk of createReadStream(file)){
    header??=chunk.subarray(0,12)
    hash.update(chunk)
  }
  if(!header)return
  if(format==='m4a'&&header.toString('latin1',4,8)!=='ftyp')return
  if(format==='flac'&&header.toString('latin1',0,4)!=='fLaC')return
  if(format==='mp3'&&header.toString('latin1',0,3)!=='ID3'&&!(header[0]===255&&(header[1]&224)===224))return
  return {file,format,size:meta.size,mtime:meta.mtimeMs,sha256:hash.digest('hex')}
}

export async function loadSelection(dir=fileURLToPath(new URL('../music/',import.meta.url))){
  const tracks=new Map()
  let manifest
  try{manifest=JSON.parse(await readFile(resolve(dir,'selection.json'),'utf8'))}
  catch(e){
    if(e.code!=='ENOENT')console.warn('本机精选清单不可用')
    return tracks
  }
  const legacy=Array.isArray(manifest)
  const rows=legacy?manifest:manifest?.tracks
  const folder=legacy?resolve(dir):manifest?.root
  if(!Array.isArray(rows)||typeof folder!=='string'||!isAbsolute(folder)||/^[\\/]{2}/.test(folder))return tracks
  const root=await realpath(folder).catch(()=>null)
  if(!root)return tracks
  for(const row of rows.slice(0,32)){
    try{
      const {key,name,title,album,duration,path,sha256}=row
      if(typeof key!=='string'||!(/^[a-z0-9-]{1,40}$/).test(key)||tracks.has(key)||
        ![name,title,album].every(x=>typeof x==='string'&&x.length>0&&x.length<100)||
        !Number.isFinite(duration)||duration<=0||duration>1200||!/^[a-f0-9]{64}$/.test(sha256))continue
      const track=await inspectRecording(root,path)
      if(!track||track.sha256!==sha256)continue
      const trim=Number.isFinite(row.trim)&&row.trim>0&&row.trim<=1?row.trim:1
      tracks.set(key,{...track,entry:{key,name,title,album,duration,trim,format:track.format}})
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
  const match=/^\/flight-music\/([a-z0-9-]+)\.(mp3|m4a|flac)$/.exec(req.url)
  const track=match&&tracks.get(match[1])
  if(!track||track.format!==match[2]){res.writeHead(404).end();return}
  const {file,size,mtime}=track
  const meta=await stat(file)
  if(meta.size!==size||meta.mtimeMs!==mtime||await realpath(file)!==file){res.writeHead(404).end();return}
  const range=segment(req.headers.range,size)
  if(!range){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return}
  const {start,end}=range
  if(req.headers.range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
  res.writeHead(req.headers.range?206:200,{...headers,'Accept-Ranges':'bytes','Content-Type':media[track.format],
    'Content-Length':end-start+1})
  if(req.method==='HEAD'){res.end();return}
  await pipeline(createReadStream(file,range),res)
}

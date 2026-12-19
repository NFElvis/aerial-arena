// One file per desk: authenticated, independently compressed
// sections plus a signed trailer. Neither a whole ZIP nor a base64 copy of
// all recordings ever crosses Work/relay. The opponent programs stay private.
import {createHash} from 'node:crypto'
import {openSync,closeSync,readSync,writeSync,fstatSync,lstatSync,renameSync,unlinkSync,fsyncSync} from 'node:fs'
import {wrap,unwrap,pathFor,objectHash} from './seal.mjs'
import {need,newID,inRoot} from './files.mjs'
import {persist} from './persist.mjs'
import {sha} from '../invite/draw.mjs'
import {fileText} from '../invite/practice.mjs'

const headerLimit=8*1024*1024,sectionLimit=48*1024*1024
const tail=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const route=(c,tag)=>pathFor(c.session,c.id,'personal-v5/'+tag)
const digest=h=>objectHash([h.session,h.id,h.kitHash,h.ownHash,h.files.map(f=>[f.path,f.hash]),
  Object.entries(h.sources).map(([id,s])=>[id,sha(s)])])
const allowed=/^(?:README\.md|index\.json|overview\.csv|events\.csv|replays\/\d{5}\.sortie\.json)$/

export function writeMid(path,config,signer,ownHash,sources,items){
  const {id,session,kitHash,access}=config
  const tmp=path+'.'+newID()+'.part',fd=openSync(tmp,'wx',0o600)
  const hash=createHash('sha256'),files=[]
  const emit=bytes=>{
    let n=0
    while(n<bytes.length)n+=writeSync(fd,bytes,n,bytes.length-n)
  }
  let packetHash
  try{
    for(const [name,text] of items){
      need(allowed.test(name)&&typeof text==='string','中场文件名或内容不合法')
      const raw=JSON.stringify({text})
      need(Buffer.byteLength(raw)<sectionLimit,'单项材料超限 '+name)
      const bytes=wrap({text},route(config,name),access,signer)
      files.push({path:name,hash:sha(text),size:bytes.length})
      emit(bytes);hash.update(bytes)
    }
    const info={id,session,kitHash,ownHash,sources,files,body:hash.digest('hex')}
    packetHash=digest(info)
    const last=wrap({...info,packetHash},route(config,'manifest'),access,signer)
    need(last.length<=headerLimit,'中场索引过大')
    emit(last);emit(tail(last.length));fsyncSync(fd)
  }catch(e){closeSync(fd);try{unlinkSync(tmp)}catch{};throw e}
  closeSync(fd)
  renameSync(tmp,path)
  return packetHash
}

function readAt(fd,offset,size){
  const b=Buffer.allocUnsafe(size)
  for(let read=0;read<size;){
    const n=readSync(fd,b,read,size-read,offset+read)
    need(n>0,'中场文件不完整')
    read+=n
  }
  return b
}
function midFile(path,fn){
  const info=lstatSync(path)
  need(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1,'请使用原始中场文件')
  const fd=openSync(path,'r')
  try{return fn(fd,fstatSync(fd).size)}finally{closeSync(fd)}
}
export function readMid(path,c,ownHash){
  return midFile(path,(fd,size)=>{
    need(size>=100,'中场文件不完整')
    const length=readAt(fd,size-4,4).readUInt32LE()
    const end=size-4-length
    need(length>0&&length<=headerLimit&&end>0,'中场文件长度不符')
    const m=unwrap(readAt(fd,end,length),route(c,'manifest'),c.access,c.organizer,headerLimit)
    need(m.session===c.session&&m.id===c.id&&m.kitHash===c.kitHash&&m.ownHash===ownHash,'中场材料与本席首版不匹配')
    const peers=c.roster.filter(k=>k!==c.id)
    need(Object.keys(m.sources).join()===peers.join(),'中场对手名单不完整')
    for(const k of peers)fileText(m.sources[k])
    const paths=new Set(m.files.map(f=>f.path))
    need(paths.size===m.files.length&&['README.md','index.json','events.csv','overview.csv'].every(k=>paths.has(k))
      &&m.files.length===4+c.personal&&digest(m)===m.packetHash,'中场索引不符')
    let total=0
    for(const f of m.files){
      need(allowed.test(f.path)&&Number.isInteger(f.size)&&f.size>0&&f.size<=sectionLimit,'中场记录无效')
      total+=f.size
    }
    need(total===end,'中场记录长度不符')
    const hash=createHash('sha256')
    for(let i=0;i<end;i+=1048576)hash.update(readAt(fd,i,Math.min(1048576,end-i)))
    need(hash.digest('hex')===m.body,'中场文件损坏，请重新传递')
    return m
  })
}
// Only a successful start final can publish the personal, allowlisted
// sections. No manifest or opponent text is written to a contestant file.
export function installMid(path,dir,c,mid){
  return midFile(path,fd=>{
    let offset=0
    for(const f of mid.files){
      const bytes=readAt(fd,offset,f.size)
      const {text}=unwrap(bytes,route(c,f.path),c.access,c.organizer,sectionLimit)
      need(sha(text)===f.hash,'中场资料校验失败')
      persist(inRoot(dir,'Work/halftime/'+f.path),text)
      offset+=f.size
    }
    return mid.files.length
  })
}

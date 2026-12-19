import {lstatSync,statSync,readFileSync,openSync,writeFileSync,renameSync,fsyncSync,closeSync,mkdirSync,
  realpathSync,existsSync} from 'node:fs'
import {dirname,join,resolve,relative,isAbsolute} from 'node:path'
import {randomBytes} from 'node:crypto'

export function need(truth,message){if(!truth)throw Error(message)}
export const readJSON=p=>JSON.parse(readFileSync(p,'utf8'))
export const newID=()=>randomBytes(14).toString('hex')
export function atom(p,bytes){
  mkdirSync(dirname(p),{recursive:true})
  const next=p+'.'+newID()+'.part'
  const fd=openSync(next,'wx',0o600)
  try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
  renameSync(next,p)
}
export function rootOnly(path){
  need(!lstatSync(path).isSymbolicLink()&&lstatSync(path).isDirectory(),'请使用真实目录，不要使用目录联接')
  return realpathSync.native(path)
}
export function exact(path,max){
  const s=lstatSync(path)
  need(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size<=max,'必须是普通文件，且不能超过大小限制')
  return readFileSync(path)
}
export function inRoot(base,name){
  need(typeof name==='string'&&name.length>0&&name.length<241,'请输入工作区内的相对路径')
  const parts=name.replaceAll('\\','/').split('/')
  const root=rootOnly(base)
  let p=root
  for(const part of parts){
    need(/^[a-zA-Z0-9_\-\u4e00-\u9fff][a-zA-Z0-9_.\-\u4e00-\u9fff ]*$/.test(part)&&
      !/[. ]$/.test(part)&&! /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(part),
      '仅能操作本席目录中的常规文件')
    p=join(p,part)
    // lstat also detects dangling links.
    let s
    try{s=lstatSync(p)}catch(e){if(e.code!=='ENOENT')throw e}
    if(!s)continue
    need(!s.isSymbolicLink()&&(s.isDirectory()||s.isFile()&&s.nlink===1),'不能读写链接')
    const rel=relative(root,realpathSync.native(p))
    need(!!rel&&!isAbsolute(rel)&&!rel.startsWith('..'),'超出本席工作区')
  }
  return p
}
export function textFile(base,name,max=4*1024*1024){
  return new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(exact(inRoot(base,name),max))
}

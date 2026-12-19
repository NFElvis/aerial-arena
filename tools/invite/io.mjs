import {readFileSync,writeFileSync,mkdirSync,renameSync,openSync,fsyncSync,closeSync,existsSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {sha} from './draw.mjs'
import {zipSync} from 'fflate'

export function put(path,data){
  mkdirSync(dirname(path),{recursive:true})
  const tmp=path+'.'+randomBytes(7).toString('hex')+'.part'
  const fd=openSync(tmp,'wx',0o600)
  try{writeFileSync(fd,data);fsyncSync(fd)}finally{closeSync(fd)}
  renameSync(tmp,path)
}
export const save=(path,value)=>put(path,JSON.stringify(value,null,2)+'\n')
export const read=path=>JSON.parse(readFileSync(path,'utf8'))
export function install(path,data){
  if(!existsSync(path))put(path,data)
  else if(sha(readFileSync(path))!==sha(data))throw Error('已存在内容不同的封存文件，停止覆盖')
}
export const zip=files=>Buffer.from(zipSync(Object.fromEntries(Object.entries(files)
  .map(([path,data])=>[path,Buffer.isBuffer(data)?data:Buffer.from(data)])),{level:6,mtime:new Date(2020,0,1)}))
export const privateFile=(dir,...paths)=>join(dir,'private',...paths)
export const publicFile=(dir,...paths)=>join(dir,'reports',...paths)
export function safeLabel(value){
  if(typeof value!=='string'||!/^([A-Za-z0-9][A-Za-z0-9_-]{0,48})$/.test(value)||/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(value))throw Error('赛事编号仅用英文字母、数字、下划线或短横线')
  return value
}

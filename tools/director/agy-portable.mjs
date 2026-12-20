// Optional per-project Google CLI, using the same Windows x64 manifest and
// SHA-512 check as https://antigravity.google/cli/install.ps1. Never modifies PATH.
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createReadStream,createWriteStream,existsSync,mkdirSync,renameSync} from 'node:fs'
import {pipeline} from 'node:stream/promises'
import {root} from './process.mjs'
import {need} from '../duet/files.mjs'

const folder=join(root,'.cache/director/agy-1.6.1')
export const portable=join(folder,'agy.exe')
const url="https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.1-5833254750781440/windows-x64/cli_windows_x64.exe"
const expected="1bc7d46da13a31c3520b108b31409274403a8dcb54266cd72e83e7415d5803d2542364e1880f0ddb51aa8de537a6e989bc4f0265a854c127e3ef2d5cfa31c410"
export async function verifyPortable(path){
 const hash=createHash('sha512')
 for await(const bytes of createReadStream(path))hash.update(bytes)
 need(hash.digest('hex')===expected,'反重力程序校验不符，请在独立目录重新核验')
}
export async function download(){
 need(process.platform==='win32'&&process.arch==='x64','便携版仅用于 Windows x64')
 if(existsSync(portable))return verifyPortable(portable)
 mkdirSync(folder,{recursive:true})
 const tmp=join(folder,'agy-'+process.pid+'.part')
 const r=await fetch(url,{signal:AbortSignal.timeout(300000),redirect:'error'})
 need(r.ok&&Number(r.headers.get('content-length'))===325098784,'请核对反重力官方安装源')
 await pipeline(r.body,createWriteStream(tmp,{flags:'wx'}))
 await verifyPortable(tmp)
 need(!existsSync(portable),'安装目录中已存在文件')
 renameSync(tmp,portable)
}

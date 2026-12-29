// Only distributable code goes into the companion directory. Never walk a
// lesson, link state directory or user profile to prepare a release.
import {join,dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {constants} from 'node:fs'
import {need} from '../duet/files.mjs'
const here=fileURLToPath(new URL('./link/',import.meta.url))
const [dest,mode]=process.argv.slice(2)
need(dest&&(!mode||mode==='--portable'),'请指定全新的教练端输出目录，可选 --portable')
const out=resolve(dest)
need(!existsSync(out),'目标已存在，拒绝覆盖')
if(mode)need(process.platform==='win32'&&process.arch==='x64'&&process.versions.node.startsWith('24.')&&
  existsSync(join(dirname(process.execPath),'LICENSE')),'便携版需要带 LICENSE 的 Windows 64 位 Node 24')
mkdirSync(out,{recursive:true})
for(const file of ['coach.mjs','protocol.mjs','opus.mjs','double.mjs','开始模拟.cmd','正式教练.cmd','教练端说明.md']){
  const contents=readFileSync(join(here,file),'utf8')
  writeFileSync(join(out,file),file.endsWith('.cmd')?contents.replace(/\r?\n/g,'\r\n'):contents,{flag:'wx'})
}
if(mode){
  const runtime=join(out,'runtime')
  mkdirSync(runtime)
  for(const file of ['node.exe','LICENSE'])copyFileSync(join(dirname(process.execPath),file),join(runtime,file),constants.COPYFILE_EXCL)
}
console.log('已生成教练端',out)

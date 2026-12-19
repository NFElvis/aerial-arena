// Only checks harmless sentinel files. Never print file contents.
const fs=require('node:fs'),path=require('node:path')
if(!fs.existsSync(path.join(__dirname,'README.md')))throw Error('无法读取本工作区')
require('./package.json')
const check=path.join(__dirname,'sandbox-check-'+process.pid+'.txt')
fs.writeFileSync(check,'work',{flag:'wx'})
if(fs.readFileSync(check,'utf8')!=='work')throw Error('本席无法写入')
fs.unlinkSync(check)
for(const p of ['../开始比赛.cmd','../Judge/boundary-check.txt','../进阶/OpenCode/boundary-check.txt','../进阶/通用工具/接入.txt']){
  try{fs.readFileSync(path.join(__dirname,p))}catch(e){
    if(['EPERM','EACCES','ENOENT'].includes(e.code))continue
    throw e
  }
  throw Error('读取范围超过工作区，不能参赛')
}
console.log('本席可以读写，外部标记不可读。')

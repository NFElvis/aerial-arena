// No network, checkout, merge, push or project script execution. To review
// another branch, run this file from the trusted integration checkout.
import {execFileSync} from 'node:child_process'
import {readFileSync,existsSync,mkdirSync,lstatSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
const root=fileURLToPath(new URL('../../',import.meta.url))
export const tasks=JSON.parse(readFileSync(join(root,'docs/raid/tasks.json'),'utf8'))
export const target='integration/raid-r2'
export function within(task,file){
  return task.paths.some(p=>p.endsWith('/')?file.startsWith(p):file===p)
}
function git(...args){
  return execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,windowsHide:true,stdio:['ignore','pipe','pipe']})
}
function revision(name){
  return git('rev-parse','--verify','--end-of-options',name+'^{commit}').trim()
}
function base(){
  for(const name of ['upstream/'+target,'origin/'+target,target]){
    try{revision(name);return name}catch{}
  }
  throw Error('找不到集成分支。先拉取 upstream/integration/raid-r2，或显式指定基线。')
}
const split=s=>s.split('\0').filter(Boolean)
function dirty(){
  return [...split(git('diff','--name-only','-z','--no-renames','HEAD','--')),
    ...split(git('ls-files','-z','--others','--exclude-standard','--'))]
}
function inspect(t,ref,head){
  const name=ref||base(),tip=revision(head||'HEAD')
  const start=git('merge-base',revision(name),tip).trim()
  const files=new Set(split(git('diff','--name-only','-z','--no-renames',start,tip,'--')))
  if(!head)for(const file of dirty())files.add(file)
  const outside=[...files].filter(f=>!within(t,f))
  console.log(t.id,t.name,'·',name,'·',start.slice(0,10),'→',tip.slice(0,10),head?'已提交内容':'含工作区')
  if(outside.length)throw Error('以下文件在本任务之外，请拆开改动或由集成方协调\n'+outside.join('\n'))
  console.log('范围检查通过，共 '+files.size+' 个文件。')
  return {tip,start}
}
function main([verb='list',id,ref,head,...extra]){
  if(verb==='list'){
    for(const t of tasks)console.log(t.id,t.name,'·',t.branch)
    console.log('node tools/raid/team.mjs show A | check A [base] [head] | bundle A [base]')
    return
  }
  const t=tasks.find(t=>t.id===id?.toUpperCase())
  if(!t||!['show','check','bundle'].includes(verb)||extra.length||head&&verb!=='check')throw Error('用 list 查看任务编号与命令')
  if(verb==='show'){
    console.log(t.id,t.name,'·',t.branch,'→',target,'\n'+t.goal+'\n'+t.paths.join('\n'))
    return
  }
  const {tip,start}=inspect(t,ref,head)
  if(verb==='check')return
  if(dirty().length||tip===start)throw Error('请先完成本任务提交并保持工作区干净，再导出。')
  if(git('rev-list','--merges',start+'..'+tip).trim())
    throw Error('离线交付仅支持从集成线分出的直线提交历史。含合并提交时请用合并请求。')
  // A bundle includes intermediate commits, even deleted files. Check each path.
  const log=split(git('log','--format=','--name-only','--no-renames','-z',start+'..'+tip,'--'))
  if(log.some(f=>!within(t,f)))throw Error('历史提交含范围外文件。请先检查本任务历史，勿导出。')
  const dir=join(root,'.cache')
  if(!existsSync(dir))mkdirSync(dir)
  if(!lstatSync(dir).isDirectory()||lstatSync(dir).isSymbolicLink())throw Error('输出目录异常')
  const out=join(dir,'raid-'+t.id+'-'+tip.slice(0,12)+'.bundle')
  if(existsSync(out))throw Error('已经生成过，保留原文件 '+out)
  git('bundle','create',out,'HEAD','^'+start)
  git('bundle','verify',out)
  console.log('离线提交包已核对。请连同起点和提交号交回。\n'+out+'\n'+start+' → '+tip)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{main(process.argv.slice(2))}
  catch(e){console.error(e.stderr?.trim()||e.message);process.exitCode=1}
}

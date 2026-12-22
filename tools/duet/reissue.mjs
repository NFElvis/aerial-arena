// Explicitly create a new second-round desk, never reset or edit a live one.
import {resolve,join,relative,isAbsolute,sep} from 'node:path'
import {existsSync} from 'node:fs'
import {safeLabel} from '../invite/io.mjs'
import {frozenBuild} from '../frozen.mjs'
import {readFirst} from './qualification.mjs'
import {decodeEntry} from './cup-host.mjs'
import {prepare} from './pack.mjs'
import {policy} from './cup-policy.mjs'
import {inRoot,readJSON,rootOnly,need} from './files.mjs'

const base=resolve(import.meta.dirname,'../..')
const edition=name=>join(base,'versions','duets',safeLabel(name))
const apart=(root,path)=>{
  const r=relative(root,path)
  return r==='..'||r.startsWith('..'+sep)||isAbsolute(r)
}
async function main(){
  const [old,src,dest,folder,option,...extra]=process.argv.slice(2)
  const dry=dest==='--check'&&!folder
  need(old&&src&&dest&&(dry||folder)&&!extra.length&&(!option||/^--jobs=\d+$/.test(option)),
    '用法　node tools/duet/reissue.mjs 原赛号 原工作区 --check 或替换 --check 为 新赛号 新工作区 [--jobs=16]')
  const fromFirst={dir:edition(old),work:rootOnly(resolve(src))}
  const original=readJSON(inRoot(fromFirst.dir,'private/event.json'))
  need(original.name===old,'原赛号不符')
  const count=original.config.seats.length
  if(dry){
    const judge={...await frozenBuild(),runtime:'Node '+process.version+' / '+process.platform+' / '+process.arch}
    await readFirst(fromFirst,policy(count),judge,decodeEntry)
    console.log(count+' 席首卷与原裁判核验通过。未创建目录、发令或计时。')
    return
  }
  const name=safeLabel(dest),dir=edition(name),work=resolve(folder)
  need(apart(base,work)&&apart(fromFirst.work,work)&&!existsSync(dir)&&!existsSync(work),'请使用仓库和原工作区以外的全新目录及新赛号')
  const jobs=option?Number(option.slice(7)):undefined
  const next=await prepare({fromFirst,count,name,dir,work,jobs})
  console.log(count+' 席首卷已验签，按原开局重新计分。未启动比赛和选手，主办并行数 '+next.jobs+'。请打开 '+join(work,'先看这里.html'))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})

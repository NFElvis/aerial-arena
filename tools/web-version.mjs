import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
// The referee deliberately tracks only simulation files. Cosmetic edits
// also need a new label, without changing compatibility with saved matches.
export function webRevision(commit){
  if(!/^[0-9a-f]{40}(-dirty)?$/.test(commit))return ''
  try{
    const git=(...args)=>execFileSync('git',['-c','safe.directory='+root.replaceAll('\\','/').replace(/\/$/,''),...args],
      {cwd:root,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim()
    if(git('rev-parse','--show-prefix'))return ''
    const dirty=git('status','--porcelain','--','index.html','package.json','package-lock.json',
      'src','assets','examples','tools','engine','docs/reports/flight-v*.json','docs/reports/energy-*.json')
    return dirty&&!commit.endsWith('-dirty')?commit+'-dirty':commit
  }catch{return ''}
}

// Stamp the file at build time. Opening a copied HTML later must not pick up
// a different checkout, the current date, or the version of a local server.
export function stampShell(shell,version,revision,parts){
  if(!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/.test(version))throw Error('无效的游戏版本号')
  const clean=/^[0-9a-f]{40}$/.test(revision)
  let label,detail
  if(clean){
    label=revision.slice(0,7)
    detail='提交 '+revision
  }else{
    const hash=createHash('sha256').update(shell)
    for(const part of parts)hash.update('\0').update(part)
    const id=hash.digest('hex').slice(0,7)
    const base=/^[0-9a-f]{40}-dirty$/.test(revision)?revision.slice(0,7):''
    label=(base?'本地 ':'构建 ')+id
    detail=(base?'基于 '+base+'，含本地修改':'无提交信息')+' · 构建 '+id
  }
  return shell.replaceAll('{{VERSION}}',version).replace('{{BUILD_LABEL}}',label).replace('{{BUILD_DETAIL}}',detail)
}

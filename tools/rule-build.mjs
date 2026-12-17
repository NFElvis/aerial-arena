import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const cwd=fileURLToPath(new URL('../',import.meta.url))
// Content, not the publication date or cosmetic UI edits, determines whether
// this executable may replay a recorded official match.
export async function ruleBuild(){
  const {metafile}=await build({entryPoints:['src/sortie.ts'],absWorkingDir:cwd,write:false,bundle:true,packages:'external',
    platform:'node',target:'node24',metafile:true})
  const files=[...Object.keys(metafile.inputs).filter(f=>f.startsWith('src/')).sort(),'package-lock.json']
  const hash=createHash('sha256')
  const contents=await Promise.all(files.map(f=>readFile(new URL('../'+f,import.meta.url),'utf8')))
  files.forEach((name,i)=>hash.update(name+'\0'+contents[i].replaceAll('\r\n','\n')+'\0'))
  let commit='unversioned'
  try{
    const git=(...args)=>execFileSync('git',['-c','safe.directory='+cwd.replaceAll('\\','/').replace(/\/$/,''),...args],
      {cwd,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim()
    commit=git('rev-parse','HEAD')+(git('status','--porcelain','--',...files)?'-dirty':'')
  }catch{} // A source archive without .git is still identified by its hash.
  return {fingerprint:hash.digest('hex'),commit}
}

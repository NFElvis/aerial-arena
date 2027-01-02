// Run once in the organizer's worktree. Contestants never install packages.
// Uses @antonz/python-wasi (VMware Labs CPython 3.12, Apache 2.0 / PSF)
// and @bjorn3/browser_wasi_shim (MIT or Apache 2.0) in memory.
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname,join} from 'node:path'
import {execFileSync} from 'node:child_process'

export const cache=fileURLToPath(new URL('../../.cache/python-wasi/',import.meta.url))
export const binary=join(cache,'node_modules/@antonz/python-wasi/dist/python.wasm')
export const wasi=join(cache,'node_modules/@bjorn3/browser_wasi_shim/dist')
const dependencies={
 '@antonz/python-wasi':['3.12.0','sha512-HPAJPGMGRU2eBcXbOfyCnqiTUBrXNGJv0hkXaFXk6TQSRYEP2OVrdHE/JKbR2aTXe+A7uI1n42gVFOVHLGJolw=='],
 '@bjorn3/browser_wasi_shim':['0.4.2','sha512-/iHkCVUG3VbcbmEHn5iIUpIrh7a7WPiwZ3sHy4HZKZzBdSadwdddYDZAII2zBvQYV0Lfi8naZngPCN7WPHI/hA==']
}

export function verifyScripts(){
 if(!existsSync(binary))throw Error('请先运行 node tools/trial15b/script-setup.mjs')
 const hash=createHash('sha256')
 for(const name of ['debug','fd','fs_mem','fs_opfs','index','strace','wasi_defs','wasi'])
   hash.update(readFileSync(join(wasi,name+'.js')))
 if(hash.digest('hex')!=='7f77051f522c4739db67d9b834bfc83cdd7c013d4b6968c5b80be07ea4491ce0')throw Error('WASI 虚拟文件接口指纹不符')
 const bytes=readFileSync(binary)
 if(createHash('sha256').update(bytes).digest('hex')!=='e5dc5a398b07b54ea8fdb503bf68fb583d533f10ec3f930963e02b9505f7a763')throw Error('Python 3.12 运行包指纹不符')
 return true
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(!existsSync(binary)){
  mkdirSync(cache,{recursive:true})
  const manifest={private:true,dependencies:Object.fromEntries(Object.entries(dependencies).map(([key,[v]])=>[key,v]))}
  const packages={'':manifest}
  for(const [key,[version,integrity]] of Object.entries(dependencies)){
   const tar=key.split('/').at(-1)+'-'+version+'.tgz'
   packages['node_modules/'+key]={version,integrity,resolved:'https://registry.npmjs.org/'+key+'/-/'+tar}
  }
  writeFileSync(join(cache,'package.json'),JSON.stringify(manifest))
  writeFileSync(join(cache,'package-lock.json'),JSON.stringify({lockfileVersion:3,requires:true,packages}))
  const npm=join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
  if(!existsSync(npm))throw Error('请在 .cache/python-wasi 下执行 npm ci --ignore-scripts --no-audit --no-fund')
  execFileSync(process.execPath,[npm,'ci','--ignore-scripts','--prefer-offline','--no-audit','--no-fund'],
    {cwd:cache,stdio:'inherit',windowsHide:true,timeout:180000})
 }
 verifyScripts()
 console.log('CPython 3.12 WASI 与虚拟文件系统指纹已核对')
}

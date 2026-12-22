// The small, platform-neutral Wasm artifact travels with the sources, as
// the offline builders need to work on a plain Node 24 installation.
import {readFileSync,readdirSync,writeFileSync,unlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'

export const root=resolve(import.meta.dirname,'../..')
export const crate=join(root,'engine')
export const hash=data=>createHash('sha256').update(data).digest('hex')
export function sourceHash(){
  const files=['Cargo.toml','Cargo.lock',...readdirSync(join(crate,'src')).filter(f=>f.endsWith('.rs')).sort().map(f=>'src/'+f)]
  return hash(files.map(k=>k+'\0'+readFileSync(join(crate,k),'utf8').replaceAll('\r\n','\n')+'\0').join(''))
}
export function portable(){
  const wasm=readFileSync(join(crate,'arena-flight.wasm'))
  const stamp=JSON.parse(readFileSync(join(crate,'wasm.json'),'utf8'))
  if(hash(wasm)!==stamp.sha256||sourceHash()!==stamp.source)throw Error('Rust 内核或 Wasm 与构建记录不符，请运行 npm run build:engine -- --wasm')
  return {wasm}
}

export function localKernel(platform=process.platform){
  if(!['linux','win32'].includes(platform))throw Error('原生模块仅支持 Linux glibc 或 Windows x64')
  const dir=join(root,'dist','engine',platform+'-x64')
  const stamp=JSON.parse(readFileSync(join(dir,'native.json'),'utf8'))
  const native=readFileSync(join(dir,'arena-flight.node'))
  if(hash(native)!==stamp.sha256||stamp.source!==sourceHash())throw Error('原生内核与当前源码不符，请重新构建')
  return {...portable(),native,platform,dir}
}

// Windows locks a loaded DLL until Node exits. Put only the disposable
// test/benchmark wrapper beside the verified build, never a copy of the
// native library in a temporary directory that must be deleted on exit.
export function loadLocalBundle(kernel,bytes){
  const file=join(kernel.dir,'probe-'+randomUUID()+'.cjs')
  writeFileSync(file,bytes,{flag:'wx'})
  try{return createRequire(import.meta.url)(file)}
  finally{unlinkSync(file)}
}

import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {crate,root,hash,sourceHash,portable} from './artifact.mjs'

const args=process.argv.slice(2)
const cross=args.find(a=>a.startsWith('--target='))?.slice(9)
if(args.some(a=>a!=='--wasm'&&a!=='--native'&&a!=='--target='+cross)||args.includes('--native')&&args.includes('--wasm'))
  throw Error('用法　npm run build:engine -- [--wasm | --native] [--target=x86_64-pc-windows-gnu]')
const rust=execFileSync('rustc',['-vV'],{encoding:'utf8',cwd:crate})
const host=/^host: (.+)$/m.exec(rust)[1]
function compile(target,file){
  const dir=join(crate,'target')
  const env={...process.env}
  // Panic locations in the data section must use the same separators on
  // Windows and Unix. Do not change the native build or global Cargo config.
  if(process.platform==='win32'&&target==='wasm32-unknown-unknown'){
    const flag='--remap-path-prefix=src=src/'
    if(env.CARGO_ENCODED_RUSTFLAGS!==undefined)
      env.CARGO_ENCODED_RUSTFLAGS=[env.CARGO_ENCODED_RUSTFLAGS,flag].filter(Boolean).join('\x1f')
    else env.RUSTFLAGS=[env.RUSTFLAGS,flag].filter(Boolean).join(' ')
  }
  execFileSync('cargo',['build','--locked','--release','--target-dir',dir,'--target',target],{cwd:crate,stdio:'inherit',env})
  return readFileSync(join(dir,target,'release',file))
}
if(!args.includes('--native')){
  const wasm=compile('wasm32-unknown-unknown','arena_flight.wasm')
  const stamp={compiler:rust.split(/\r?\n/)[0],source:sourceHash(),sha256:hash(wasm)}
  writeFileSync(join(crate,'arena-flight.wasm'),wasm)
  writeFileSync(join(crate,'wasm.json'),JSON.stringify(stamp,null,2)+'\n')
  console.log('arena-flight.wasm',wasm.length,'bytes',stamp.sha256)
}
if(!args.includes('--wasm')){
  const target=cross??host
  if(!/^x86_64-(unknown-linux-gnu|pc-windows-(?:msvc|gnu))$/.test(target))
    throw Error('原生模块支持 Linux glibc 与 Windows x64，其他平台请使用 --wasm')
  const win=target.includes('windows')
  const platform=win?'win32':'linux'
  const native=compile(target,win?'arena_flight.dll':'libarena_flight.so')
  const {buildPhysics}=await import('../invite/bundle.mjs')
  const {bytes}=await buildPhysics({...portable(),native,platform})
  const dir=join(root,'dist','engine',platform+'-x64')
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'arena-flight.node'),native)
  writeFileSync(join(dir,'physics.cjs'),bytes)
  const stamp={target,source:sourceHash(),sha256:hash(native)}
  writeFileSync(join(dir,'native.json'),JSON.stringify(stamp,null,2)+'\n')
  console.log(join(dir,'physics.cjs'),hash(native))
}

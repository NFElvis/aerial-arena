// Compare serial backends from this checkout. All bridges, math calls
// and result objects are inside the timer. Compilation and hashing aren't.
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir,cpus} from 'node:os'
import {join} from 'node:path'
import {arenaIds} from '../../src/catalog.ts'
import {buildPhysics} from '../invite/bundle.mjs'
import {hash,portable,localKernel,loadLocalBundle} from './artifact.mjs'

const args=process.argv.slice(2)
if(args.length&&!(args.length===1&&args[0]==='--native'))throw Error('用法　node tools/engine/compare.mjs [--native]')
const dir=mkdtempSync(join(tmpdir(),'flight-math-'))
async function load(name,kernel){
  const {bytes}=await buildPhysics(kernel)
  const file=join(dir,name+'.cjs')
  if(!kernel?.native)writeFileSync(file,bytes)
  const lab=kernel?.native?loadLocalBundle(kernel,bytes):createRequire(import.meta.url)(file)
  assert.equal(lab.backend??'js',name,'未启用 '+name)
  return {name,lab,ms:[]}
}
try{
  const methods=[await load('js',null),await load('wasm',portable())]
  if(args.length)methods.push(await load('native',localKernel()))
  console.log(process.version,process.platform,cpus()[0].model)
  for(const round of [0,1,2,3]){
    const tasks=Array.from({length:768},(_,i)=>{
      const seed=41+i+round*768,map=arenaIds[seed%arenaIds.length]
      return {options:{map,seed},plan:[{steps:120,blue:{right:.49*Math.sin(seed),up:.21,thrust:.5},
        red:{pointer:{right:Math.cos(seed),up:.06},thrust:.55}}]}
    })
    let expected
    for(const {name,lab,ms}of methods){
      const t=performance.now()
      const results=tasks.map(({options,plan})=>lab.branch(lab.start(options),plan))
      const duration=performance.now()-t
      const digest=hash(JSON.stringify(results))
      expected??=digest
      assert.equal(digest,expected)
      console.log(round,name,duration.toFixed(1)+' ms',digest.slice(0,16))
      if(round)ms.push(duration)
    }
  }
  const median=a=>a.toSorted((x,y)=>x-y)[1]
  for(const {name,ms}of methods)console.log(name,'warm median',median(ms).toFixed(1)+' ms',
    (median(methods[0].ms)/median(ms)).toFixed(2)+'x')
}finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}

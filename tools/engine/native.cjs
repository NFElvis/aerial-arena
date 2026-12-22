// Only the explicitly compiled host build enables this loader. Never look
// up a module via NODE_PATH, a working directory or a pilot-supplied name.
const {readFileSync}=require('node:fs')
const {createHash}=require('node:crypto')
const {join}=require('node:path')
const {constants}=require('node:os')

function open(){
  if(process.arch!=='x64'||process.platform!==ARENA_OS||process.versions.node.split('.')[0]!=='24')return null
  const path=join(__dirname,ARENA_LIBRARY)
  try{
    if(createHash('sha256').update(readFileSync(path)).digest('hex')!==ARENA_DIGEST)return null
    // Resolve every host math symbol up front, so an unsupported runtime
    // can fall back to the self-contained Wasm module before the first step.
    const mod={exports:{}}
    process.dlopen(mod,path,constants.dlopen?.RTLD_NOW)
    return typeof mod.exports==='function'?mod.exports:null
  }catch{return null}
}
module.exports=open()

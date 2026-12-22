import bytes from 'arena:wasm'
import native from 'arena:native'

const words=1024
function check(device){
  const {pad:p,run}=device
  for(let i=0;i<64;i++){
    const x=p[1]=i?Math.sin(11*i)*3:-0
    const y=p[2]=Math.cos(i)*320
    p[0]=0
    run(p)
    if(!Object.is(p[3],Math.sin(x))||!Object.is(p[4],Math.cos(x))||
       !Object.is(p[5],Math.atan2(x,y))||!Object.is(p[7],Math.exp(x))||
       !Object.is(p[8],Math.hypot(x,y)))return null
  }
  return device
}
function start(){
  if(native){
    try{
      const device=check({name:'native',pad:new Float64Array(words),run:native})
      if(device)return device
    }catch{/* A mismatched native adapter must not prevent portable use. */}
  }
  try{
    const {memory,buffer,run}=new WebAssembly.Instance(new WebAssembly.Module(bytes),{Math}).exports
    const view=()=>new Float64Array(memory.buffer,buffer(),words)
    return check({name:'wasm',pad:view(),run,refresh(){this.pad=view()}})
  }catch{return null}
}
export const kernel=start()
export const backend=kernel?.name??'js'

import {compile} from './brain.ts'
let brain:Awaited<ReturnType<typeof compile>>
self.onmessage=async e=>{
  try {
    if (typeof e.data.source==='string') brain=await compile(e.data.source)
    let result=e.data.view?brain.tick(e.data.view):{}
    if(e.data.history)for(const view of e.data.history)result=brain.tick(view)
    self.postMessage({result})
  }catch(err){self.postMessage({error:String(err).slice(0,190)})}
}

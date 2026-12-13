import {compile} from './brain.ts'
let brain:Awaited<ReturnType<typeof compile>>
self.onmessage=async e=>{
  try {
    if (typeof e.data.source==='string') brain=await compile(e.data.source)
    const result=e.data.view?brain.tick(e.data.view):{}
    self.postMessage({result})
  }catch(err){self.postMessage({error:String(err).slice(0,190)})}
}

import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const src=fileURLToPath(new URL('../../src/',import.meta.url))

// Compile a second step from the same flight code. Only an explicit
// arena:energy import reaches these two modules.
// All regular imports, including the judge and the film reader, stay intact.
function energyForces(text){
  function insert(anchor,extra){
    if(text.split(anchor).length!==2)throw Error('请核对试飞版接入点 '+anchor)
    text=text.replace(anchor,anchor+extra)
  }
  insert('const sprint=spec.extraLoad*smooth((a.speed-201)/129)',
    '+briefPull(a.jet,a.speed,a.sustained)')
  insert('const resistance=pressure*(drag+stores+pullDrag',
    '+loadedDrag(a.jet,v,normal/g)')
  return "import {briefPull,loadedDrag} from './energy.ts'\n"+text
}

export const energyFlight={name:'practice-flight',setup(build){
  const namespace='energy'
  const resolve=file=>({path:join(src,file),namespace})
  build.onResolve({filter:/^arena:energy$/},()=>resolve('core.ts'))
  build.onResolve({filter:/^\.\/aero\.ts$/,namespace},()=>resolve('aero.ts'))
  build.onLoad({filter:/\.ts$/,namespace},async ({path})=>{
    const source=await readFile(path,'utf8')
    return {loader:'ts',resolveDir:src,watchFiles:[path],
      contents:path===join(src,'aero.ts')?energyForces(source):source}
  })
}}

import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {root,hash} from './artifact.mjs'
import {selfFields} from '../../src/contestView.ts'
import {arenaIds} from '../../src/catalog.ts'
import {billows,coverage} from '../../src/weather.ts'
const home=import.meta.dirname
let sky
function weather(){
  return sky??=Buffer.concat([billows(),...arenaIds.map(coverage)])
}
export function acceleration({wasm,native,platform=process.platform}){
  return {name:'arena-flight',setup(build){
    const src=join(root,'src')
    const aliases=new Map([
      [join(src,'core.ts'),{'./aero.ts':'flight','./terrain.ts':'terrain','./terrainFan.ts':'visibility'}],
      [join(src,'sight.ts'),{'./core.ts':'visibility','./weather.ts':'weather'}],
      [join(root,'tools','invite','physics.mjs'),{'../../src/terrain.ts':'terrain'}]
    ])
    build.onResolve({filter:/\/(aero|terrain|terrainFan|core|weather)\.ts$/},a=>{
      const file=aliases.get(a.importer)?.[a.path]
      if(file)return {path:join(home,file+'.mjs')}
    })
    build.onLoad({filter:/[\\/]aero\.ts$/},a=>{
      if(a.path===join(src,'aero.ts'))return {loader:'ts',contents:readFileSync(a.path,'utf8')+'\nexport {instructor,controlTravel}\n'}
    })
    // The sample schedule stays in the frozen controller. Only batch the
    // height loop, with a fall-through for maps with dedicated geometry.
    build.onLoad({filter:/[\\/]core\.ts$/},a=>{
      if(a.path!==join(src,'core.ts'))return
      const text=readFileSync(a.path,'utf8')
      const loop='  for(const t of samples){'
      if(text.split(loop).length!==2)throw Error('地形采样已变化，请重新核对加速版')
      const batch='  const best=recovery(a,effort,horizontal,wait,samples)\n  if(best!==null)return best\n'
      return {loader:'ts',contents:"import {recovery} from '../tools/engine/terrain.mjs'\n"+text.replace(loop,batch+loop)}
    })
    // Materialize the original allow-list as a fixed object literal, in
    // the exact same key order. Avoid 100+ temporary arrays per VM call.
    build.onLoad({filter:/[\\/]contestView\.ts$/},a=>{
      if(a.path!==join(src,'contestView.ts'))return
      const text=readFileSync(a.path,'utf8')
      const original='Object.fromEntries(selfFields.map(k=>[k,v.self[k]]))'
      if(text.split(original).length!==2)throw Error('观察字段投影已变化，请重新核对加速版')
      const fixed=selfFields.map(k=>JSON.stringify(k)+':v.self['+JSON.stringify(k)+']').join(',')
      return {loader:'ts',contents:text.replace(original,'{'+fixed+'}')}
    })
    build.onResolve({filter:/^arena:(wasm|native|sky)$/},a=>({path:a.path,namespace:'arena'}))
    build.onLoad({filter:/^arena:sky$/,namespace:'arena'},()=>({loader:'binary',contents:weather()}))
    build.onLoad({filter:/^arena:wasm$/,namespace:'arena'},()=>({loader:'binary',contents:wasm}))
    build.onLoad({filter:/^arena:native$/,namespace:'arena'},()=>{
      if(!native)return {contents:'export default null'}
      const source=readFileSync(join(home,'native.cjs'),'utf8')
      const contents='const ARENA_OS='+JSON.stringify(platform)+
        ',ARENA_LIBRARY='+JSON.stringify('arena-flight.node')+',ARENA_DIGEST='+JSON.stringify(hash(native))+'\n'+source
      return {contents,resolveDir:home}
    })
  }}
}

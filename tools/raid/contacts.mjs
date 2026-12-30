import {fileURLToPath} from 'node:url'
import {dirname} from 'node:path'
import {readFile} from 'node:fs/promises'

// Adapt the tested separation and continuous-beam solvers in the R2 graph.
// The frozen simulations are never rewritten on disk.
export function registerContacts(build){
  for(const [id,file] of [['contact','separation.ts'],['beam','e6/laser.ts']]){
    const ns='raid-'+id
    build.onResolve({filter:new RegExp('^arena:'+ns+'$')},()=>({path:fileURLToPath(new URL('../../src/'+file,import.meta.url)),namespace:ns}))
    build.onLoad({filter:/\.ts$/,namespace:ns},async({path})=>{
      let s=await readFile(path,'utf8')
      function sub(a,b){
        if(s.split(a).length!==2)throw Error('R2 接触接入点变化 '+a)
        s=s.replace(a,b)
      }
      if(id==='contact'){
        s="import {profileOf,separationRange} from './raid/hitProfile.ts'\n"+s
        sub('function rotated(jet:Airframe,q:Quaternion)','function rotated(pilot:Plane,q:Quaternion)')
        sub('return shape(jet).map','return (profileOf(pilot)?.cells??shape(pilot.jet)).map')
        sub('left=rotated(a.jet,','left=rotated(a,')
        sub('right=rotated(b.jet,','right=rotated(b,')
        sub('>48**2)return','>separationRange(a,b,true)**2)return')
        sub('if(start.length()>27+path.length())return','if(start.length()>separationRange(a,b,false)+path.length())return')
      }else{
        s="import {trace} from '../raid/hitProfile.ts'\n"+s
        sub('sweepHull(start,end,pose,pose,b.jet,.045)','trace(b,start,end,pose,pose,.045)')
      }
      return {contents:s,loader:'ts',resolveDir:dirname(path)}
    })
  }
}

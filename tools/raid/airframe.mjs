import {readFile} from 'node:fs/promises'
import {dirname} from 'node:path'

// Only the challenge bundle imports these two adjusted modules. Keep E8 seats
// on their standard specifications, even if the human also flies a Raven.
export function registerVariant(build){
  build.onLoad({filter:/[\\/]src[\\/]e2[\\/](model|forces)\.ts$/,namespace:'file'},async({path})=>{
    let code=await readFile(path,'utf8')
    function sub(from,to){
      if(code.split(from).length!==2)throw Error('折锋气动接入点已变更 '+from)
      code=code.replace(from,to)
    }
    if(path.endsWith('model.ts')){
      const prefix='const zf={...aircraft.raven,basic:10700,dry:143000,wet:218000,positive:10.2,negative:-4.2,rated:11.5,critical:25.5*Math.PI/180,slope:4.68,efficiency:.79,inertia:.93}\\n'
      sub('export const designFor=',prefix.replace('\\n','\n')+'export const designFor=')
      sub(':Design=>isE7(a)?',':Design=>a.zf?zf:isE7(a)?')
      sub('const spec=aircraft[a.jet]','const spec=a.zf?zf:aircraft[a.jet]')
      sub('=>isE7(a)?twistLimit','=>a.zf?zf.rated:isE7(a)?twistLimit')
    }else{
      // Thrust-vectoring opens the normal angular-rate limiter for a brief,
      // energy-consuming manoeuvre. The original integrator still applies drag.
      sub('const targetPitch=pitchRate*(1-.23*a.tail)',
        'const targetPitch=(pitchRate+(a.vectorBurn||0)*Math.min(1.65,Math.max(0,(.70-alpha)*6)))*(1-.23*a.tail)')
    }
    return {loader:'ts',contents:code,resolveDir:dirname(path)}
  })
}

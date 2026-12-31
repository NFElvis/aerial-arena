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
      const revision='const zf2={...zf,basic:10750,dry:145000,wet:235000,positive:10.45,rated:11.8,critical:26*Math.PI/180,inertia:.91}\n'
      const duel='const zf3={...zf2,dry:154000,wet:258000,positive:10.7,rated:12.1,inertia:.88}\n'
      // Match the visual sweep. The high-speed wing opens into a broader,
      // higher-lift wing before sweeping forward. Same engines in all phases.
      const relic=`const relicPolars=Array.from({length:101},(_,i)=>{
        const open=Math.min(i/55,1),forward=Math.max(0,(i-55)/45)
        return {...zf3,basic:11600,dry:165000,wet:269000,
          positive:9.7+open*.8+forward*.5,slope:4.31+open*.56+forward*.13,
          critical:(21+open*3+forward*3)*Math.PI/180,
          efficiency:.72+.12*open-.045*forward,cd0:.0201+.0031*open+.0011*forward,
          rise:.88-.055*open-.035*forward,inertia:.86+.13*open-.08*forward}
      })
      const interceptorPolars=relicPolars.map(v=>({...v,dry:217000,wet:356000,efficiency:v.efficiency+.055}))
      const shoulderPolars=interceptorPolars.map(v=>({...v,positive:v.positive+1.2,rated:13.5,
        slope:v.slope+.31,critical:v.critical+Math.PI/60,efficiency:v.efficiency+.025,wet:371000}))
      // R11: deployed forward surfaces maintain lift through a slice;
      // improved thrust recovery is shared by both difficulty settings.
      const breakPolars=shoulderPolars.map((v,i)=>({...v,dry:238000,wet:406000,
        inertia:v.inertia*.91,efficiency:v.efficiency+.035,slope:v.slope+.28*i/100,
        critical:v.critical+.028*i/100}))
      const relicPolar=a=>(a.inertial?breakPolars:a.shoulder?shoulderPolars:a.interceptor?interceptorPolars:relicPolars)[Math.round(100*Math.min(1,Math.max(a.sweep||0,0)))]
      `
      sub('export const designFor=',prefix.replace('\\n','\n')+revision+duel+relic+'export const designFor=')
      sub(':Design=>isE7(a)?',':Design=>a.relic?relicPolar(a):a.duel?zf3:a.aceMark===2?zf2:a.zf?zf:isE7(a)?')
      sub('const spec=aircraft[a.jet]','const spec=a.relic?relicPolar(a):a.duel?zf3:a.aceMark===2?zf2:a.zf?zf:aircraft[a.jet]')
      sub('=>isE7(a)?twistLimit','=>a.shoulder?13.5:a.duel?zf3.rated:a.aceMark===2?zf2.rated:a.zf?zf.rated:isE7(a)?twistLimit')
    }else{
      // Thrust-vectoring opens the normal angular-rate limiter for a brief,
      // energy-consuming manoeuvre. The original integrator still applies drag.
      sub('const targetPitch=pitchRate*(1-.23*a.tail)',
        'const targetPitch=(a.duel?pitchRate+(a.tactics.pitchDemand-pitchRate)*a.vectorBurn:'
        +'pitchRate+(a.vectorBurn||0)*Math.min(1.65,Math.max(0,(.70-alpha)*6)))*(1-.23*a.tail)')
      sub('pitch*(1-.52*a.tail)', '(a.duel?pitch+inertia[1]*a.tactics.extraMoment:pitch)*(1-.52*a.tail)')
      sub('yaw*(1-.62*a.tail)', '(a.drive?.yaw?yaw+inertia[2]*a.drive.yaw:yaw)*(1-.62*a.tail)')
      // Turning the nozzle trades forward thrust for pitch authority. Feed
      // this into the same two integration substeps as ordinary drag.
      // XF-01's brief R12 impulse is resolved in the instantaneous lift
      // and forward directions. Never replace the jet's pose or velocity.
      sub('const normal=(lift+pitchTrim)*pressure',
        'const wingForce=(lift+pitchTrim)*pressure,normal=a.drive&&a.drive.leg!=="idle"?counterLoad(a,wingForce):wingForce')
      sub('export function integrate(', `// Load relief through the active surfaces. Only lift is
        // unloaded. The wing still pays the full drag for its incidence.
        function counterLoad(a,wing){
          const requested=wing+a.drive.bend
          if(requested<=158)return requested
          const headroom=(a.stage===3?62:46)*(1-.56*a.wing)
          return 158+(requested-158)*headroom/(requested-158+headroom)
        }
        export function integrate(`)
      sub('const {thrust,resistance}=acceleration','let {thrust,resistance}=acceleration')
      sub('const wingDemand=','if(a.aceMark===2&&a.vectorBurn){thrust*=1-.26*a.vectorBurn;resistance+=v*.074*a.vectorBurn}\n  if(a.drive?.kick)thrust+=a.drive.kick;\n  if(a.shoulder&&a.tactics.mode===13)resistance+=pressure*1.12*sa*sa;\n  if(a.run?.leg==="reverse"&&v>175)resistance+=Math.min(1,(v-175)/34)*v*v*.00021;const wingDemand=')
    }
    return {loader:'ts',contents:code,resolveDir:dirname(path)}
  })
}

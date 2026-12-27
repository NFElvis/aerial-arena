import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
const src=fileURLToPath(new URL('../../src/',import.meta.url))

// E2 borrows the same stick instructor, surface servos, rigid-body solver
// and replay history as C1. Replace the force law in an isolated copy only.
// Anchors are checked once per bundle; fail closed if the source is revised.
function physicalController(source){
  let s=source.replaceAll('\r\n','\n')
  function at(text){
    const i=s.indexOf(text)
    if(i<0||i!==s.lastIndexOf(text))throw Error('E2 飞行接入点已变化 '+text)
    return i
  }
  function replace(key,value){
    const i=at(key)
    s=s.slice(0,i)+value+s.slice(i+key.length)
  }
  function block(begin,end,value=''){
    const i=at(begin),j=at(end)
    if(j<=i)throw Error('E2 飞行段落顺序已变化')
    s=s.slice(0,i)+value+s.slice(j)
  }
  block('const liftSlope=4.85', 'function pressurePerMass(',
    "import {designs,loading,trimAngle,liftSlope,liftAtZero,flapLift,stallSpeed,loadEnvelope} from './e2/model.ts'\n"+
    "import {integrate,controlTravel,incidenceGain,yawDamping,rudderRate,sideSlope} from './e2/forces.ts'\n"+
    "import {coordinate} from './e2/coordination.ts'\n"+
    "export {loadEnvelope,stallSpeed}\n")
  block('// Both the instructor and force integration','export function trimStart(')
  block('export function loadEnvelope(', '// Follow the pilot')
  replace('a.realistic=true','a.realistic=true\n  a.flightModel="E2";a.turnSlope=null')
  replace('pressurePerMass(a,v)*liftSlope/g','pressurePerMass(a,v)*liftSlope(a)/g')
  replace('pressure*liftSlope)','pressure*liftSlope(a))')
  replace('(liftAtZero+liftSlope*a.alpha)','(liftAtZero+.12*flapLift(a)+liftSlope(a)*a.alpha)')
  replace('const bankGoal=cursor?.goal??stickBank(side,vertical)',
    'const nominal=cursor?.goal??stickBank(side,vertical)\n'+
    '  const guide=coordinate(a,!hands&&!cursor&&!c.level,side,vertical,cosPath,limit,nominal)\n'+
    '  const bankGoal=guide?.direction??nominal')
  replace('  // Actuator dynamics and the inertia tensor already limit angular response.',
    '  if(guide)command-=guide.w*Math.max(0,command-guide.cap)')
  block('// Steady lift curves', 'export function advanceFlight(')
  replace('  a.stalled=Math.abs(a.alpha)>(a.stalled?12*rad:critical)',
    '  const critical=designs[a.jet].critical\n  a.stalled=Math.abs(a.alpha)>(a.stalled?critical-.006:critical)')
  if(/pullDrag|loadFade|extraLoad|v\/spec\.top/.test(s))throw Error('E2 仍包含旧版经验补偿')
  return s
}

function physicalCore(source){
  const s=source.replaceAll('\r\n','\n')
  const key='      const protect=floorCommand(a,clearance)\n'+
    '      a.lowAssist=protect>up+.025&&protect>-.2\n'+
    '      up=Math.max(up,protect)'
  if(s.split(key).length!==2)throw Error('E2 低空辅助接入点已变化')
  return "import {recovery} from './e2/recovery.ts'\nimport {maxRollRate} from './aero.ts'\n"+
    s.replace(key,'      const aid=recovery(a,maxRollRate(a,false),right,up,floorCommand(a,clearance))\n'+
      '      a.lowAssist=aid.active;right=aid.right;up=aid.up')
}

export const physicalFlight={name:'physical-flight',setup(build){
  const namespace='physical-flight'
  const resolve=file=>({path:join(src,file),namespace})
  build.onResolve({filter:/^arena:e2$/},()=>resolve('core.ts'))
  build.onResolve({filter:/^arena:e2-aero$/},()=>resolve('aero.ts'))
  build.onResolve({filter:/^\.\/(aero|flight|valley|fleetPilot|combatPilot)\.ts$/,namespace},a=>resolve(a.path))
  build.onLoad({filter:/\.ts$/,namespace},async({path})=>{
    const code=await readFile(path,'utf8')
    return {loader:'ts',resolveDir:src,watchFiles:[path],
      contents:path===join(src,'aero.ts')?physicalController(code):
        path===join(src,'core.ts')?physicalCore(code):code}
  })
}}

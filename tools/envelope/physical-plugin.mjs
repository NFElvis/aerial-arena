import {combatRevision} from './e6-plugin.mjs'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
const src=fileURLToPath(new URL('../../src/',import.meta.url))

// E2 borrows the same stick instructor, surface servos, rigid-body solver
// and replay history as C1. Replace the force law in an isolated copy only.
// Anchors are checked once per bundle; fail closed if the source is revised.
function physicalController(source,edition){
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
    "import {designFor,loading,trimAngle,liftSlope,liftAtZero,flapLift,stallSpeed,loadEnvelope} from './e2/model.ts'\n"+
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
    '  const critical=designFor(a).critical\n  a.stalled=Math.abs(a.alpha)>(a.stalled?critical-.006:critical)')
  if(/pullDrag|loadFade|extraLoad|v\/spec\.top/.test(s))throw Error('E2 仍包含旧版经验补偿')
  if(edition!=='e2'){
    s="import {bankRate,entryControl,pointingGain,entryBlend,rudderGain,followBank,trackDrag,supportTurn,trackingBlend} from './e3/response.ts'\n"+s
    replace('a.flightModel="E2"','a.flightModel="E3"')
    replace('clip(-bankError*6.8,-maxRoll,maxRoll)','bankRate(a,bankError,maxRoll)')
    replace('const yawAuthority=rudderRate*controlTravel(a)','const yawAuthority=rudderRate*controlTravel(a)*rudderGain(a)')
    replace('function trackPointer(a:Plane,c:Request|null,dt:number){',
      'function trackPointer(a:Plane,c:Request|null,dt:number){\n'+
      '  if(c&&entryBlend(a)>0)return trackDrag(a,c.sweep,c.drop,dt)')
    replace('const lead=(1-arc)*smooth((a.cursorRun-',
      "const lead=(a.jet==='falcon'?1:trackingBlend(a))*(1-arc)*smooth((a.cursorRun-")
    replace('goal:target*(1-brake)','goal:followBank(a,target,arc)*(1-brake)')
    replace('  const maxRoll=maxRollRate(a,bankControl||!!cursor)',
      '  if(cursor&&c.skyTarget)supportTurn(a,cursor)\n  const maxRoll=maxRollRate(a,bankControl||!!cursor)')
    const gain='quick?1.14+.14*smooth((Math.hypot(x,y)-.035)/.10):1'
    replace(gain,'('+gain+')*pointingGain(a,x,y)')
    replace('integrate(a,q,velocity,command,dt*.5)','integrate(a,q,velocity,command,dt*.5,entryControl)')
  }
  if(edition==='e4'||edition==='e5'){
    s="import {pilotControl,pitchInput,followGain,rollSupport} from './e4/control.ts'\n"+s
    replace('a.flightModel="E3"','a.flightModel="E4";a.pitchCenter=0')
    replace('  const maxRoll=maxRollRate(a,bankControl||!!cursor)',
      '  pitchInput(a,c)\n  const maxRoll=maxRollRate(a,bankControl||!!cursor)')
    replace('const target=rollAlone?1:0','const target=rollAlone?rollSupport(a):0')
    replace('*pointingGain(a,x,y)','*pointingGain(a,x,y)*followGain(a,x,y)')
    replace('dt*.5,entryControl)','dt*.5,pilotControl)')
  }
  if(edition==='e5'){
    replace('return rate*airframes[a.jet].roll','return rate*rollGain(a)*airframes[a.jet].roll')
    replace("import {moveFlaps} from './flaps.ts'", "import {moveFlaps,flapCommand} from './e5/flaps.ts'")
    replace("import {pilotControl,pitchInput,followGain,rollSupport} from './e4/control.ts'",
      "import {pilotControl,pilotInput,followGain,rollSupport,rollGain} from './e5/control.ts'")
    replace('a.flightModel="E4";a.pitchCenter=0',
      'a.flightModel="E5";a.pitchCenter=0;a.yawCenter=0;a.flapTrim=flapLift(a)')
    replace('  pitchInput(a,c)','  pilotInput(a,c)')
    replace('  a.rollInput=clip(rollRate/maxRoll)',
      '  command=flapCommand(a,command,base,pitch,!cursor&&!c.level&&!rolling&&!a.lowAssist)\n'+
      '  a.rollInput=clip(rollRate/maxRoll)')
  }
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

// Mount the E5 weapon schedule only inside its isolated graph. Both
// primary and paired shots must enter the same copy of projectiles.ts.
function equipment(source,armament){
  let s=source
  const changes=armament?[
    ['active?1:-.65','active?rampLength/tuning.spinTicks:-.65'],
    ['a.podBurst?3:podPause','a.podBurst?3:tuning.podPause'],
    ['a.burst?3:g.beat','a.burst?3:tuning.cadence[a.gun]'],
    ['rotary?5:6.2','rotary?5:tuning.pulseHeat']
  ]:[
    ['power:bolt?guns[gun].damage:0',"power:bolt?(gun==='heavy'?tuning.heavyDamage:guns[gun].damage):0"],
    ['piece.power=focusLevel(a)','piece.power=tuning.pulsePower(a.focusHits)'],
    ['(.0021+.000022*a.heat)','tuning.spread(a.heat)'],
    ['(k-spec.hold+7)','(k-tuning.echoTicks(p.card,spec.hold)+7)'],
    ['const arc=spec.turn*ease','const arc=tuning.turnScale(p.card)*spec.turn*ease']
  ]
  for(const [before,after]of changes){
    if(s.split(before).length!==2)throw Error('E5 装备接入点已变化 '+before)
    s=s.replace(before,after)
  }
  return "import * as tuning from './e5/weapons.ts'\n"+s
}

// Separate module graphs let the comparison fly two revisions in lockstep
// without any global switch or per-frame mutation of airframe data.
function register(build,edition){
  const namespace='physical-flight-'+edition
  const resolve=file=>({path:join(src,file),namespace})
  build.onResolve({filter:new RegExp('^arena:'+edition+'$')},()=>resolve('core.ts'))
  build.onResolve({filter:new RegExp('^arena:'+edition+'-aero$')},()=>resolve('aero.ts'))
  build.onResolve({filter:/^\.\/(aero|flight|valley|fleetPilot|combatPilot)\.ts$/,namespace},a=>resolve(a.path))
  const combat=edition==='e6'||edition==='e7'||edition==='e8'
  if(combat)build.onResolve({filter:/^\.\/(projectiles|fastTrack)\.ts$/,namespace},a=>resolve(a.path))
  if(edition==='e5')build.onResolve({filter:/^\.\/(armament|projectiles)\.ts$/,namespace},a=>resolve(a.path))
  build.onLoad({filter:/\.ts$/,namespace},async({path})=>{
    const code=await readFile(path,'utf8')
    if(combat){
      const file=path.slice(src.length)
      const source=file==='aero.ts'?physicalController(code,'e5'):file==='core.ts'?physicalCore(code):code
      return {loader:'ts',resolveDir:src,watchFiles:[path],contents:combatRevision(file,source,edition)}
    }
    return {loader:'ts',resolveDir:src,watchFiles:[path],
      contents:path===join(src,'aero.ts')?physicalController(code,edition):
        path===join(src,'core.ts')?physicalCore(code):
        path===join(src,'armament.ts')?equipment(code,true):
        path===join(src,'projectiles.ts')?equipment(code,false):code}
  })
}
export const physicalFlight={name:'physical-flight',setup(build){
  register(build,'e2')
  register(build,'e3')
  register(build,'e4')
  register(build,'e5')
  register(build,'e6')
  register(build,'e7')
  register(build,'e8')
}}

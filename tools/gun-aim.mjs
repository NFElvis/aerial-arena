// Evaluation only. Degrade fine pointing, never the simulated aircraft or a shot.
// Units: delay in BRAIN decisions, slew in deg/s, jitter in degrees per axis.
import {BRAIN,HZ,angle,clamp,toDeg} from '../src/core.ts'
import {guns} from '../src/catalog.ts'
import {aimRequest} from '../src/aero.ts'

export const pointing={
  steady:{delay:1,slew:60,jitter:.125},
  human:{delay:2,slew:45,jitter:.25},
  loose:{delay:3,slew:30,jitter:.5}
}
export const aimModes=['bot',...Object.keys(pointing)]
export const phases=12

// One controller per seat and match. Called once per BRAIN interval.
// Keep past directions in world angles so aircraft motion isn't applied twice.
export function gunAim(mode,phase){
  if(mode==='bot')return (_obs,cmd)=>cmd
  if(!Object.hasOwn(pointing,mode))throw Error('Unknown aim mode '+mode)
  const {delay,slew,jitter}=pointing[mode]
  const history=[],limit=slew/toDeg*BRAIN/HZ,amp=jitter/toDeg
  const offset=phase*2*Math.PI/phases
  let cursor
  return (obs,cmd)=>{
    const a=obs.self
    if(!obs.visible||obs.target.range>guns[a.gun].range+220||cmd.cursorX===undefined){
      history.length=0
      cursor=undefined
      return cmd
    }
    cursor??={x:-a.yaw,y:a.pitch}
    history.push({x:cmd.cursorX-a.yaw,y:cmd.cursorY+a.pitch})
    const desired=history.length>delay?history.shift():cursor
    const dx=angle(desired.x-cursor.x),dy=desired.y-cursor.y
    const scale=Math.min(1,limit/Math.max(1e-9,Math.hypot(dx,dy)))
    cursor={x:cursor.x+dx*scale,y:cursor.y+dy*scale}
    const tick=Math.round(obs.time*HZ)
    const x=angle(cursor.x+a.yaw)+amp*Math.sin(2*Math.PI*tick/37+offset)
    const y=cursor.y-a.pitch+amp*Math.sin(2*Math.PI*tick/23+5*offset)
    return {...cmd,...aimRequest(a,clamp(x,-.83,.83),clamp(y,-.32,.36),true)}
  }
}

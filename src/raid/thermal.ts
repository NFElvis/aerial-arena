import type {Component} from '../damage.ts'
import type {RaidPlane} from './types.ts'

// Only the reinforced XF-01 has a heat-spreading skin. Integrate the
// energy already delivered by the beam, after range and cloud attenuation.
// Both pilots can concentrate on the same panel. A sweeping hit still
// damages cold metal, and a steady beam eventually exceeds nominal dose.
export function heatPanel(a:RaidPlane,tick:number,part:Component,x:number,z:number,power:number){
  const section=part==='hull'?(z< -4?'nose':z<4?'spine':'rear'):
    part==='engine'||part==='tail'?part+(x<0?'L':'R'):part
  const panels=a.hotPanels??={}
  const last=panels[section]
  const prior=last?Math.max(0,last.dose-(tick-last.tick)*.21):0
  const dose=Math.min(25,prior+power)
  panels[section]={dose,tick}
  return .48+.60*(prior+dose)/50
}

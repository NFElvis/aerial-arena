import report from '../docs/reports/energy-e4.json' with {type:'json'}
import {create,HZ,step,toDeg} from './core.ts'
import {fleet,jetIds,type Airframe} from './fleet.ts'

// Frozen comparison measurements remain available for the older models.
export function measure(jet:Airframe,realistic:boolean){
  const spec=fleet[jet]
  const start=()=>create(true,0,{blue:{jet},physics:realistic?'realistic':undefined})
  const turn=start(),roll=start()
  for(let i=0;i<HZ;i++){
    step(turn,[{right:1},{}])
    step(roll,[{manual:true,right:1},{}])
  }
  const rate=realistic?roll.p[0].rollVelocity:2.85*spec.roll
  return [
    {label:realistic?'参考速度':'速度上限',value:Math.round(spec.top*3.6),unit:'km/h'},
    {label:'首秒转向',value:Math.round(-turn.p[0].yaw*toDeg),unit:'°'},
    {label:'滚转速度',value:Math.round(rate*toDeg),unit:'°/s'},
    {label:'连续加力',value:+(100/spec.drain).toFixed(1),unit:'秒'}
  ]
}
function sheet(rows:ReturnType<typeof measure>[]){
  return {rows,limits:rows[0].map((_,k)=>Math.max(...rows.map(stats=>stats[k].value)))}
}
const classic=sheet(jetIds.map(id=>measure(id,false)))
const physical=sheet(jetIds.map(id=>{
  const r=report.samples.find(x=>x.jet===id)!
  return [
    {label:'平飞极速',value:r.levelTopKmh,unit:'km/h'},
    {label:'瞬时转率',value:+r.burstRate.toFixed(1),unit:'°/s'},
    {label:'持续转率',value:+r.sustainRate.toFixed(1),unit:'°/s'},
    {label:'连续加力',value:+r.boostSec.toFixed(1),unit:'秒'}
  ]
}))
const table=(realistic:boolean)=>realistic?physical:classic
export const readout=(id:Airframe,realistic=false)=>table(realistic).rows[jetIds.indexOf(id)]
export const ratingLimits=(realistic=false)=>table(realistic).limits
export const maxima=classic.limits

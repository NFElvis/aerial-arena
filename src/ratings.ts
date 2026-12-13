import {create,HZ,step,toDeg} from './core.ts'
import {fleet,jetIds,type Airframe} from './fleet.ts'

// The displayed turn is measured with a one-second stick input on level
// ground in the game simulation. No hand-assigned star ratings.
export function readout(jet:Airframe){
  const spec=fleet[jet],s=create(true,0,{blue:{jet}})
  for(let i=0;i<HZ;i++)step(s,[{right:1},{}])
  return [
    {label:'速度上限',value:Math.round(spec.top*3.6),unit:'km/h'},
    {label:'首秒转向',value:Math.round(-s.p[0].yaw*toDeg),unit:'°'},
    {label:'滚转速度',value:Math.round(2.85*spec.roll*toDeg),unit:'°/s'},
    {label:'连续加力',value:+(100/spec.drain).toFixed(1),unit:'秒'}
  ]
}
const comparisons=jetIds.map(id=>readout(id))
export const maxima=comparisons[0].map((_,k)=>Math.max(...comparisons.map(stats=>stats[k].value)))

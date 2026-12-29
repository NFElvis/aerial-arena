import trial from '../docs/reports/energy-e7.json' with {type:'json'}
import {jetIds,type Airframe} from './fleet.ts'

// Precompute offline with tools/envelope. Never run 20 full manoeuvres
// on a player's first visit to the hangar. Use measured turns, not nominal rates.
type FlightCard=Pick<typeof trial.samples[number],
  'jet'|'heightM'|'gain3Kmh'|'slow180Sec'|'exit180Kmh'|'mouseReverseTicks'>
export function comparisonFor(profile:{hz:number,samples:FlightCard[],revision?:string}){
  const physical=['E2','E3','E4','E5','E6','E7','E8'].includes(profile.revision??''),height=physical?1500:1000
  const columns=[
    {heading:'增速',label:'三秒增速',unit:'km/h',hint:'从 666 km/h 全油门直飞三秒的速度增量'},
    {heading:'掉头',label:'低速掉头',unit:'秒',hint:'从 450 km/h 改变航迹 180° 的用时'},
    {heading:'出弯',label:'出弯速度',unit:'km/h',hint:'从 '+(physical?916:666)+' km/h 改变航迹 180° 后的速度'},
    {heading:'反打',label:'反向压坡',unit:'秒',hint:'从 666 km/h 右倾 45° 到左倾 45° 的用时'}
  ]
  const scores=jetIds.map(id=>{
    const x=profile.samples.find(s=>s.jet===id&&s.heightM===height)!
    return [Math.round(x.gain3Kmh),+x.slow180Sec.toFixed(2),Math.round(x.exit180Kmh),
      +(x.mouseReverseTicks/profile.hz).toFixed(2)]
  })
  return (id:Airframe)=>{
    const selected=scores[jetIds.indexOf(id)]
    return columns.map((column,i)=>{
      const value=selected[i],times=column.unit==='秒'
      const limit=(times?Math.min:Math.max)(...scores.map(row=>row[i]))
      return {...column,value,text:times?value.toFixed(2):String(value),peak:value===limit,
        ratio:times?limit/value:value/limit}
    })
  }
}
export const flightComparison=comparisonFor(trial)

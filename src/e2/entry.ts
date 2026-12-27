import type {Match,Plane} from '../core.ts'

export type TestPoint={height:number,kmh:number}
export const comparisonStart:TestPoint={height:1500,kmh:916}

// Public practice link. The speed is a test condition, never a live
// control. Ignore malformed values and preserve old 916 km/h shortcuts.
export function linkedTestPoint(link:URLSearchParams):TestPoint|undefined{
  if(link.get('fly')!=='free'||link.get('map')!=='coast'||link.get('start')!=='entry'||
    (link.get('physics')??'realistic')!=='realistic')return
  const value=link.get('kmh')??'',kmh=Number(value)
  if(!/^[1-9]\d{2,3}$/.test(value)||kmh<150||kmh>1500)return comparisonStart
  return {...comparisonStart,kmh}
}

// A hangar flight always starts on the same safe heading in free flight.
// A competition, a live duel or a replay in progress must never be moved.
export function setTestPoint(s:Match,point:TestPoint,trim:(a:Plane)=>void){
  if(!s.free||s.court||s.tick!==0||s.p[0].map!=='coast'||!s.p[0].realistic)
    throw Error('只能设置云岬群岛自由试飞的起点')
  const {height,kmh}=point
  if(!Number.isFinite(height+kmh)||height<500||height>3000||kmh<150||kmh>1500)
    throw Error('试飞起点超出机动曲线范围')
  const a=s.p[0]
  Object.assign(a,{x:0,y:height,z:1370,yaw:0,speed:kmh/3.6,throttle:1,lever:1})
  trim(a)
}

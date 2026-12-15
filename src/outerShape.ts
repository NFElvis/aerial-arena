import type {Airframe} from './fleet.ts'
import {wings,sectionAt} from './planform.ts'

// Visual design only, in the existing local scene coordinates. The rules,
// contact model, HUD and replay continue to use planform.ts. Tail values
// include visible trim or moving tips in the neutral showroom pose.
type Exterior={
  nose:number,tail:number,cap:number,
  glass:[centre:number,halfWidth:number,foreAft:number,rise:number,seat:number]
}
export const exterior:Record<Airframe,Exterior>={
  falcon:{nose:-11.24,tail:7.78,cap:-8.32,glass:[-5.22,.548,.783,.666,.861]},
  wisp:{nose:-10.57,tail:6.457,cap:-7.721,glass:[-4.95,.482,.663,.593,.759]},
  volt:{nose:-12.65,tail:8.38,cap:-9.19,glass:[-6.12,.51,.815,.588,.786]},
  orca:{nose:-9.65,tail:8.12,cap:-7.27,glass:[-4.21,.622,.773,.718,1.083]},
  raven:{nose:-12.31,tail:7.078,cap:-8.979,glass:[-6.014,.551,.77,.644,.824]}
}

// Identical projection for the painted top, separate fittings and the
// upper half of the continuous hull. The bottom uses developed UVs.
export function paintExtent(id:Airframe){
  const half=wings[id].at(-1)![0],start=exterior[id].nose-.32
  return {half,start,width:2*half+.72,length:exterior[id].tail-start+.4}
}

// Sample the bend at exactly the same span in the static mesh, trim line
// and far silhouette. Copy the list; planform is shared with the simulation.
const elbow=3.86
export const skinRows={...wings,wisp:[...wings.wisp,sectionAt('wisp',elbow)].sort((a,b)=>a[0]-b[0])}

// Pull the light aircraft's inboard leading edge away from the foreplane.
// Blend only the front half of the skin. The trailing cut-outs, animated
// surfaces and the entire outboard panel keep their authored coordinates.
export function leadingSetback(id:Airframe,x:number,chord:number){
  if(id!=='wisp'||x>=elbow||chord>=.49)return 0
  const span=Math.min(1,(elbow-x)/(elbow-wings.wisp[0][0])),u=chord/.49
  return .94*span*(1-u*u*(3-2*u))
}

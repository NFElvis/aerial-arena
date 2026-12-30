// XF-01. Metres in aircraft coordinates. +X starboard, +Y up, -Z forward.
// No rendering dependencies. The launch points are all on the fixed box
// spar and intake fairings, clear of the two moving wing gloves.
import type {XFPoint,XFSection} from './aceModelLayout.ts'
export const X01_Muzzle:XFPoint=[2.13,-.36,-9.47]
export const X01_Nozzle:XFPoint=[2.51,-.19,15.68]
export const X01_Special:XFPoint[]=[[-.79,-2.08,-2.68],[.79,-2.08,-2.68]]
// Independently lowered air-burst tray. The middle tube fires first.
export const X01_Fence:XFPoint[]=[
  [0,-2.19,-4.524],[-.476,-2.164,-4.452],[.476,-2.164,-4.452],
  [-.952,-2.139,-4.389],[.952,-2.139,-4.389]
]
export const X01_Salvo:XFPoint[]=[
  [-3.18,.54,-4.94],[3.18,.54,-4.94],[-3.67,.56,-4.61],[3.67,.56,-4.61],
  [-4.16,.58,-4.28],[4.16,.58,-4.28]
]
export const X01_Racks:XFPoint[]=[
  [-1.03,-2.08,-3.48],[1.03,-2.08,-3.48],[-1.04,-2.08,.37],[1.04,-2.08,.37],
  [-4.53,-1.09,.88],[4.53,-1.09,.88],[-3.92,-1.41,4.28],[3.92,-1.41,4.28]
]
export const X01_Pivot:XFPoint=[5.18,.12,2.43]
export const X01_Wing:XFSection[]=[
  [4.99,-.39,5.74,.12,.39],[6.96,-.57,5.88,.16,.346],[9.94,.07,5.45,.265,.24],
  [12.13,.57,5.05,.35,.201],[12.66,.67,4.78,.37,.18],[16.84,2.46,3.94,.57,.115],[18.18,2.97,3.55,.67,.056]
]
export const x01Sweep=(u:number)=>u<=.55?.926-(.876/.55)*Math.max(0,u):.05-(.658/.45)*Math.min(.45,u-.55)
export function x01Point(sweep:number,side:number,x:number,y:number,z:number):XFPoint{
  const [X,,Z]=X01_Pivot,angle=x01Sweep(sweep),c=Math.cos(angle),s=Math.sin(angle)
  return [side*(X+c*(x-X)-s*(z-Z)),y,Z+s*(x-X)+c*(z-Z)]
}
export const x01Tip=(sweep:number,side:number):XFPoint=>x01Point(sweep,side,18.18,.67,3.23)


// Pressure shell from radome to the narrow exhaust divider. Separate
// booms aft of the waist keep the trough between the two engines empty.
// z, half breadth, keel, upper extent including the windscreen.
export const X01_Body:[number,number,number,number][]=[
  [-22.1,.04,-.15,-.09],[-21.45,.25,-.31,.08],[-19.84,.71,-.59,.44],
  [-17.43,1.124,-.86,.78],[-15.3,1.411,-1.12,1.106],[-14.05,1.564,-1.25,1.72],
  [-12.17,1.696,-1.39,2.14],[-10.18,1.826,-1.47,2.278],[-8.3,2.018,-1.535,2.194],
  [-6.75,2.178,-1.59,1.855],[-5.2,2.573,-1.625,1.375],[-2.07,3.105,-1.69,1.292],
  [1.21,3.156,-1.645,1.18],[4.446,3.061,-1.512,1.13],[7.841,2.91,-1.25,.99],
  [10.74,2.48,-.927,.754],[12.3,1.66,-.65,.49],[13.49,.601,-.44,.321],[14.01,.256,-.139,.183]
]
// z, x, y, half breadth, upper and lower height. +X engine.
export const X01_Engine:[number,number,number,number,number,number][]=[
  [-7.36,2.59,-.605,.788,.632,.656],[-5.95,2.71,-.37,1.026,.8,.982],
  [-4.12,2.94,-.177,1.14,1.024,1.262],[-1.29,2.95,-.12,1.29,1.392,1.327],
  [1.46,2.817,-.082,1.497,1.512,1.428],[5.52,2.648,-.083,1.563,1.594,1.535],
  [8.58,2.55,-.11,1.486,1.518,1.469],[10.58,2.51,-.141,1.39,1.396,1.353],
  [12.3,2.51,-.19,1.257,1.271,1.247],[13.42,2.51,-.19,1.221,1.172,1.172],
  [15.68,2.51,-.19,.962,.966,.966]
]
export const X01_Glove:XFSection[]=[
  [1.53,-11.22,9.22,.12,.364],[2.38,-8.31,9.55,.12,.475],[3.93,-5.113,9.59,.137,.62],
  [5.58,-2.422,6.91,.145,.587],[6.38,-.793,5.894,.164,.421],[6.945,.478,4.178,.18,.252]
]
export const X01_Tail:XFSection[]=[
  [3.29,9.72,15.265,-.332,.249],[4.146,9.64,16.55,-.325,.228],[5.06,10.09,16.19,-.271,.183],
  [8.05,13.728,15.74,-.148,.071]
]
export const X01_Fin:XFSection[]=[
  [3.601,5.361,13.03,.581,.207],[4.02,7.74,13.816,2.702,.165],
  [4.33,10.751,14.48,4.913,.091],[4.522,13.078,14.912,5.994,.052]
]
export function x01Split(u:number){
  const k=Math.min(1,Math.max(0,(u-.55)/.45))
  return k*k*(3-2*k)
}
export function x01Fin(u:number,side:number,x:number,y:number,z:number):XFPoint{
  const [X,,,Y]=X01_Fin[0],theta=x01Split(u)*.747,c=Math.cos(theta),s=Math.sin(theta)
  return [side*(X+c*(x-X)+s*(y-Y)),Y-s*(x-X)+c*(y-Y),z]
}
// Nine shadow tiles, sharing endpoint and middle positions with the
// finer hull-query cache. These values land exactly on the three rest stops.
export const X01_Tiles=9
export const x01Index=(u:number,steps:number)=>Math.round(Math.min(1,Math.max(0,u<=.55?u/.55*.5:.5+(u-.55)/.9))*steps)
export const x01Pose=(i:number,steps:number)=>i<=steps/2?i*1.1/steps:.55+(i/steps-.5)*.9

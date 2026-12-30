// XF-27. Shared render / hit-test stations in metres. X starboard, Y up,
// negative Z forward. These numbers are independent of the R1 Raven.
export const XF_Nose=-14.1, XF_End=10.4
export type XFPoint=[x:number,y:number,z:number]
export const XF_Muzzle:XFPoint=[1.38,.24,-7.65]
export const XF_Nozzle:XFPoint=[1.64,-.12,9.57]
export const XF_Special:XFPoint[]=[[-.66,-1.88,-1.95],[.66,-1.88,-1.95]]
// z, half breadth, bottom, top. Upper bound includes the canopy.
export const XF_Body:[number,number,number,number][]=[
  [XF_Nose,.026,-.08,-.05],[-13.55,.18,-.18,.06],[-12,.57,-.46,.42],
  [-10.3,.89,-.72,.74],[-9.2,1.12,-.83,1.02],[-8.2,1.46,-.93,1.79],
  [-7,1.86,-1.02,2.13],[-5.8,2.25,-1.1,2.04],[-4.6,2.68,-1.47,1.7],
  [-3.2,3.08,-1.58,1.42],[-.8,3.26,-1.61,1.42],[1.6,3.27,-1.53,1.38],
  [4.35,3.12,-1.28,1.19],[6.8,2.97,-1.12,.99],[8.46,2.75,-.95,.77],
  [9.57,2.69,-.78,.49]
]
// x, leading z, trailing z, centre y, half thickness. Mirror left/right.
export type XFSection=[number,number,number,number,number]
export const XF_Wing:XFSection[]=[
  [2.30,-5.1,6.3,.19,.64],[3.62,-3.69,6.25,.22,.43],
  [5.18,-1.48,5.21,.24,.29],[6.25,-.13,5.54,.26,.235],
  [8.7,2.65,4.36,.38,.13],[9.8,3.5,4.48,.42,.076]
]
export const XF_Tail:XFSection[]=[
  [2.2,5.36,9.64,.23,.23],[3.51,5.86,10.4,.24,.16],
  [5.75,8.41,9.58,.41,.069]
]
export const XF_Fin:XFSection[]=[
  [2.22,2.49,7.5,.68,.26],[3.14,4.32,8.12,2.0,.17],[4.84,7.15,8.9,4.45,.068]
]
// Same order as the stock string, port/starboard pairs from the tips inward.
export const XF_Racks:XFPoint[]=[
  [-8.1,-.49,3.19],[8.1,-.49,3.19],[-6.56,-.66,2.84],[6.56,-.66,2.84],
  [-5.04,-.77,1.86],[5.04,-.77,1.86],[-3.79,-.95,1.16],[3.79,-.95,1.16]
]

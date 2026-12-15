// Pilot's eye at the origin. Local -Z is ahead, distances in game metres.
// Build-time geometry and the live panel use the same design references.
export type CabinPoint=[number,number,number]
export const canopyRail:CabinPoint[]=[
  [.765,-.336,-.487],[.768,-.148,-.521],[.735,-.014,-.552],
  [.664,.127,-.593],[.533,.246,-.626],[.361,.334,-.658],[.181,.384,-.673],[0,.399,-.68]
]
// The crown is a shallow arc with a rounded step into the side clips.
const edge:[number,number][]=[
  [.203,-.243],[.343,-.062],[.351,-.031],[.351,.149],[.348,.193],[.335,.226],[.289,.292],
  [.263,.316],[.224,.33],[.162,.337],[.083,.341]
]
const point=(x:number,y:number):CabinPoint=>[x,y,-1.042-.276*y]
export const combiner:CabinPoint[]=[
  ...edge.map(([x,y])=>point(-x,y)),point(0,.342),...edge.slice().reverse().map(([x,y])=>point(x,y))
]

export const display={
  // A recessed flight computer and a small auxiliary horizon high on
  // the brow, two larger sloping multifunction panels below the sightline.
  computer:{x:0,y:-.345,z:-.823,width:.239,height:.128},
  horizon:{x:-.313,y:-.404,z:-.847,width:.140,height:.14},
  power:{x:0,y:-.504,z:-.834,width:.255,height:.105},
  nav:{x:-.329,y:-.655,z:-.866,width:.275,height:.232},
  systems:{x:.329,y:-.655,z:-.866,width:.275,height:.232}
}
export type Panel=typeof display.computer
export const plateY=-.232
export const panelKeyX=.148
export const keyRows=[-.301,-.345,-.389]
export const keyGrid={x:.243,y:-.357,dx:.047,dy:.043}
// Project only the surfaces seen from the pilot's eye into the baked
// ambient map. The full 360-degree sides keep their own vertex lighting.
export const bakeView={width:2048,height:1280,scale:800}

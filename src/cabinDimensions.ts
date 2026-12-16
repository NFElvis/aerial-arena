import {Euler,Matrix4,Vector3} from 'three'
import type {Airframe} from './fleet.ts'

// Pilot's eye at the origin. Local -Z is ahead, distances in game metres.
// Build-time geometry and the live panel use the same design references.
export type CabinPoint=[number,number,number]
export const stickPivot:CabinPoint=[0,-.74,-.518]
export const bellows=[.008,.096] as const
// Two equal hanging links support each footplate. Both lower bearings
// move by the same vector so the contact face keeps its angle.
export const pedalMount={x:.145,y:-.578,front:-.719,rear:-.651,length:.138,travel:.055}
export const knobX=.054
export const pedalFace={x:.244,y:pedalMount.y-pedalMount.length,z:-.661,pitch:-.51}
export function pedalMotion(input:number,out:Vector3){
  const {travel,length}=pedalMount
  const dz=-Math.max(-1,Math.min(1,input))*travel
  return out.set(dz/length,length-Math.sqrt(length*length-dz*dz),dz)
}
// Position of the joint, followed by grip scale. The compact Wisp
// mounts a short column on the right console.
export const stickFit:Record<Airframe,[number,number,number,number]>={
  falcon:[...stickPivot,1],wisp:[.531,-.54,-.486,.606],
  volt:[0,-.75,-.522,1.015],orca:[0,-.764,-.52,1.075],raven:[0,-.728,-.508,.951]
}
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

export type Panel={x:number;y:number;z:number;width:number;height:number;pitch?:number;yaw?:number}
const monitor=(side:number)=>({
  x:side*.598,y:-.323,z:-.776,width:.248,height:.206,pitch:-.21,yaw:-side*.29
})
// The castings, recessed LCDs, cover glass and HUD visibility checks all
// use this same local frame. The screen plane is at local z = 0.
export function panelMount(p:Panel){
  return new Matrix4().makeRotationFromEuler(new Euler(p.pitch??0,p.yaw??0,0,'YXZ'))
    .setPosition(p.x,p.y,p.z)
}
export const display={
  // A recessed flight computer and a small auxiliary horizon high on
  // the brow, two larger sloping multifunction panels below the sightline.
  computer:{x:0,y:-.345,z:-.823,width:.239,height:.128},
  horizon:{x:-.313,y:-.404,z:-.847,width:.140,height:.14},
  power:{x:0,y:-.504,z:-.834,width:.255,height:.105},
  nav:monitor(-1),
  systems:monitor(1)
}
// The Wisp's flush centre screen covers the two key columns. The Volt's
// boxed attitude indicator sits forward of the circular backup housing.
export const wideComputer={x:0,y:-.323,z:-.751,width:.331,height:.124}
export const digitalHorizon={x:-.297,y:-.385,z:-.799,width:.142,height:.142}
export function instruments(jet:Airframe){
  return {...display,computer:jet==='wisp'?wideComputer:display.computer,
    horizon:jet==='volt'?digitalHorizon:display.horizon}
}
type Reading='speed'|'altitude'|'climb'|'load'
export type Auxiliary=Panel&{reading:Reading;round:boolean}
const instrument=(x:number,reading:Reading,round=true,w=.09,h=w):Auxiliary=>
  ({x,y:-.602,z:-.813,width:w,height:h,reading,round})
export const auxiliary:Record<Airframe,Auxiliary[]>={
  falcon:[],
  wisp:[instrument(-.33,'speed',false,.165,.082)],
  volt:[instrument(-.33,'speed',false,.174,.082),instrument(.33,'altitude',false,.174,.082)],
  orca:[instrument(-.35,'climb',true,.099),instrument(.35,'load',true,.099)],
  raven:[instrument(-.383,'load'),instrument(-.273,'climb'),
    {...instrument(.28,'speed',true,.126),y:-.401,z:-.789},
    {...instrument(.38,'altitude',true,.068),y:-.454,z:-.789}]
}
function corners(p:Panel){
  const m=panelMount(p)
  return [[1,1],[1,-1],[-1,1],[-1,-1]].map(([x,y])=>
    new Vector3(x*p.width*.46,y*p.height*.46,0).applyMatrix4(m))
}
const readout={nav:corners(display.nav),systems:corners(display.systems)}
const pointInView=new Vector3()
// Cockpit is a camera child. Its local matrix already contains the exact
// head motion and turn used to render this frame, including paused replays.
export function visibleMonitor(which:keyof typeof readout,cabin:Matrix4,focal:number,
                               w:number,h:number,usableHeight=h){
  let top=h,bottom=0,left=w,right=0
  for(const point of readout[which]){
    const v=pointInView.copy(point).applyMatrix4(cabin)
    if(v.z>=-.04)return
    const x=w*.5-v.x*focal/v.z,y=h*.5+v.y*focal/v.z
    if(x<2||x>w-2||y<2||y>usableHeight-2)return
    top=Math.min(top,y);bottom=Math.max(bottom,y)
    left=Math.min(left,x);right=Math.max(right,x)
  }
  if(right-left>=96&&bottom-top>=78)return {top,bottom,left,right}
}
export const plateY=-.232
export const panelKeyX=.148
export const keyRows=[-.301,-.345,-.389]
export const keyGrid={x:.243,y:-.357,dx:.047,dy:.043}
export const consoleRows=[-.533,-.204,.125]
// Project only the surfaces seen from the pilot's eye into the baked
// ambient map. The full 360-degree sides keep their own vertex lighting.
export const bakeView={width:2048,height:1280,scale:800}

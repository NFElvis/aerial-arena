import * as T from 'three'
import {Assembly,finish} from './cabinBuilder.mjs'
import {pedalFace,pedalMount} from '../src/cabinDimensions.ts'

const black=finish(0x111111,.96,.02,0)
const iron=finish(0x444546,.56,.55,.51)
const steel=finish(0x73726d,.51,.73,.67)
const edge=finish(0xaea493,.45,.76,.67)
const grip=finish(0x34302d,.9,.04,.11)
const tread=finish(0x595957,.77,.31,.51)
const horiz=Math.PI/2

function link(b,side,z){
  const {x,y,length}=pedalMount
  const a=x*side
  b.box(iron,[a,y-length/2,z],.022,length,.028,.005)
  b.box(steel,[a,y-length/2,z+.0135],.014,length-.034,.003,.0015)
  b.box(black,[a,y-length/2,z+.0155],.007,length-.054,.002,.0009)
  // The caps turn with the arm, the pin at the top stays on the rail.
  for(const h of [y,y-length]){
    b.barrel(iron,[a,h,z],.021,.027,.021,20,0,horiz)
    b.barrel(steel,[a+.016*side,h,z],.015,.006,.015,16,0,horiz)
    b.barrel(edge,[a+.02*side,h,z],.008,.005,.008,6,0,horiz)
  }
}

function carriage(b,side){
  const {x,y,z,pitch}=pedalFace,{x:arm,front,rear}=pedalMount
  const centre=x*side
  // A side yoke ties the two lower pins to the back of the pad. The
  // nearest edge under the sole is flush, all hardware stays behind it.
  b.box(steel,[side*(arm+.016),y,(front+rear)/2],.01,.027,rear-front+.022,.004)
  for(const depth of [front,rear])
    b.barrel(iron,[side*(arm+.015),y,depth],.011,.045,.011,16,0,horiz)
  b.barrel(iron,[centre,y,front],.016,.183,.016,18,0,horiz)
  for(const d of [-1,1]){
    b.barrel(steel,[centre+.058*d,y,front],.021,.021,.021,16,0,horiz)
    b.box(iron,[centre+.058*d,y,z-.038],.026,.044,.052,.006,0,pitch)
  }
  b.mounted(new T.Matrix4().makeRotationX(pitch).setPosition(centre,y,z),()=>{
    const shape=[[-.08,-.043],[-.071,.062],[-.056,.077],[.056,.077],[.071,.062],
      [.08,-.043],[.069,-.054],[-.069,-.054]]
    b.plate(iron,shape,.003,.02,.0035)
    b.plate(black,shape.map(([a,b])=>[a*.94,b*.94]),.005,.003)
    const plate=new T.Shape(shape.map(([a,b])=>new T.Vector2(a*.92,b*.91)))
    for(let i=-2;i<=2;i++){
      const x=i*.025,h=.034-.0045*Math.abs(i)
      const slot=new T.Path()
      slot.absarc(x,.009+h,.0075,0,Math.PI,false)
      slot.absarc(x,.009-h,.0075,Math.PI,2*Math.PI,false)
      slot.closePath()
      plate.holes.push(slot)
    }
    b.add(tread,new T.ExtrudeGeometry(plate,{depth:.008,bevelThickness:.0014,bevelSize:.001,
      bevelSegments:1,curveSegments:4}).translate(0,0,.0055))
    b.box(steel,[0,-.045,.01],.145,.014,.012,.003)
    b.box(edge,[0,-.048,.015],.131,.004,.003,.0008)
    b.box(grip,[0,.061,.014],.113,.012,.006,.002)
    for(const d of [-1,1]){
      b.barrel(edge,[.061*d,-.044,.016],.0045,.002,.004,10)
      b.barrel(black,[.061*d,-.044,.0172],.002,.0008,.002,6)
      b.barrel(steel,[.059*d,.052,.015],.0032,.002,.003,8)
    }
  })
}

// A single draw for the four arms and two moving platforms. Each band
// remembers the axis of its own upper bearing or the common translation.
export function pedalAssembly(){
  const b=new Assembly(),ends=[]
  for(const z of [pedalMount.front,pedalMount.rear]){
    for(const side of [-1,1])link(b,side,z)
    ends.push(b.pos.length/3)
  }
  for(const side of [-1,1])carriage(b,side)
  return {data:b.build(),ends}
}

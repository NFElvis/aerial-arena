import type {Airframe} from './fleet.ts'

// Model-space centres at the exhaust lip. Width and height scale the
// cross-section independently of the petal length and the engine station.
// A power of 2 gives a round section, higher values round off a rectangle.
type Nozzle={x:number,y:number,z:number,width:number,height:number,length:number,power:number}
export const nozzles:Record<Airframe,Nozzle>={
  falcon:{x:1.23, y:.04, z:7.27,width:.895,height:.538,length:1,   power:3.8},
  wisp:  {x:0,    y:.005,z:6.38,width:.907,height:.907,length:1.16,power:2},
  volt:  {x:1.145,y:.04, z:8.31,width:.934,height:.758,length:1.06,power:2.5},
  orca:  {x:1.145,y:.025,z:7.38,width:1.00,height:.967,length:1.10,power:2},
  raven: {x:1.23, y:.033,z:7.01,width:.917,height:.804,length:1.02,power:2.9}
}

// Project a unit circle onto the chosen cross-section, without rotating
// its vanes. Shared by the engine, the aft fairing and the distant model.
export function rimFactor(x:number,y:number,power:number){
  if(power===2)return 1
  const d=(Math.abs(x)**power+Math.abs(y)**power)**(1/power)
  return d>1e-7?Math.hypot(x,y)/d:1
}

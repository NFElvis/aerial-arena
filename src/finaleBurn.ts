import type {Airframe} from './fleet.ts'
import {fleet} from './fleet.ts'
import {filmRandom} from './finaleAtmosphere.ts'

const smooth=(t:number)=>{const s=Math.max(0,Math.min(1,t));return s*s*(3-2*s)}
// Off-axis skin creases, not the aligned exhaust outlets. x is mirrored
// according to the existing failed side. These are purely visual anchors.
const breaks:Record<Airframe,readonly [number,number,number]>={
  falcon:[1.73,.42,4.92],wisp:[.78,.52,4.17],volt:[1.85,.39,5.37],
  orca:[2.20,.47,5.25],raven:[1.91,.41,4.78]
}
export type BurnPatch=(birth:number,x:number,y:number,z:number,d:number,heat:number,alpha:number,grain:number)=>void
export function burnPatches(id:Airframe,side:number,time:number,limit:number,seed:number,quiet:boolean,patch:BurnPatch){
  const [x,y,z]=breaks[id],scale=fleet[id].distance
  // Two broad torn-edge flows and a smaller displaced source. They thicken
  // at different speeds and break apart behind the casing.
  for(let k=0;k<3;k++){
    const step=.0042,span=[.074,.046,.029][k],push=[.86,.33,.61][k],last=Math.floor(time/step)+1
    for(let j=Math.ceil(span/step)+1;j>=0;j--){
      const cell=last-j,salt=seed+k*345+cell*3
      // Fixed subframe offsets: nearby ribbons no longer stamp a grid,
      // but the same tuft is visible after a reverse seek.
      const birth=(cell+(filmRandom(salt+83)-.5)*.58)*step,age=time-birth
      if(birth<0||birth>limit||age<0||age>=span)continue
      const h=age/span
      const boot=.5+.5*Math.sin(birth*(15+k*3)+seed*.27+k*4)
      const wav=.5+.5*Math.sin(birth*(35+k*7)+k*2.9+seed*.04)
      const breathing=quiet?.72:(.40+.60*smooth(.71*boot+.29*wav))
      const t=.68*filmRandom(salt+28)+.32
      const lump=smooth(h/.15)*(1-smooth(h))
      const grain=filmRandom(salt+91)
      const fold=(filmRandom(salt+69)-.5)*(.31+.67*h)
      const offset=push*(.22*h+h*h)*(.7+t)
      const a=k===0?.33:k===1?.72:-.53
      const b=k===0?.42:k===1?-.67:.18
      const width=(1.66+h*(1.47+t*.90))*(k===2?.68:1)*(.78+.36*grain)
      patch(birth,side*(x+a+offset*1.55+fold)*scale,(y+b+offset-fold*.68)*scale,
        (z-(k===1?.89:0)+h*(k===0?1.7:.45)+fold*.37)*scale,width,
        breathing*(1-h)*(.57+.41*t),lump*breathing*(k===0?.45:.32),grain)
    }
  }
}

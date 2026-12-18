import type {Arena} from './catalog.ts'

// Public geography, independent of the aircraft, sign-up order and pilots.
// Ends are points in world space, not waypoints either aircraft must follow.
// Half width is a private lateral offset. Both ends have the same distribution.
type Run=[ax:number,az:number,bx:number,bz:number,height:number,width:number]
export const approaches:Record<Arena,readonly [Run,Run,Run,Run]>={
  coast:[
    [0,3440,0,-3440,700,230],
    [5100,-350,-510,-4270,650,175],
    [1300,3570,415,-3180,290,140],
    [-2100,4680,340,-1590,235,115]
  ],
  canyon:[
    [-460,3990,355,-2870,560,150],
    [375,4100,165,-2970,410,135],
    [-170,3990,-215,-3020,300,118],
    [2860,2850,3040,-3960,956,86]
  ],
  fjord:[
    [390,3350,-340,-3500,515,160],
    [750,3400,-380,-3400,310,125],
    [431,3523,-1329,-3045,450,110],
    [-1410,-4100,-3300,2580,1395,120]
  ],
  city:[
    [-500,3440,-280,-3450,340,145],
    [-2664,3975,102,-2237,275,80],
    [120,4513,1184,-2204,310,82],
    [-2318,3195,2490,-1613,350,90]
  ],
  caldera:[
    [-580,3330,150,-3440,745,180],
    [5105,-1238,-1685,-882,710,155],
    [2270,2540,490,-4030,610,155],
    [540,3640,-5080,-360,550,150]
  ],
  pillars:[
    [85,3440,-80,-3440,745,130],
    [-220,3740,90,-3510,855,105],
    [3204,1370,-3219,-1096,1340,95],
    [-95,3650,-160,-3620,940,125]
  ]
}

export function startPair(map:Arena,blue:number,red:number){
  // The top byte sets a public lane, its orientation and equal altitude.
  // The remaining three bytes per side are independent. Never infer one
  // private start from the other, even while both pilots are behind a peak.
  const common=blue>>>24
  const [x,z,u,w,h,width]=approaches[map][(common>>1)&3]
  const height=h+((common>>>3)-15.5)*2
  const yaw=Math.atan2(x-u,z-w),cs=Math.cos(yaw),sn=Math.sin(yaw)
  function end(far:boolean,n:number){
    const along=(((n>>>8)&255)/255-.5)*160
    const across=((n&255)/255-.5)*2*width
    const offset=(((n>>>16)&255)/255-.5)*.064
    return {x:(far?u:x)+across*cs+along*sn,z:(far?w:z)-across*sn+along*cs,
      y:height,yaw:yaw+(far?Math.PI:0)+offset}
  }
  return [end(!!(common&1),blue),end(!(common&1),red)] as const
}

function hash(n:number){
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return (n^(n>>>16))>>>0
}
export function playDraw(seed:number){
  return [hash(seed^0x3458912),hash(seed^0xe5a31489)] as const
}
export function playStart(map:Arena,seed:number){
  return startPair(map,...playDraw(seed))
}

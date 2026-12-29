import {wings} from '../planform.ts'
import type {Airframe} from '../fleet.ts'
import type {Plane} from '../core.ts'
import {smooth} from '../e4/limits.ts'
import {isE7} from './revision.ts'

// Integrate the same exposed wing panels used for the skin and hit test.
// The area fraction omits non-lifting fairings/strakes and calibrates the
// effective reference area. The swept outer panel carries the aileron.
function shape(jet:Airframe,fraction:number){
  const stations=wings[jet]
  let exposed=0
  for(let i=1;i<stations.length;i++){
    const [x,l,t]=stations[i-1],[xx,ll,tt]=stations[i]
    exposed+=(xx-x)*(t-l+tt-ll)
  }
  const quarter=([,l,t]:number[])=>.75*l+.25*t
  const inner=stations[1],tip=stations.at(-1)!
  const sweep=Math.atan2(quarter(tip)-quarter(inner),tip[0]-inner[0])
  const area=exposed*fraction,span=tip[0]*2
  return {span,area,sweep,aspect:span*span/area}
}
const rad=Math.PI/180
// Game estimates for fictional jets, not specifications of the references.
// Roll inertia, control power, attainable lift and drag are independent.
export const aircraft={
  falcon:{...shape('falcon',.77), basic:11500,dry:101000,wet:155000,positive:9,negative:-3.8,
    slope:4.56,critical:16.2*rad,efficiency:.765,cd0:.0218,rise:.845,wave:.026,
    rated:10.15,inertia:1,roll:.98,aileron:1,pitch:1,vortex:.003},
  wisp:{...shape('wisp',.787),basic:7940,dry:64200,wet:99000,positive:8.35,negative:-3.5,
    slope:4.72,critical:17.8*rad,efficiency:.817,cd0:.0232,rise:.78,wave:.036,
    rated:9.05,inertia:.90,roll:1.045,aileron:1.04,pitch:1.13,vortex:.012},
  volt:{...shape('volt',.63),basic:14600,dry:159000,wet:232000,positive:9.15,negative:-3.6,
    slope:4.18,critical:17.6*rad,efficiency:.768,cd0:.0191,rise:.90,wave:.018,
    rated:10.6,inertia:1.02,roll:1.04,aileron:1.065,pitch:1.015,vortex:.013},
  orca:{...shape('orca',.94),basic:17900,dry:135000,wet:204000,positive:7.75,negative:-3,
    slope:4.94,critical:16.2*rad,efficiency:.90,cd0:.0236,rise:.765,wave:.034,
    rated:8.72,inertia:1.27,roll:.85,aileron:.96,pitch:.945,vortex:.001},
  raven:{...shape('raven',.915),basic:11100,dry:101000,wet:152000,positive:9.25,negative:-4.4,
    slope:4.36,critical:20.8*rad,efficiency:.72,cd0:.0247,rise:.796,wave:.033,
    rated:10.3,inertia:.98,roll:1.08,aileron:1.02,pitch:1.08,vortex:.019}
}
export const roleNote:Record<Airframe,string>={
  falcon:'双发推力充足，拉起后容易补回空速。中速连续盘旋，稳住炮线。',
  wisp:'轻机身配鸭翼，慢速转弯半径小。先减速切内圈，别和逐电比直线。',
  volt:'三角翼适合高速截击。慢速重拉会迅速掉速，拉开距离再回攻。',
  orca:'大翼展长弯保速，滚转惯量大。提早压坡，用一条长弧跟住对手。',
  raven:'前掠翼在大迎角仍能反向滚转。短拉抢角后松杆，持续硬转耗速大。'
}

// A forward-swept outer panel can retain lateral control as the inner
// wing starts to separate. It cannot cancel lift loss or sustain speed.
// At high dynamic pressure reduce available twist/load, not airspeed.
export function rollAuthority(a:Plane,alpha:number,q:number){
  const p=aircraft[a.jet]
  const forward=Math.max(0,-Math.sin(p.sweep))
  const onset=smooth(Math.abs(alpha),.55*p.critical,1.16*p.critical)
  const detached=smooth(Math.abs(alpha),1.16*p.critical,1.65*p.critical)
  // Estimate retained outer-panel flow for the slender delta as well.
  const loss=(a.jet==='volt'?.30:.49)-.42*Math.min(1,forward/.5)
  return p.aileron*(1-loss*onset)*(1-.79*detached)*(1-.48*forward*smooth(q,29000,69000))
}
export function twistLimit(jet:Airframe,q:number){
  const p=aircraft[jet]
  return p.rated-2.75*Math.max(0,-Math.sin(p.sweep))*smooth(q,34500,78000)
}
export const rollCommand=(a:Plane)=>isE7(a)?aircraft[a.jet].roll:1

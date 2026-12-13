import type {Airframe} from './fleet.ts'

// Section coordinates for the upper wing, from the centreline to the tip.
// [half-span, leading edge, trailing edge, local height].
export type Section=[number,number,number,number]
export const wings:Record<Airframe,Section[]>={
  falcon:[[1.36,-4.42,4.49,.22],[2.85,-1.93,4.22,.17],[6.85,2.02,3.65,.12]],
  wisp:[[.74,-3.28,3.97,.05],[1.88,-1.73,4.26,.12],[5.67,1.65,3.56,.16],[6.18,2.15,3.45,.24]],
  volt:[[1,-6.76,6.25,.12],[2.7,-1.57,6.5,.18],[5.73,2.53,5.36,.12],[7.11,4.38,5.24,.08]],
  orca:[[1.42,-3.28,3.68,.09],[3,-2.32,3.72,.29],[5.24,-1.86,2.86,.32],[8.88,.14,2.37,.48]],
  raven:[[1.36,-.63,5.3,.08],[2.84,-.42,4.08,.23],[6.93,-2.91,-.88,.26],[7.58,-3.32,-1.49,.4]]
}
export function sectionAt(id:Airframe,x:number):Section{
  const stations=wings[id]
  let i=1
  while(i<stations.length-1&&stations[i][0]<x)i++
  const a=stations[i-1],b=stations[i]
  const f=Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0])))
  return [x,a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2]),a[3]+f*(b[3]-a[3])]
}
export const spans:Record<Airframe,number[]>={falcon:[3.12,4.008,4.896,5.784],
  wisp:[2.26,3.26,4.28,5.26],volt:[3.04,4.04,5.05,6.04],orca:[3.86,5.08,6.33,7.63],raven:[2.97,4.07,5.26,6.55]}

// Four corners of each fin, shared by the render mesh and contact model.
export const fins:Record<Airframe,[number,number,number][]>={
  falcon:[[1.76,.49,2.36],[2.88,3.41,5.41],[2.98,3.53,6.67],[1.93,.32,6.17]],
  wisp:[[.048,.89,1.01],[.046,3.66,3.93],[.04,3.74,5.33],[.054,.64,5.22]],
  volt:[[1.64,.59,1.77],[2.76,3.02,5.71],[2.8,3.12,7.34],[1.76,.44,6.95]],
  orca:[[2.88,.41,2.1],[3.25,3.75,4.37],[3.31,3.92,6.24],[2.86,.29,7.39]],
  raven:[[1.87,.44,1.91],[4.4,2.65,4.46],[4.53,2.77,5.77],[2.18,.3,5.65]]
}
export const ravenForeplane=[[.62,-4.7],[3.55,-3.16],[3.23,-2.31],[.6,-2.47]]
// Top-down shapes for the damage display and fallback when 3D is unavailable.
export const tails:Record<Airframe,number[][]>={
  falcon:[[1,4],[4.51,6.67],[4.2,7.78],[1.14,6.97]],
  wisp:[[.7,-4.18],[3.3,-2.94],[3.07,-2.18],[.74,-2.26]],
  volt:[[1,4],[2.7,5.25],[2.1,7.2],[.2,7.42]],
  orca:[[2.53,4.7],[5.15,6.7],[5.07,7.91],[2.82,7.46]],
  raven:[[1.36,3.95],[4.67,5.64],[4.37,6.76],[2.17,6.15]]
}
export const noses:Record<Airframe,number>={falcon:-10,wisp:-8.76,volt:-12.65,orca:-9.65,raven:-10.15}
export const ends:Record<Airframe,number>={falcon:7.72,wisp:6.33,volt:8.59,orca:8.12,raven:7.31}
export function iconPaths(id:Airframe){
  const poly=(pts:number[][])=>'M'+pts.map(p=>p.join(' ')).join('L')+'Z'
  const both=(pts:number[][])=>poly(pts)+poly(pts.map(([x,z])=>[-x,z]).reverse())
  const stations=wings[id]
  const mid=id==='wisp'?.98:id==='orca'?2.1:1.77
  const wing=both([...stations.map(([x,l])=>[x,l]),...stations.map(([x,,r])=>[x,r]).reverse()])
  const fin=both(tails[id])+(id==='raven'?both(ravenForeplane):'')
  const body=both([[0,noses[id]],[.7,noses[id]+2.6],[1.1,-3.6],[mid,-1.9],[mid,5.2],[mid*.92,ends[id]],[0,ends[id]]])
  return {body,wing,fin}
}

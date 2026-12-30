// Extra exports available only to R1 bundles compiled by raidPhysics.
declare module 'arena:e8' {
  type PilotJet=import('../core.ts').Plane
  type InputFrame=import('../core.ts').Action
  export function fly(a:PilotJet,c:InputFrame,free:boolean):void
  export function deploy(a:PilotJet,c:InputFrame):void
  export function checkGround(a:PilotJet,free:boolean):void
  export function finishBreak(s:{tick:number,p:PilotJet[]}):void
  export function fire(s:import('../core.ts').Match,i:import('../core.ts').Slot,c:InputFrame):void
  type TraceScene=Parameters<typeof import('../e6/laser.ts').illuminate>[4]
  export const sweepScene:(...args:[...Parameters<TraceScene>,fixedLength?:number])=>ReturnType<TraceScene>
}
declare module 'arena:raid-guidance' {
  type V=import('three').Vector3
  type World=import('./types.ts').Raid
  type Round=import('./types.ts').RaidRound
  export function pursue(s:World,q:Round,from:V,dir:V):V
  export function resolveRound(s:World,q:Round,hit:boolean,splash:boolean,scene:boolean,distance:number):void
}
declare module 'arena:raid-contact' {
  export const nearPair:typeof import('../separation.ts').nearPair
  export const separate:typeof import('../separation.ts').separate
}
declare module 'arena:raid-beam' {
  export const illuminate:typeof import('../e6/laser.ts').illuminate
}

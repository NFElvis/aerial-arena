import type {Plane,Action,Observation} from '../core.ts'
import type {Kit} from '../catalog.ts'
import type {Contact,Piece} from '../projectiles.ts'
export type Order='attack'|'cover'|'split'
export type RaidConfig={seed:number,team:Kit[],boss:'spar'|'ace'|'elite',limit:number} // ticks @60Hz
export type RaidRound=Omit<Piece,'owner'>&{owner:number,target:number}
export type RaidContact=Omit<Contact,'owner'>&{owner:number,target:number}
export type RaidEvent={tick:number,type:'hit'|'kill'|'launch'|'switch'|'order'|'maneuver'|'crash'|'end'|'flare',actor:number,target:number,value?:number,detail?:string,weapon?:string}
export type RaidInput=Action&{order?:Order,mouseAssist?:boolean,vector?:number}
export type RaidSense=Observation&{id:number,targetId:number,order:Order,allies:(Plane&{id:number})[]}
export type RaidPlane=Plane&{vectorTime?:number,vectorSide?:number,vectorRest?:number,vectorBurn?:number,vectorMode?:number,zf?:boolean}
export type Raid={
 config:RaidConfig,tick:number,p:RaidPlane[],target:number[],projectiles:RaidRound[],contacts:RaidContact[],events:RaidEvent[],
 winner:null|'team'|'boss'|'draw',reason:string,order:Order,damage:number[],friendly:number[],actions:RaidInput[]
}
export type CameraMode='chase'|'track'|'wide'|'missile'
export type RaidCamera={focus:number,mode:CameraMode,look?:[number,number],zoom?:boolean,hangar?:boolean,cut?:boolean,outro?:number}
export type Tape={format:'AA-R1',config:RaidConfig,inputs:[number,number,RaidInput][],ticks:number,signature:string}

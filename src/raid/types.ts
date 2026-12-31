import type {Plane,Action,Observation} from '../core.ts'
import type {Kit} from '../catalog.ts'
import type {Contact,Piece} from '../projectiles.ts'
export type Order='attack'|'cover'|'split'
export type RaidConfig={seed:number,team:Kit[],boss:'spar'|'ace'|'elite',limit:number,paints?:number[],rules?:'R1'|'R2'|'R3'|'R4'|'R5'|'R6'|'R7'|'R8'|'R9'} // ticks @60Hz
export type RaidRound=Omit<Piece,'owner'>&{owner:number,target:number,special?:'frost'|'talon'|'salvo'|'lance'|'sun'|'fence',rail?:number,burst?:Aim,pop?:number,radius?:number,overShoulder?:boolean}
export type Aim=[number,number,number]
export type Arsenal={kind:'salvo'|'lance'|'sun'|'fence',age:number,charge:number,duration:number,target:number,aim:Aim,origin:Aim,end:Aim,side:number,fired:number,axis:Aim,velocity:Aim,spread?:{id:number,aim:Aim,offset:number}[],fuse?:number,radius?:number}
export type RaidContact=Omit<Contact,'owner'>&{owner:number,target:number,special?:RaidRound['special'],airburst?:boolean,radius?:number}
export type RaidEvent={tick:number,type:'hit'|'kill'|'launch'|'switch'|'order'|'maneuver'|'crash'|'end'|'flare'|'phase'|'module'|'warning'|'burst',actor:number,target:number,value?:number,detail?:string,weapon?:string,reason?:string}
export type RaidInput=Action&{order?:Order,mouseAssist?:boolean,vector?:number}
export type RaidSense=Observation&{id:number,targetId:number,order:Order,allies:(Plane&{id:number})[],
 bursts?:{x:number,y:number,z:number,radius:number,ticks:number}[],
 ventTicks?:number,warning?:{kind:Arsenal['kind']|'frost',ticks:number}}
export type RaidPlane=Plane&{vectorTime?:number,vectorSide?:number,vectorRest?:number,vectorBurn?:number,vectorMode?:number,zf?:boolean,
 hotPanels?:Record<string,{tick:number,dose:number}>,
 shoulder?:import('./shoulder.ts').Shoulder,
 run?:import('./intercept.ts').Run,nextRun?:number,interceptor?:boolean,relic?:boolean,sweep?:number,vent?:number,ventStart?:number,duel?:boolean,tactics?:import('./aceTactics.ts').Tactics,arsenal?:Arsenal,
 powerUnit?:{ready:number,previous?:Arsenal['kind'],salvo:number,lance:number,sun:number,fence?:number},
 aceMark?:2,profile?:string,stage?:1|2|3,frostWindup?:number,frostTarget?:number,talonBurst?:number,
 modules?:Record<'vector'|'control'|'radar',import('./volumes.ts').ModuleState>}
export type Raid={
 phase?:import('./mission.ts').PhaseClock,sides?:number[],objectives?:number[],radio?:import('./channel.ts').RadioState,
 config:RaidConfig,tick:number,p:RaidPlane[],target:number[],projectiles:RaidRound[],contacts:RaidContact[],events:RaidEvent[],
 winner:null|'team'|'boss'|'draw',reason:string,order:Order,damage:number[],friendly:number[],actions:RaidInput[]
}
export type CameraMode='chase'|'track'|'wide'|'missile'|'portrait'
export type RaidCamera={focus:number,mode:CameraMode,look?:[number,number],zoom?:boolean,hangar?:boolean,wingPreview?:number,optic?:boolean,cut?:boolean,outro?:number,shotTime?:number}
export type Tape={format:'AA-R1'|'AA-R2'|'AA-R3'|'AA-R4'|'AA-R5'|'AA-R6'|'AA-R7'|'AA-R8'|'AA-R9',config:RaidConfig,inputs:[number,number,RaidInput][],ticks:number,signature:string,rounding?:number[]}

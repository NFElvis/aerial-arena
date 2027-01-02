import type {Plane,Action,Observation} from '../core.ts'
import type {Kit,Arena} from '../catalog.ts'
import type {Contact,Piece} from '../projectiles.ts'
export type Order='attack'|'cover'|'split'
export type Request14={kind:'help'|'focus',targetId:number,tick:number}
export type RadioIntent='engage'|'bait'|'flank'|'cover'|'evade'|'vent'|'module'|'regroup'|'clear'
export type RadioFocus='boss'|'radar'|'vector'|'control'|'engine'|'escort'|'turret'|'bay'|'hull'
export type RadioMessage={intent:RadioIntent,focus?:RadioFocus,data?:number[],tag?:string}
export type RadioLog=RadioMessage&{tick:number,sentAt?:number}
export type RosterEntry={name:string,role?:string}
export type Formation15='cruise'|'cover'|'pincer'|'trail'
export type EntryPlan=Formation15|'left'|'right'|'mask'
export type RaidConfig={
  entry?:EntryPlan,redEntry?:EntryPlan,
  seed:number,team:Kit[],rivals?:Kit[],redRoster?:RosterEntry[],boss:'spar'|'ace'|'elite',limit:number, // ticks @60Hz
  paints?:number[],roster?:RosterEntry[],map?:Arena,redPaints?:number[],
  rules?:'R1'|'R2'|'R3'|'R4'|'R5'|'R6'|'R7'|'R8'|'R9'|'R10'|'R11'|'R12'|'R13'|'R14'|'R15'|'R15B'|'R15C'
}
export type RaidRound=Omit<Piece,'owner'>&{owner:number,target:number,special?:'frost'|'talon'|'salvo'|'lance'|'sun'|'fence',rail?:number,burst?:Aim,pop?:number,radius?:number,overShoulder?:boolean,ignite?:number,divertAxis?:Aim,engineOn?:boolean}
export type Aim=[number,number,number]
export type Arsenal={kind:'salvo'|'lance'|'sun'|'fence',age:number,charge:number,duration:number,target:number,aim:Aim,origin:Aim,end:Aim,side:number,fired:number,axis:Aim,velocity:Aim,railPlan?:Record<number,{position:Aim,velocity:Aim}>,spread?:{id:number,aim:Aim,offset:number}[],fuse?:number,radius?:number,suppress?:number}
export type RaidContact=Omit<Contact,'owner'>&{owner:number,target:number,special?:RaidRound['special'],airburst?:boolean,radius?:number}
export type RaidEvent={tick:number,type:'hit'|'kill'|'launch'|'switch'|'order'|'maneuver'|'crash'|'end'|'flare'|'phase'|'module'|'warning'|'burst'|'radio'|'flank'|'request'|'command',actor:number,target:number,value?:number,detail?:string,weapon?:string,reason?:string}
export type RaidInput=Action&{request?:Request14['kind'],targetId?:number,order?:Order,radio?:RadioMessage,mouseAssist?:boolean,vector?:number}
export type AllyTelemetry={id:number,targetId?:number,flares:number,boost:number,locked:boolean,visible:boolean,underThreat:boolean,incomingTime:number|null,radio?:RadioLog}
export type AllySight={x:number,y:number,z:number,vx:number,vy:number,vz:number,age:number,from:number}
export type EnemyView={id:number,kind:'boss'|'escort'|'fighter',shared?:AllySight,life:number,maxLife:number,visible:boolean,x?:number,y?:number,z?:number,vx?:number,vy?:number,vz?:number,speed?:number,range?:number,right?:number,up?:number}
export type BossStatus={
  lineFixed?:boolean,talon?:{target:number,ticks:number,fixed:boolean,firing:boolean},maneuver?:import('./counterFlight.ts').DriveMark
  stage:number,aimingAt:number|null,ventTicks:number,
  charging:'lance'|'salvo'|'fence'|null,chargeTicks:number,
  crossfireAngle:number,crossfireActive:boolean,
  modules:{radar:'ok'|'disabled',vector:'ok'|'disabled',control:'ok'|'disabled'}
}
export type SubsystemView={id:RadioFocus,part:string,intact:boolean,exposed:boolean,x:number,y:number,z:number,range:number,right:number,up:number}
export type RaidSense=Observation&{sharedTrack?:number,leaderId?:number,ownRadio?:RadioLog,requests?:{from:number,kind:Request14['kind'],targetId:number,age:number}[],timeLimit?:number,remainingTime?:number,mode?:'battle'|'raid',side?:'blue'|'red',teamSize?:number,id:number,targetId:number,order:Order,allies:(Plane&{id:number})[],
 bursts?:{x:number,y:number,z:number,radius:number,ticks:number}[],
 ventTicks?:number,warning?:{kind:Arsenal['kind']|'frost'|'talon',ticks:number},
 allyStates?:AllyTelemetry[],allySight?:AllySight,enemies?:EnemyView[],boss?:BossStatus,subsystems?:SubsystemView[]}
export type RaidPlane=Plane&{secondPass?:import('./secondPass15c.ts').SecondPass,boostWait?:number,drive?:import('./counterFlight.ts').CounterDrive,inertial?:boolean,battle15?:boolean,tactical15?:boolean,vectorTime?:number,vectorSide?:number,vectorRest?:number,vectorBurn?:number,vectorMode?:number,zf?:boolean,
 talon?:import('./talon.ts').TalonLine,nextTalon?:number,
 hotPanels?:Record<string,{tick:number,dose:number}>,
 shoulder?:import('./shoulder.ts').Shoulder,
 run?:import('./intercept.ts').Run,nextRun?:number,interceptor?:boolean,relic?:boolean,sweep?:number,vent?:number,ventStart?:number,duel?:boolean,tactics?:import('./aceTactics.ts').Tactics,arsenal?:Arsenal,
 powerUnit?:{ready:number,previous?:Arsenal['kind'],salvo:number,lance:number,sun:number,fence?:number},
 aceMark?:2,profile?:string,stage?:1|2|3,frostWindup?:number,frostTarget?:number,talonBurst?:number,
 modules?:Record<'vector'|'control'|'radar',import('./volumes.ts').ModuleState>,
 moduleStun?:number,flankTick?:number,flareDir?:[number,number,number]}
export type Raid={
 requests?:(Request14|undefined)[],
 network?:import('./formation.ts').Network,
 phase?:import('./mission.ts').PhaseClock,sides?:number[],objectives?:number[],radio?:import('./channel.ts').RadioState,
 comms?:(RadioLog|undefined)[],
 config:RaidConfig,tick:number,p:RaidPlane[],target:number[],projectiles:RaidRound[],contacts:RaidContact[],events:RaidEvent[],
 winner:null|'team'|'boss'|'draw',reason:string,order:Order,damage:number[],friendly:number[],actions:RaidInput[]
}
export type CameraMode='chase'|'track'|'wide'|'missile'|'portrait'
export type RaidCamera={focus:number,partner?:number,projectile?:number,renderedProjectile?:number,impact15?:number,mode:CameraMode,look?:[number,number],zoom?:boolean,hangar?:boolean,wingPreview?:number,optic?:boolean,cut?:boolean,outro?:number,shotTime?:number,cockpitView?:'chase'|'hud'|'cockpit'}
export type Tape={format:'AA-R1'|'AA-R2'|'AA-R3'|'AA-R4'|'AA-R5'|'AA-R6'|'AA-R7'|'AA-R8'|'AA-R9'|'AA-R10'|'AA-R11'|'AA-R12'|'AA-R13'|'AA-R14'|'AA-R15'|'AA-R15B'|'AA-R15C',config:RaidConfig,inputs:[number,number,RaidInput][],ticks:number,signature:string,rounding?:number[]}

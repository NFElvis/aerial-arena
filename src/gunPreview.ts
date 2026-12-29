import * as T from 'three'
import {create,step,type Plane} from './core.ts'
import {packed} from './payload.ts'
import type {Airframe} from './fleet.ts'
import type {Gun} from './catalog.ts'
import {gunPort} from './gunMount.ts'
import {isE8} from './e8/revision.ts'
import {GunFlash,shotAppearance} from './gunFlash.ts'
import {LaserBeams,beamOf} from './beam.ts'
import type {FlightStep} from './flightStep.ts'

// A private, short dry run supplies the actual firing rhythm to the
// stationary inspection model. Never touch the player's kit or live tape.
export function sampleBurst(jet:Airframe,gun:Gun,simulate:FlightStep=step){
  const blue=packed({jet,gun,missile:'standard'},'--------')
  const s=(simulate.create??create)(true,1301,{blue,physics:'realistic'})
  const frames:{a:Plane,power?:number}[]=[]
  for(let i=0;i<34;i++){
    simulate(s,[{fire:i>=4&&i<20},{}])
    const shot=s.projectiles.find(p=>p.kind==='bolt'&&p.born===s.tick&&p.owner===0)
    frames.push({a:{...s.p[0]},power:shot?.power})
  }
  return frames
}

export class BurstPreview {
  private flash=new GunFlash()
  private beam=new LaserBeams()
  private end=new T.Vector3()
  private frames:ReturnType<typeof sampleBurst>=[]
  private clock=0
  private axis=new T.Quaternion()
  private origin=new T.Vector3()
  get playing(){return this.frames.length!==0}
  constructor(scene:T.Scene){scene.add(this.flash,this.beam)}
  play(id:Airframe,gun:Gun,simulate?:FlightStep){
    this.origin.copy(gunPort(id))
    this.frames=sampleBurst(id,gun,simulate)
    this.clock=0
  }
  stop(){
    this.frames=[]
    this.flash.count=0;this.flash.flush()
    this.beam.count=0;this.beam.visible=false
  }
  advance(dt:number,height=720){
    const frame=this.frames[Math.floor(this.clock)]
    if(!frame){this.stop();return}
    const {a,power}=frame,time=this.clock/60
    this.clock+=dt*12
    this.flash.count=0;this.beam.count=0
    if(beamOf(a)){
      // Stationary inspection model. A short section suffices to leave
      // the orthographic close-up, without drawing through the hangar.
      this.end.copy(this.origin);this.end.z-=6
      this.beam.emit(this.origin,this.end)
    }else if(a.flash){
      const {size,life}=shotAppearance(a.gun,a.flash,power,a)
      this.flash.emit(this.origin,this.axis,a.gun,size,life,a.shots,isE8(a))
    }
    this.flash.flush();this.beam.flush(height)
    return {a,time}
  }
}

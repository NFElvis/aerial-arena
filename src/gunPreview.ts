import * as T from 'three'
import {create,step,type Plane} from './core.ts'
import {packed} from './payload.ts'
import type {Airframe} from './fleet.ts'
import type {Gun} from './catalog.ts'
import {gunPort} from './gunMount.ts'
import {GunFlash,shotAppearance} from './gunFlash.ts'

// A private, short dry run supplies the actual firing rhythm to the
// stationary inspection model. Never touch the player's kit or live tape.
export function sampleBurst(jet:Airframe,gun:Gun){
  const blue=packed({jet,gun,missile:'standard'},'--------')
  const s=create(true,1301,{blue,physics:'realistic'})
  const frames:{a:Plane,power?:number}[]=[]
  for(let i=0;i<34;i++){
    step(s,[{fire:i>=4&&i<20},{}])
    const shot=s.projectiles.find(p=>p.kind==='bolt'&&p.born===s.tick&&p.owner===0)
    frames.push({a:{...s.p[0]},power:shot?.power})
  }
  return frames
}

export class BurstPreview {
  private flash=new GunFlash()
  private frames:ReturnType<typeof sampleBurst>=[]
  private clock=0
  private axis=new T.Quaternion()
  private origin=new T.Vector3()
  get playing(){return this.frames.length!==0}
  constructor(scene:T.Scene){scene.add(this.flash)}
  play(id:Airframe,gun:Gun){
    this.origin.copy(gunPort(id))
    this.frames=sampleBurst(id,gun)
    this.clock=0
  }
  stop(){
    this.frames=[]
    this.flash.count=0;this.flash.flush()
  }
  advance(dt:number){
    const frame=this.frames[Math.floor(this.clock)]
    if(!frame){this.stop();return}
    const {a,power}=frame,time=this.clock/60
    this.clock+=dt*12
    this.flash.count=0
    if(a.flash){
      const {size,life}=shotAppearance(a.gun,a.flash,power)
      this.flash.emit(this.origin,this.axis,a.gun,size,life,a.shots)
    }
    this.flash.flush()
    return {a,time}
  }
}

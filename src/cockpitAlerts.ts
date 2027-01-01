import {warning} from './warning.ts'
import {inSight} from './sight.ts'
import {recoveryMargin,type Match,type Plane,type Slot} from './core.ts'
import {ground,obstructionAhead} from './terrain.ts'

export const alertLabels={'pull-up':'拉起','over-g':'过载',locked:'被锁定',incoming:'导弹来袭',
  altitude:'高度过低',angle:'迎角过大',traffic:'危险接近',engine:'动力失效'}
export type AlertCue=keyof typeof alertLabels
export type {VoiceLanguage} from './voicePacks.ts'

export function closingTraffic(a:Plane,b:Plane){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  const d2=x*x+y*y+z*z
  const closing=x*(a.vx-b.vx)+y*(a.vy-b.vy)+z*(a.vz-b.vz)
  return b.life>0&&d2<260**2&&closing>Math.max(20*Math.sqrt(d2),d2*.8)&&inSight(a,b)
}

// Read one presentation snapshot for both instruments and sound. These are
// the HUD's existing indications, not inputs to either pilot or the replay.
export function cockpitIndicators(s:Match,id:Slot){
  const a=s.p[id],b=s.p[1-id]
  const clearance=a.y-ground(a.x,a.z,a.map),hazard=obstructionAhead(a)
  const steep=a.realistic&&a.vy< -45&&clearance<recoveryMargin(a)-a.vy*.78
  const low=clearance<22+Math.max(0,-a.vy)*.96
  const highG=Math.abs(a.normalG)>7
  const alert=warning(s,id),incoming=alert.stage==='incoming'
  return {
    alert,clearance,hazard,steep,low,stressed:a.sustained>.45||highG,
    // A low pass over clear water is not, by itself, an instruction to climb.
    'pull-up':!!hazard||steep||(low||a.lowAssist)&&a.vy< -3,
    // Do not keep sounding the warning while the load bar is recovering.
    'over-g':a.realistic&&highG||a.sustained>.45&&a.load>.72,
    altitude:clearance<85&&a.vy< -5,
    angle:a.realistic&&(a.stalled||Math.abs(a.alpha)>.258),
    traffic:!s.free&&closingTraffic(a,b),
    engine:a.engine>=1,
    locked:alert.stage==='locked',
    incoming,near:incoming&&((alert.threat?.time??Infinity)<=.86||b.nearest>=0&&b.nearest<500)
  }
}
export type CockpitIndicators=ReturnType<typeof cockpitIndicators>
type Lamps=Pick<CockpitIndicators,AlertCue|'near'>
const priority={'pull-up':8,incoming:7,traffic:6,locked:5,engine:4,angle:3,altitude:2,'over-g':1}
const repeat={'pull-up':1.45,incoming:2.55,locked:4,'over-g':4.2,
  traffic:5,engine:Infinity,angle:5,altitude:6}

// Deadlines use the audio clock, not render frames. Never queue a stale
// indication or play missed repetitions back-to-back after a slow frame.
export class AlertCadence {
  private due={'pull-up':0,incoming:0,locked:0,'over-g':0,traffic:0,engine:0,angle:0,altitude:0}
  private lockSpoken=false
  private lockGone=-1
  private loadSince=-1
  private angleSince=-1
  private lowSince=-1
  private nextPulse=0
  next(lamps:Lamps,t:number,playing?:AlertCue):{cue:AlertCue,pulse:boolean}|undefined{
    if(this.lockGone>=0&&t-this.lockGone>=1.2)this.lockSpoken=false
    if(lamps.locked)this.lockGone=-1
    else if(this.lockGone<0)this.lockGone=t
    if(!lamps['over-g'])this.loadSince=-1
    else if(this.loadSince<0)this.loadSince=t
    if(!lamps.angle)this.angleSince=-1
    else if(this.angleSince<0)this.angleSince=t
    if(!lamps.altitude)this.lowSince=-1
    else if(this.lowSince<0)this.lowSince=t
    if(!lamps.engine)this.due.engine=0
    const cue=lamps['pull-up']?'pull-up':lamps.incoming?'incoming':
      lamps.traffic&&t>=this.due.traffic?'traffic':
      lamps.locked&&!this.lockSpoken&&t>=this.due.locked?'locked':
      lamps.engine&&t>=this.due.engine?'engine':
      this.angleSince>=0&&t-this.angleSince>=.14&&t>=this.due.angle?'angle':
      this.lowSince>=0&&t-this.lowSince>=.18&&t>=this.due.altitude?'altitude':
      this.loadSince>=0&&t-this.loadSince>=.18?'over-g':undefined
    if(!cue||playing&&priority[playing]>=priority[cue])return
    const pulse=t<this.due[cue]
    if(pulse&&(cue!=='incoming'||t<this.nextPulse||playing))return
    if(cue==='locked')this.lockSpoken=true
    if(cue==='incoming')this.nextPulse=t+(lamps.near?.43:.79)
    if(!pulse)this.due[cue]=t+repeat[cue]
    return {cue,pulse}
  }
}

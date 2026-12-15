import {missiles} from './catalog.ts'
import {recoveryMargin,type Match,type Slot} from './core.ts'
import {ground,obstructionAhead} from './terrain.ts'

export type AlertCue='pull-up'|'over-g'|'locked'|'incoming'
export type VoiceLanguage='zh'|'en'|'off'

// Read one presentation snapshot for both instruments and sound. These are
// the HUD's existing indications, not inputs to either pilot or the replay.
export function cockpitIndicators(s:Match,id:Slot){
  const a=s.p[id],b=s.p[1-id]
  const clearance=a.y-ground(a.x,a.z,a.map),hazard=obstructionAhead(a)
  const steep=a.realistic&&a.vy< -45&&clearance<recoveryMargin(a)-a.vy*.78
  const low=clearance<22+Math.max(0,-a.vy)*.96
  const highG=Math.abs(a.normalG)>7
  const incoming=b.flight>0&&!b.diverted&&!s.free
  return {
    clearance,hazard,steep,low,stressed:a.sustained>.45||highG,
    // A low pass over clear water is not, by itself, an instruction to climb.
    'pull-up':!!hazard||steep||(low||a.lowAssist)&&a.vy< -3,
    // Do not keep sounding the warning while the load bar is recovering.
    'over-g':a.realistic&&highG||a.sustained>.45&&a.load>.72,
    locked:!s.free&&b.lock===missiles[b.missile].lock,
    incoming,near:incoming&&b.nearest>=0&&b.nearest<500
  }
}
export type CockpitIndicators=ReturnType<typeof cockpitIndicators>
type Lamps=Pick<CockpitIndicators,AlertCue|'near'>
const priority={'pull-up':4,incoming:3,locked:2,'over-g':1}
const repeat={'pull-up':1.45,incoming:2.55,locked:4,'over-g':4.2}

// Deadlines use the audio clock, not render frames. Never queue a stale
// indication or play missed repetitions back-to-back after a slow frame.
export class AlertCadence {
  private due={'pull-up':0,incoming:0,locked:0,'over-g':0}
  private lockSpoken=false
  private lockGone=-1
  private loadSince=-1
  private nextPulse=0
  next(lamps:Lamps,t:number,playing?:AlertCue):{cue:AlertCue,pulse:boolean}|undefined{
    if(this.lockGone>=0&&t-this.lockGone>=1.2)this.lockSpoken=false
    if(lamps.locked)this.lockGone=-1
    else if(this.lockGone<0)this.lockGone=t
    if(!lamps['over-g'])this.loadSince=-1
    else if(this.loadSince<0)this.loadSince=t
    const cue=lamps['pull-up']?'pull-up':lamps.incoming?'incoming':
      lamps.locked&&!this.lockSpoken&&t>=this.due.locked?'locked':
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

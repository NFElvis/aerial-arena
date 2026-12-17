// A complete orbit, expressed in hangar coordinates. The doorway end of
// the building is shorter. Ease inward before reaching the stairs and frame.
export type Pose={angle:number,tilt:number,zoom:number,edit:number}
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
export const angleNear=(from:number,to:number)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))
export const ease=(t:number)=>t*t*(3-2*t)
export function orbitRadius(localYaw:number,tilt:number,edit:number){
  const apron=ease(clamp((.16-Math.cos(localYaw))/.94,0,1))
  const reach=23.35-1.55*edit
  const radius=reach+(15.55-reach)*apron
  // Smooth minimum at the roof. Stay under the luminaire row.
  const cap=5.78/Math.max(.04,Math.sin(tilt))
  return Math.min(radius,cap)-Math.pow(Math.max(0,2-Math.abs(radius-cap)),2)/8
}
export function preset(edit:boolean,gear=false):Pose{
  if(!edit)return {angle:-.245,tilt:.043,zoom:1,edit:0}
  return {angle:gear?-.785:.39,tilt:gear?-.044:.286,zoom:1,edit:1}
}

// Short isolated hitches (shader warm-up or a model swap) must not resize
// the drawing buffer. Adjust at most twice during a single interaction.
export class OrbitBudget{
  private frames=0
  private slow=0
  private scale=1
  observe(elapsed:number){
    if(elapsed<=0||elapsed>120||this.scale<.75)return this.scale
    if(elapsed>23)this.slow++
    if(++this.frames>=12){
      if(this.slow>=6)this.scale=this.scale===1?.81:.66
      this.frames=this.slow=0
    }
    return this.scale
  }
  reset(){this.frames=this.slow=0;this.scale=1}
}

// A reflection renders the whole hangar a second time. Reproject the last
// blurred floor texture in world space during the first few cold frames.
// Never skip a model, resolution change or the final stationary pose.
export class WakeBudget{
  private last=-1
  private start=-Infinity
  private angle=0
  private tilt=0
  pending=false
  refresh(now:number,angle:number,tilt:number,force:boolean){
    if(this.last>=0&&now-this.last>1800)this.start=now
    this.last=now
    if(force)this.start=-Infinity
    const elapsed=now-this.start
    const yawLimit=elapsed<72?.55:.185
    this.pending=elapsed<98&&Math.abs(angle-this.angle)<yawLimit&&Math.abs(tilt-this.tilt)<.08
    if(this.pending)return false
    this.angle=angle
    this.tilt=tilt
    return true
  }
  // At idle clocks a full resolution frame can take longer than three
  // display refreshes. Spend less on the first few frames, then ease back.
  resolution(pixels:number){
    const elapsed=this.last-this.start
    if(elapsed>=230||pixels<=610000)return 1
    const floor=Math.max(.42,Math.sqrt(610000/pixels))
    return floor+(1-floor)*ease(clamp((elapsed-65)/165,0,1))
  }
}

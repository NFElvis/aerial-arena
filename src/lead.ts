import {Quaternion} from 'three'
import {HZ,position,openView,ahead,type Plane} from './core.ts'
import {guns} from './catalog.ts'
import {guns as trialGuns,isE6} from './e6/weapons.ts'
import {isE8} from './e8/revision.ts'
import {muzzle} from './gunMount.ts'
import {strideOf} from './e8/rounds.ts'
import {outlet,podDirection} from './projectiles.ts'
import type {View} from './view.ts'

type Pixel={x:number,y:number,back:boolean}
export type Cue={target:Pixel,mark:Pixel,pair?:Pixel[],podOnly?:boolean,beam?:boolean}

// Display only. Walk a ghost of the game avatar along its current motion,
// one game frame at a time. Never peek into the future frames of a replay.
export function previewFrame(a:Plane,b:Plane,lane=0,gun=a.gun){
  if(!a.life||!b.life)return
  const trial=isE6(a),beam=trial&&gun==='laser'
  // Unscored E8 shots and beams leave the aircraft's model-specific
  // port. Keep the legacy outlet for historical projectiles and films.
  const origin=beam||isE8(a)?muzzle(a,lane,gun):outlet(a,lane,gun)
  const ghost=position(b),limit=(trial?trialGuns:guns)[gun].range
  if(ghost.distanceToSquared(origin)>limit*limit||!openView(a,b))return
  // The E6 beam hits along the muzzle axis on this tick. Project the
  // present bearing on the same sight plane as the nose cross. Linked
  // pod rounds still take time to fly and retain both converging marks.
  if(beam){
    const direction=ghost.sub(origin)
    if(direction.lengthSq()<1)return
    return position(a).addScaledVector(direction.normalize(),2000)
  }
  const moving='inertial' in a&&a.inertial
  const stride=strideOf(a,gun)-(moving?2.5:0)
  const vx=b.vx-(moving?a.vx:0),vy=b.vy-(moving?a.vy:0),vz=b.vz-(moving?a.vz:0)
  let gap=ghost.distanceTo(origin)
  for(let spent=0;spent<limit;spent+=stride){
    const n=Math.min(1,(limit-spent)/stride)
    ghost.x+=vx/HZ*n;ghost.y+=vy/HZ*n;ghost.z+=vz/HZ*n
    const reach=spent+stride*n
    const left=ghost.distanceTo(origin)-reach
    if(left<=0){
      // Blend the last two ghost frames to prevent a jump on frame boundaries.
      const back=n*(gap>0?-left/(gap-left):1)
      ghost.x-=vx/HZ*back;ghost.y-=vy/HZ*back;ghost.z-=vz/HZ*back
      // Match the HUD's sight plane, including its camera parallax.
      const offset=ghost.sub(origin)
      if(offset.lengthSq()<1)return
      if(gun==='pod'&&a.pack)
        offset.applyQuaternion(new Quaternion().setFromUnitVectors(podDirection(a,lane),ahead(a)))
      return position(a).addScaledVector(offset.normalize(),2000)
    }
    gap=left
  }
}
export function leadCue(a:Plane,b:Plane,view:Pick<View,'glance'|'width'|'height'|'project'>&{pilotSight?:boolean},mode:number,watch:boolean):Cue|undefined{
  if(![0,3,6].includes(mode))return
  if(view.glance){
    // A glance can keep a valid solution on screen, but looking behind
    // the wing must not advertise a shot into the rear hemisphere.
    if(watch||!view.pilotSight||position(b).sub(position(a)).dot(ahead(a))<=0)return
  }
  const linked=a.gun==='pod'||a.podLinked&&!a.spareReload
  // Keep the direct bearing for the sight colour, but a continuous
  // beam has no travel time and needs no lead symbol.
  const beam=a.gun==='laser'&&isE6(a)
  const primary=a.gun==='pod'?undefined:previewFrame(a,b)
  const p=primary??(linked?previewFrame(a,b,0,'pod'):undefined)
  if(!p)return
  const target=view.project(position(b)),mark=view.project(p)
  const bottom=view.height-(watch?Math.min(view.height*.4,155):Math.min(view.height*.2,80))
  if([target,mark].some(v=>v.back||v.x<32||v.x>view.width-32||v.y<Math.min(84,view.height*.18)||v.y>bottom))return
  if(linked){
    const pair:Pixel[]=[]
    for(const lane of [-1,-2]){
      const p=previewFrame(a,b,lane,'pod')
      if(!p)continue
      const dot=view.project(p)
      if(!dot.back&&dot.x>8&&dot.x<view.width-8&&dot.y>20&&dot.y<bottom)pair.push(dot)
    }
    if(pair.length===2)return {target,mark,pair,podOnly:!primary,beam}
    if(!primary)return
  }
  return {target,mark,beam}
}

export function drawLead(g:CanvasRenderingContext2D,cue:Cue,small:boolean){
  if(cue.beam&&!cue.pair)return
  const showPrimary=!cue.beam&&!cue.podOnly
  const {mark,target}=cue,dx=target.x-mark.x,dy=target.y-mark.y
  const gap=Math.hypot(dx,dy),size=small?6:7.5
  g.save()
  g.translate(mark.x,mark.y)
  g.lineCap='round';g.lineJoin='round';g.shadowBlur=0;g.shadowOffsetY=0
  if(!cue.beam&&gap>size+27){
    g.setLineDash([2.5,4]);g.beginPath()
    g.moveTo(dx*(size+5)/gap,dy*(size+5)/gap)
    g.lineTo(dx*(1-15/gap),dy*(1-15/gap))
    g.strokeStyle='#0a1322bf';g.lineWidth=3;g.stroke()
    g.strokeStyle='#ffdeb0ed';g.lineWidth=1.4;g.stroke()
    g.setLineDash([])
  }
  if(showPrimary){
    g.beginPath()
    for(const sx of [-1,1])for(const sy of [-1,1]){
      g.moveTo(sx*size*.42,sy*size);g.lineTo(sx*size,sy*size);g.lineTo(sx*size,sy*size*.42)
    }
    g.strokeStyle='#1b1730b5';g.lineWidth=2.9;g.stroke()
    g.strokeStyle='#ffd17d';g.lineWidth=1.45;g.stroke()
  }
  const dots=cue.pair??[]
  for(const p of showPrimary?[mark,...dots]:dots){
    g.beginPath();g.arc(p.x-mark.x,p.y-mark.y,p===mark?1.5:2.1,0,Math.PI*2)
    g.fillStyle=p===mark?'#fff4d6':'#ffc184';g.fill();g.strokeStyle='#241c2b';g.lineWidth=1;g.stroke()
  }
  g.restore()
}

import {HZ,position,openView,type Plane} from './core.ts'
import {guns} from './catalog.ts'
import {outlet,travel} from './projectiles.ts'
import type {View} from './view.ts'

type Pixel={x:number,y:number,back:boolean}
export type Cue={target:Pixel,mark:Pixel,pair?:Pixel[]}

// Display only. Walk a ghost of the game avatar along its current motion,
// one game frame at a time. Never peek into the future frames of a replay.
export function previewFrame(a:Plane,b:Plane,lane=0){
  if(!a.life||!b.life)return
  const origin=outlet(a,lane),ghost=position(b),limit=guns[a.gun].range
  if(ghost.distanceToSquared(origin)>limit*limit||!openView(a,b))return
  const stride=travel[a.gun]
  let gap=ghost.distanceTo(origin)
  for(let spent=0;spent<limit;spent+=stride){
    const n=Math.min(1,(limit-spent)/stride)
    ghost.x+=b.vx/HZ*n;ghost.y+=b.vy/HZ*n;ghost.z+=b.vz/HZ*n
    const reach=spent+stride*n
    const left=ghost.distanceTo(origin)-reach
    if(left<=0){
      // Blend the last two ghost frames to prevent a jump on frame boundaries.
      const back=n*(gap>0?-left/(gap-left):1)
      ghost.x-=b.vx/HZ*back;ghost.y-=b.vy/HZ*back;ghost.z-=b.vz/HZ*back
      // Match the HUD's sight plane, including its camera parallax.
      const offset=ghost.sub(origin)
      if(offset.lengthSq()<1)return
      return position(a).addScaledVector(offset.normalize(),2000)
    }
    gap=left
  }
}
export function leadCue(a:Plane,b:Plane,view:Pick<View,'glance'|'width'|'height'|'project'>,mode:number,watch:boolean):Cue|undefined{
  if(view.glance||![0,3,6].includes(mode))return
  const p=previewFrame(a,b)
  if(!p)return
  const target=view.project(position(b)),mark=view.project(p)
  const bottom=view.height-(watch?Math.min(view.height*.4,155):Math.min(view.height*.2,80))
  if([target,mark].some(v=>v.back||v.x<32||v.x>view.width-32||v.y<Math.min(84,view.height*.18)||v.y>bottom))return
  if(a.gun==='pod'){
    const pair:Pixel[]=[]
    for(const lane of [-1,-2]){
      const p=previewFrame(a,b,lane)
      if(!p)continue
      const dot=view.project(p)
      if(!dot.back&&dot.x>8&&dot.x<view.width-8&&dot.y>20&&dot.y<bottom)pair.push(dot)
    }
    if(pair.length===2)return {target,mark,pair}
  }
  return {target,mark}
}

export function drawLead(g:CanvasRenderingContext2D,cue:Cue,small:boolean){
  const {mark,target}=cue,dx=target.x-mark.x,dy=target.y-mark.y
  const gap=Math.hypot(dx,dy),size=small?9:12
  g.save()
  g.translate(mark.x,mark.y)
  g.lineCap='round';g.lineJoin='round';g.shadowBlur=0;g.shadowOffsetY=0
  if(gap>size+27){
    g.setLineDash([2.5,4]);g.beginPath()
    g.moveTo(dx*(size+5)/gap,dy*(size+5)/gap)
    g.lineTo(dx*(1-15/gap),dy*(1-15/gap))
    g.strokeStyle='#031e2db3';g.lineWidth=3;g.stroke()
    g.strokeStyle='#92ffe1ed';g.lineWidth=1.4;g.stroke()
    g.setLineDash([])
  }
  g.beginPath()
  for(const sx of [-1,1])for(const sy of [-1,1]){
    g.moveTo(sx*size*.42,sy*size);g.lineTo(sx*size,sy*size);g.lineTo(sx*size,sy*size*.42)
  }
  g.strokeStyle='#002b2fde';g.lineWidth=4.2;g.stroke()
  g.strokeStyle='#74ffcb';g.lineWidth=2.1;g.stroke()
  for(const p of cue.pair??[mark]){
    g.beginPath();g.arc(p.x-mark.x,p.y-mark.y,cue.pair?2.8:2,0,Math.PI*2)
    g.fillStyle='#adffe0';g.fill();g.strokeStyle='#003638';g.lineWidth=1;g.stroke()
  }
  g.restore()
}

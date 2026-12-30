import {Vector3 as V} from 'three'
import type {Component} from '../damage.ts'
import {sweepHull} from '../projectiles.ts'
import {XF_Body,XF_Wing,XF_Fin,XF_Tail,type XFSection} from './aceModelLayout.ts'
import {X39_Body,X39_Wing,X39_Tail,X39_Fin,X39_Canard} from './aceModel39Layout.ts'
import {cell,box,compile,cast,type Pose,type Shape} from './volumes.ts'
import type {RaidPlane} from './types.ts'

function makeFighter(obsidian=false){
  const cells=[]
  const body=obsidian?X39_Body:XF_Body
  const surfaces=obsidian?[X39_Wing,X39_Tail,X39_Fin,X39_Canard]:[XF_Wing,XF_Tail,XF_Fin]
  const section=([z,w,y,h]:number[])=>[new V(-w,y,z),new V(w,y,z),new V(w,h,z),new V(-w,h,z)]
  for(let j=1;j<body.length;j++){
    const part:Component=body[j-1][0]>=4?'engine':'hull'
    cells.push(cell(part,section(body[j-1]),section(body[j])))
  }
  if(obsidian){
    // Dorsal optical bench, narrow above the pressure hull.
    cells.push(cell('hull',section([-3.12,.66,1.46,3.47]),section([-.61,1.04,1.46,3.42])))
    cells.push(cell('hull',section([-.61,1.04,1.46,3.42]),section([2.36,.67,1.35,1.76])))
  }
  for(const side of [1,-1]){
    const panel=([x,l,t,y,h]:XFSection)=>[new V(side*x,y-h,l),new V(side*x,y-h,t),new V(side*x,y+h,t),new V(side*x,y+h,l)]
    if(obsidian)cells.push(box(side<0?'port':'starboard',[side*4.91,.93,.29],[1.94,.84,3.85]))
    for(const rows of surfaces)for(let j=1;j<rows.length;j++){
      const part:Component=rows===surfaces[1]||rows===surfaces[2]?'tail':side<0?'port':'starboard'
      cells.push(cell(part,panel(rows[j-1]),panel(rows[j])))
    }
  }
  return compile<Component>(cells)
}
export const interceptorShape=makeFighter()
export const obsidianShape=makeFighter(true)
// The application registers shared, read-only templates at module load.
// Only their names enter snapshots. Structured cloning loses vector methods.
const profiles=new Map<string,Shape<Component>>()
export function registerProfile(id:string,shape:Shape<Component>){
  if(!id||profiles.has(id))throw Error('碰撞轮廓缺失或重名 '+id)
  profiles.set(id,shape)
}
export function profileOf(p:RaidPlane){
  if(!p.profile)return p.duel?obsidianShape:p.aceMark===2?interceptorShape:undefined
  const shape=profiles.get(p.profile)
  if(!shape)throw Error('未注册碰撞轮廓 '+p.profile)
  return shape
}
export function hitRadius(p:RaidPlane){return profileOf(p)?.radius??32}
export function separationRange(a:RaidPlane,b:RaidPlane,prior:boolean){
  if(!a.profile&&!b.profile&&a.aceMark!==2&&b.aceMark!==2)return prior?48:27
  // Coarse hull bound plus the distance both centres can cross in one tick.
  const radius=(profileOf(a)?.radius??16)+(profileOf(b)?.radius??16)
  return Math.max(36,radius)+(prior?Math.max(12,(a.speed+b.speed)/60+1):0)
}
export function trace(p:RaidPlane,a:V,b:V,prev:Pose,now:Pose,pad:number):ReturnType<typeof sweepHull>{
  const shape=profileOf(p)
  if(!shape)return sweepHull(a,b,prev,now,p.jet,pad)
  const {time,part,point}=cast(shape,a,b,prev,now,pad)
  return {hit:!part?undefined:part==='port'||part==='starboard'?'wing':part==='tail'?'tail':'body',
    side:point.x<0?-1:1,time,powerBay:part==='engine',lx:point.x,ly:point.y,lz:point.z}
}

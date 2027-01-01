import {ahead,clamp,position} from '../core.ts'
import {conciseHud} from '../hudCanvas.ts'
import {driveMark} from './counterFlight.ts'
import {commitTicks} from './relicWeapons.ts'
import type {PerspectiveCamera} from 'three'
import type {Raid} from './types.ts'

const font='"Microsoft YaHei UI",system-ui,sans-serif'
const mint='#79f5d5',amber='#ffcb82',hot='#ff7355'
function stripe(c:CanvasRenderingContext2D,x:number,y:number,title:string,hint:string,ink:string,fill:number,small:boolean){
  const width=(title.length*16+hint.length*13+52)*(small?.84:1)
  const w=Math.min(width,innerWidth-32)
  const scale=Math.min(1,w/(width+.1))*(small?.86:1)
  c.save();c.translate(Math.round(x),Math.round(y))
  c.beginPath();c.moveTo(-w/2+7,-14);c.lineTo(w/2,-14);c.lineTo(w/2-7,14);c.lineTo(-w/2,14);c.closePath()
  c.fillStyle='#06111eeb';c.fill()
  c.lineWidth=1;c.strokeStyle=ink+'93';c.stroke()
  c.textBaseline='middle';c.fillStyle=ink;c.textAlign='left';c.font='750 '+(scale*15)+'px '+font
  const pad=w/2-15
  c.fillText(title,-pad,0)
  c.font='600 '+(scale*13)+'px '+font;c.textAlign='right';c.fillStyle='#effbff'
  c.fillText(hint,pad,0,Math.max(36,w-42-scale*title.length*16))
  c.fillStyle=ink
  if(fill>0)c.fillRect(-w/2+4,13,Math.round((w-14)*clamp(fill,0,1)),2.5)
  c.restore()
}

// The arc points to the attacking aircraft in camera coordinates,
// including when it has crossed the canopy. It never points at a hidden
// future shot or draws over the centre of the iron sight.
function bearing(c:CanvasRenderingContext2D,x:number,y:number,theta:number,r:number,ink:string,urgent:boolean){
  c.save();c.translate(x,y);c.rotate(theta)
  c.lineWidth=urgent?3:2;c.strokeStyle=ink
  c.shadowColor='#27121d';c.shadowBlur=4
  for(const side of [-1,1]){
    c.beginPath();c.arc(0,0,r,side>0?.08:-.39,side>0?.39:-.08);c.stroke()
  }
  c.fillStyle=ink
  c.beginPath();c.moveTo(r-9,0);c.lineTo(r+3,-6);c.lineTo(r+3,6);c.closePath();c.fill()
  c.restore()
}
export function gunCue(c:CanvasRenderingContext2D,s:Raid,id:number,camera:PerspectiveCamera,otherAlert:boolean){
  const boss=s.p[0],line=boss.talon,a=s.p[id]
  if(!line||line.id!==id||!a.life||!boss.life)return false
  const w=innerWidth,h=innerHeight,x=w/2,remaining=Math.max(0,line.ready-s.tick)
  const vec=position(boss).sub(a).applyQuaternion(camera.quaternion.clone().invert())
  const theta=Math.hypot(vec.x,vec.y)<.01?Math.PI*.5:Math.atan2(-vec.y,vec.x)
  const r=clamp(h*.119,45,129)
  const firing=!!boss.talonBurst,urgent=remaining<15
  const ink=firing?'#ff5c46':urgent?'#ff9058':amber
  bearing(c,x,h*.45,theta,r,ink,urgent)
  if(otherAlert&&h<590)return true
  const y=otherAlert?h*.619:Math.max(h*.27,h<530?118:161)
  const sector=vec.z>0?'后方':Math.abs(vec.x)<Math.abs(vec.z)*.43?'正面':vec.x<0?'左侧':'右侧'
  // Reload time is a lower bound on the first round. Reversing an
  // already loaded turn can leave the fighter flying straight at that
  // instant. A high-G pilot should keep moving across the gun line.
  const active=a.normalG>3||a.normalG< -1.5
  const advice=conciseHud?(line.fix&&!firing?'瞄点固定':''):active?'保持机动':line.fix?'立即变向':'准备变向'
  const label=firing?'鹞击短扫':remaining?'鹞击预转  '+(Math.ceil(remaining/6)/10).toFixed(1)+' s':'鹞击就绪'
  stripe(c,x,y,label,advice?sector+' · '+advice:sector,ink,1-remaining/(line.ready-line.since),w<620||h<560)
  return true
}
export function railCue(c:CanvasRenderingContext2D,s:Raid,id:number,angle:number,touch:boolean,y:number){
  const r=s.p[0].arsenal!
  const w=innerWidth,h=innerHeight,small=w<650||h<595
  const left=r.charge-r.age
  const lock=commitTicks(s),fixed=left<=lock
  const k=(fixed?left:left-lock)/60
  const seconds=(Math.ceil(k*10)/10).toFixed(1)
  const ink=fixed?hot:amber
  bearing(c,w/2,h*.45,angle,h*.134,ink,fixed)
  const progress=fixed?left/lock:1-(left-lock)/(r.charge-lock)
  if(conciseHud){
    const stage=left<=0?'已发射':(fixed?'距开火 ':'距锁线 ')+seconds+' s'
    stripe(c,w/2,y+4,left<=0?'贯星':fixed?'贯星锁线':'贯星追瞄',stage,ink,progress,small)
  }else{
    const a=s.p[id]
    const pull=Math.cos(a.bank)>.55&&Math.abs(a.pitch)<.86&&!touch
    const hint=left<=0?'保持机动':fixed?(pull?'按住 S 拉起':'立即横切'):'准备变向'
    const label=left<=0?'贯星已发射':(fixed?'已锁线 ':'贯星追瞄 ')+seconds
    stripe(c,w/2,y+4,label,hint,ink,progress,small)
  }
}

export function moveCue(c:CanvasRenderingContext2D,s:Raid,id:number,pilot:boolean,y:number){
  const a=s.p[0],m=driveMark(s)
  if(!m||!a.life)return false
  const w=innerWidth,h=innerHeight,narrow=w<560||h<520
  const pass=a.tactics?.mode===15
  const phase=m.phase,exit=phase==='release'
  const left=exit?(Math.ceil(m.ticks/6)/10).toFixed(1):''
  // Recovery cools the nozzles, not the gun. Reserve the invitation to
  // press in for a crossing where the visible nose is no longer on us.
  const line=pilot&&exit?position(a).sub(s.p[id]).normalize():undefined
  const threatened=line&&ahead(a).dot(line)<-.78
  const toward=line&&ahead(s.p[id]).dot(line)>.81
  const exitInfo=conciseHud?(threatened?'机头朝向本机':'机头偏离'):threatened?'机头仍朝你':toward?'压进射程':'转回抢位'
  const hint=exit?(pilot?exitInfo:'卸载回正'):
    phase==='load'?'喷口蓄压':phase==='point'?'机头回转':pass?'加速横切':'急转切入'
  const title=exit?'回正 '+left+(conciseHud?' s':''):m.name
  const duration=exit?a.drive!.until-a.drive!.exit:0
  stripe(c,w/2,y,title,hint,exit&&!threatened?mint:phase==='point'?hot:amber,exit?m.ticks/duration:0,narrow)
  return true
}

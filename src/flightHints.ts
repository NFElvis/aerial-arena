import type {Keymap} from './bindings.ts'
import {physical} from './e2/instruments.ts'
import {g as gravity} from './e2/model.ts'
import {padFlareChord} from './gamepad.ts'
import {clamp,type Plane} from './core.ts'
import {conciseHud,label,polygon,stroke,white,type Layout,type Context} from './hudCanvas.ts'

// Reuse the existing tape, never stack another warning over damage or
// ground recovery. Both the load history and speed trend come from flight.
export function turnCostHint(a:Plane,hint:string){
  if(hint&&!hint.startsWith('高速'))return hint
  if(a.lowAssist||a.returnTurn||a.returnDive)return hint
  if(physical(a)){
    // Trading speed for height alone is not an energy loss. Use the onset
    // of a sustained pull for coaching, then give the tape back to the pilot.
    if(a.speedRate>=-1.2||a.vy+a.speed*a.speedRate/gravity>=-25||
      a.sustained<=.25||a.sustained>=.78)return hint
  }else if(a.speed<185||a.speedRate>=-3)return hint
  return a.normalG>5.2&&a.sustained>.20&&Math.abs(Math.sin(a.bank))>.62?(conciseHud?'急转掉速':'急转掉速 · 松杆'):hint
}

// Leave the aircraft and both instruments clear. Prefer one concise row of
// actual bound keys to a paragraph, including after the player remaps them.
export function keyHints(g:Context,layout:Layout,time:number,free:boolean,k:Keymap,gamepad=false,manual=false,beam=false){
  const {w,h,unit,pad,width}=layout
  const groups=gamepad?[
    ...free?[['左摇杆',manual?'滚转俯仰':'转向俯仰'],['LB / RB','微调机头'],['LT / RT','调速']]:[['A','主武器'],['B','导弹']],
    ...beam?[]:[['↑','装填']],['↓','襟翼'],
    ...free?[]:[['X','换组'],[padFlareChord.replace(' + ','+'),'诱饵'],['长按 Y','观察']],['LB+RB','回正'],['Start','暂停']]:
    free?[[k.dive,'俯冲'],[k.pull,'拉起'],[k.bankLeft+' / '+k.bankRight,'滚转'],
    [k.yawLeft+' / '+k.yawRight,'微调机头'],[k.powerUp+' / '+k.powerDown,'油门'],[k.flaps,'襟翼'],[k.look,'环视'],['Esc','暂停']]:
    [[k.fire,beam?'持续照射':'主武器'],...beam?[]:[[k.reload,'装填']],[k.zoom,'放大'],[k.missile,'导弹'],[k.cycleStore,'切换'],[k.flare,'诱饵'],[k.flaps,'襟翼'],[k.targetView,'观察'],['Esc','暂停']]
  const keyWidths=groups.map(([key])=>Math.max(24,Array.from(key).reduce((n,c)=>n+(c.charCodeAt(0)>127?13:7),12)))
  const gaps=groups.map(([,name])=>30+name.length*13.5)
  const span=keyWidths.reduce((sum,n,i)=>sum+n+gaps[i],-20)
  const u=Math.min(unit,(w-2*(pad+width+18))/span)
  if(u<.78)return
  g.save()
  g.translate((w-span*u)*.5,h-Math.round(34*unit));g.scale(u,u)
  g.globalAlpha=clamp(10-time,0,1)
  let x=0
  for(let i=0;i<groups.length;i++){
    const [key,name]=groups[i],n=keyWidths[i]
    g.fillStyle='#1018299e';g.fillRect(x,-11,n,22)
    g.strokeStyle='#e5edffa6';g.lineWidth=1;g.strokeRect(x,-11,n,22)
    label(g,key,x+n*.5,.5,12.5,white,'center',false,false)
    label(g,name,x+n+8,.5,13.5,white,'left')
    x+=n+gaps[i]
  }
  g.restore()
}

export function alertCaption(g:Context,message:string,x:number,y:number,size:number,tint:string){
  const n=Math.min(165,Array.from(message).reduce((n,c)=>n+size*(c.charCodeAt(0)>127?.5:.29),18))
  const high=size*.98
  g.save();g.translate(x,y)
  polygon(g,[[-n,-high],[n,-high],[n-7,high],[-n+7,high]])
  g.fillStyle='#0d1422b8';g.fill()
  g.beginPath();g.moveTo(-n,-high);g.lineTo(-n+7,high);g.moveTo(n,-high);g.lineTo(n-7,high)
  stroke(g,tint,2.6)
  label(g,message,0,.5,size,tint,'center',false,false,2*n-22)
  g.restore()
}

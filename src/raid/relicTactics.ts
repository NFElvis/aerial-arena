import {since} from './rules.ts'
import {clamp,relative} from '../core.ts'
import type {Raid,RaidInput,RaidSense} from './types.ts'
import {breakFormation,crossfire,readBreak} from './pursuit.ts'
import type {World} from './physicsPilot.ts'

export const scissors=10,crossRoll=11,snap=12

// Angles come from a current visual contact. Looking back along the
// opponent's nose is a threat estimate, independent of camera or inputs.
export function relicPlan(s:Raid,o:RaidSense,command:RaidInput):RaidInput{
  const a=s.p[0],t=a.tactics!,stage=a.stage??1,c={...command,vector:0}
  if(stage===1){c.missile=false;c.select=undefined}
  if(!o.visible||a.returnTurn||a.returnDive||a.lowAssist||o.obstacleAhead||a.stalled)return c
  const b=o.other,d=o.target.range,r=o.target
  const off=Math.hypot(r.right*Math.cos(a.pitch),r.up)
  const facing=Math.cos(b.pitch)*((b.x-a.x)*Math.sin(b.yaw)+(b.z-a.z)*Math.cos(b.yaw))+(a.y-b.y)*Math.sin(b.pitch)
  const threat=Math.acos(clamp(facing/Math.max(1,d)))
  const along=(a.vx*b.vx+a.vy*b.vy+a.vz*b.vz)/Math.max(1,a.speed*b.speed)
  const closing=((a.vx-b.vx)*(b.x-a.x)+(a.vy-b.vy)*(b.y-a.y)+(a.vz-b.vz)*(b.z-a.z))/Math.max(1,d)
  const safe=o.clearance>290&&a.y-o.terrainAhead>255+Math.max(0,-a.vy)*1.8&&o.edge>1160&&a.y<3700
  const canDive=o.clearance>1280&&a.y-o.terrainAhead>1260&&a.speed<225
  const urgent=(o.incomingTime??9)<1.04
  const lesson=since(s.config.rules,7)
  const learned=lesson?readBreak(s,o.targetId):0
  const bracket=lesson&&stage>1&&s.p.length>2?crossfire(s as World):0
  let side=off>2.21&&Math.abs(a.bank)>.68?-Math.sign(a.bank):Math.sign(r.right||1)
  // Break across the thinner side when the pursuers bracket the nose.
  if(off>1.7&&Math.abs(bracket)>.47)side=-Math.sign(bracket)
  else if(off>2.3&&learned&&Math.abs(a.bank)<.6)side=learned
  const lane=a.style<.5?-1:1
  const ready=!t.mode&&s.tick>=t.next&&safe
  if(stage===1){
    // A single slow, predictable nose pass offers both enemies a perfect
    // firing line. Once past the merge turn back across the second shooter.
    if(since(s.config.rules,9)&&s.phase?.merge!==undefined&&safe&&!t.mode&&off>1.24&&d<1540){
      c.cursorX=c.cursorY=undefined;c.right=side
      c.up=clamp((a.y>1860?-.40:.48)-a.pitch*1.43,-.63,.76)
      c.thrust=a.speed>223?-.42:1;c.boost=a.speed<160&&a.boost>40
      return c
    }
    if(!safe||t.mode)return c
    // Offset in the distance, then align on a moving nose-on pass. Let the
    // normal emergency pilot evade an incoming round. No stage-one missiles.
    const long=o.incomingType==='horizon'&&(o.incomingTime??9)<2.1
    if(long){
      c.flare=false;c.cursorX=c.cursorY=undefined
      c.right=lane;c.up=clamp(.07-a.pitch*1.3,-.32,.52)
      c.thrust=1;c.boost=a.speed<235
      return c
    }
    if(o.incomingType==='standard'&&(o.incomingTime??9)<2.14&&d>1670){
      c.flare=false;c.cursorX=c.cursorY=undefined
      c.right=-lane;c.up=clamp((o.clearance>625?-.48:.26)-a.pitch*1.42)
      c.thrust=a.speed>220?-.65:.67;c.boost=false
      return c
    }
    if(d>1310&&off<1.25&&(!urgent||!!a.flares&&!a.flareCD)){
      const lateral=lane*clamp((d-1530)/2000,0,1)*.135
      c.right=clamp((r.right+lateral)*2)
      c.up=clamp(r.up*1.65+clamp((d-1740)/1350,0,1)*.044,-.54,.67)
      c.cursorX=c.cursorY=undefined;c.thrust=d<3050&&a.speed>214?-.82:1;c.boost=a.boost>44&&a.speed<235&&d>2900
    }
    if(d<1540&&d>400&&off<.68){
      c.thrust=a.speed>202?-.86:.63;c.boost=false
      const look=clamp(d/1650+.14,.18,.85)
      const lead=relative(a,{x:b.x+b.vx*look,y:b.y+b.vy*look,z:b.z+b.vz*look})
      c.cursorX=clamp(lead.right*1.7)
      c.cursorY=clamp(lead.up*1.7);c.cursorLimit=1
      c.right=clamp(c.cursorX*1.32);c.up=clamp(c.cursorY*1.3)
    }
    if(ready&&d<840&&d>115&&closing>90&&!t.sorties&&a.speed>127){
      // Begin rolling before crossing the enemy's sight line. Stay out of
      // their velocity vector and let the crossing break the head-on duel.
      c.vector=lane*(Math.abs(r.right)<.35?scissors:crossRoll)
    }
    if(ready&&d<1040&&off>1.8&&threat<.67&&!urgent&&a.speed>128)c.vector=side*crossRoll
    return c
  }
  const final=stage===3
  const nose=off<.27&&d>168&&d<1500
  const pending=a.arsenal&&a.arsenal.kind!=='fence'&&a.arsenal.age<a.arsenal.charge
  const burst=a.talonBurst||c.fire||c.missile||a.lock>=9&&!a.recycle
  const atRisk=threat<.70&&d<1400
  const opening=t.since<(s.phase?.since??0)&&threat<.96
  const circling=Math.abs(t.levelTicks)>(final?258:327)||Math.abs(t.arc)>3.03
  const catchUp=off>1.17&&d<1070&&(along>.14&&threat<1.25||threat<.67)
  const vector=!a.modules?.vector.disabled&&a.engine<.56&&a.boost>3&&a.speed>130&&a.speed<228
  const vertical=a.y<2910&&a.speed>151&&a.speed<239&&Math.abs(a.pitch)<.89
  if(t.mode||!safe)return c
  const rush=off>1.19&&threat<.49&&closing>65&&d<840
  const pursuer=off>1.79&&threat<.77&&along>.31&&(d<370||d<575&&closing>23)
  if(s.config.rules==='R8'&&s.tick>=t.next-86&&!urgent&&!pending&&!a.arsenal&&!a.vent&&!a.shoulder?.locking&&
      (t.cobraUntil??0)<=s.tick&&Math.abs(bracket)<.54&&vector&&a.boost>14&&o.clearance>520&&a.y<3080&&
      Math.abs(a.pitch)<.67&&d>112&&(rush||pursuer)){
    c.vector=side*13;c.missile=false;c.fire=false
    return c
  }
  if(lesson){
    const escape=breakFormation(s,o,c)
    if(escape)return escape
  }
  // A close and fast pursuer is likely to overshoot. Trade energy briefly,
  // but don't show the same slow target to someone else's approaching gun.
  const lure=s.phase?.pursuit?.trap
  if(!a.inertial&&lesson&&!final&&lure!==undefined&&o.targetId===s.phase?.pursuit?.lured&&s.tick-lure<48&&Math.abs(bracket)<.47&&
     !urgent&&!pending&&ready&&threat<.77&&off>1.48&&a.speed>148&&d>255&&d<660&&along>.28){
    c.cursorX=c.cursorY=undefined
    c.thrust=-1;c.boost=false;c.flaps=true
    c.right=(learned||side)*.58;c.up=clamp(.25-a.pitch*1.2,-.38,.61)
    return c
  }
  if(lesson&&Math.abs(bracket)>.62&&!urgent&&!pending&&!nose&&a.speed>139&&off>.95&&d<1250){
    c.cursorX=c.cursorY=undefined;c.thrust=1;c.flaps=false
    c.boost=a.speed<241&&a.boost>(a.boosting?1:13)
    c.right=-Math.sign(bracket)
    c.up=clamp((canDive&&a.y-b.y>250?-.55:.46)-a.pitch*1.52,-.64,.8)
    if(ready&&t.last!==crossRoll)c.vector=-Math.sign(bracket)*crossRoll
    return c
  }
  // Use the unpowered interval after discharge to move across the target's
  // nose. A second horizontal chase is a poor use of that cooling time.
  const cooling=(a.vent??0)>57
  const longArc=Math.abs(t.levelTicks)>335
  if((cooling||longArc)&&!urgent&&!pending&&a.speed>120&&(!nose||cooling)){
    if(ready){
      const breakUp=vertical&&t.last!==6&&a.y<2440
      c.vector=side*(canDive&&a.y>b.y+170?7:breakUp?6:cooling?crossRoll:8)
    }else{
      c.cursorX=c.cursorY=undefined;c.thrust=1
      c.right=clamp(-a.bank*.62,-.58,.58)
      c.up=clamp((canDive&&a.y>b.y?-.7:.56)-a.pitch*1.3,-.83,.9)
    }
    return c
  }
  if(nose&&a.rockets&&!a.recycle&&a.lock>4&&d>350&&d-closing*.52>138)c.missile=true
  if(ready&&!urgent&&!pending&&a.speed>117&&d<1880){
    let choice=0
    const pressing=final&&atRisk&&off>.44&&d<1140&&d>250
    if((!a.inertial||closing>37&&d<570)&&vector&&o.clearance>475&&(catchUp||pressing)&&t.last!==5&&t.last!==snap)
      choice=final?snap:5
    else if((circling||o.closeTime>2.3)&&d<820&&along>.28&&threat>1.8&&t.last!==crossRoll&&a.speed>138)
      choice=crossRoll
    else if(!burst&&!nose&&off>.31){
      const commit=opening||atRisk||circling&&threat<.86+.52*a.style||Math.abs(t.levelTicks)>433
      if(commit&&canDive&&a.y-b.y>125&&t.last!==7)choice=7
      else if(commit&&vertical&&t.last!==6)choice=6
      else if((!a.inertial||closing>25)&&final&&vector&&atRisk&&d<1050&&t.last!==snap)choice=snap
      else if(atRisk&&a.speed>139&&d>300&&t.last!==crossRoll)choice=crossRoll
      else if(a.speed<141&&d<930&&t.last!==8&&s.tick-t.lastExit>780)choice=8
      else if(commit&&t.last!==9)choice=9
      else if(commit&&t.last===9)choice=crossRoll
    }
    if(choice)c.vector=choice*side
  }
  if(!c.vector&&!urgent&&!nose&&off>.41){
    c.thrust=1
    c.boost=a.speed<(final?205:196)&&a.boost>(a.boosting?2:16)
    if(c.boost)c.flaps=false
    c.cursorX=c.cursorY=undefined
    // A repeated outward break is a wager. The opponent can reverse it.
    c.right=clamp(side*Math.min(1,Math.abs(r.right)*2.28))
    if(learned)c.right=clamp(c.right+learned*clamp((d-450)/900,0,1)*.24*clamp(along))
    c.up=clamp(r.up*1.58+.06,-.81,.9)
    if(circling&&s.tick<t.next&&threat<.92){
      c.cursorX=c.cursorY=undefined
      c.up=clamp((canDive&&a.y>b.y?-.68:.71)-a.pitch*1.55,-.77,.84)
      c.right=clamp(-a.bank*.65,-.59,.59)
    }
  }
  if(!c.vector&&!urgent&&off<=.41&&d>120&&d<1590){
    const look=clamp(d/(final?1980:1560)+.17,.17,1.15)
    const lead=relative(a,{x:b.x+b.vx*look,y:b.y+b.vy*look,z:b.z+b.vz*look})
    c.cursorX=clamp(lead.right*1.67);c.cursorY=clamp(lead.up*1.67);c.cursorLimit=1
    c.right=clamp(c.cursorX*1.4);c.up=clamp(c.cursorY*1.48)
  }
  if(!c.vector&&!urgent&&!pending&&d<575&&along>.42&&threat>1.94&&off<.84){
    // Press through a close stern pass instead of matching speed and
    // firing indefinitely from the blind spot. Pull past one shoulder.
    c.thrust=1;c.boost=a.speed<222&&a.boost>(a.boosting?2:12);c.flaps=false
    if(d<235&&closing>18){
      c.cursorX=c.cursorY=undefined
      c.right=lane*.54;c.up=clamp(.52-a.pitch)
    }
  }
  if(a.boost<6&&!urgent&&!c.vector)c.boost=false
  return c
}

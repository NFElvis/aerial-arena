import {Vector3 as V} from 'three'
import {ahead,position,clamp,skyDist} from '../core.ts'
import {frameOf,capturePose} from '../projectiles.ts'
import {trace} from './hitProfile.ts'
import {inSight} from '../sight.ts'
import {sweepScene} from 'arena:e8'
import {X39_Laser,X39_Muzzle,X39_Salvo} from './aceModel39Layout.ts'
import type {Raid,Arsenal,Aim,RaidPlane,RaidRound,RaidContact} from './types.ts'

type Mode=Arsenal['kind']
const names={salvo:'赤潮',lance:'贯星',sun:'日冕',fence:'断层'}
const mount=(p:RaidPlane,offset:Aim)=>new V(...offset).applyQuaternion(frameOf(p)).add(p)
const velocity=(p:RaidPlane)=>new V(p.vx,p.vy,p.vz)
const speed=54
const asVec=(a:Aim)=>new V(...a)
const coordinates=(v:V):Aim=>[v.x,v.y,v.z]
const arc=(kind:Mode)=>kind==='lance'?.84:kind==='salvo'?.38:-.42
const station=(kind:Mode)=>kind==='salvo'?X39_Salvo[0]:kind==='lance'?X39_Muzzle:X39_Laser
const beamLength=3100,lanceRange=5700

// Select a weapon only for a current contact. No inspection of the other
// pilot's controls, future path, decoys or cooldowns. Once committed the
// main gun and the sweeping laser follow a fixed prediction in world space.
function acquire(s:Raid){
  const a=s.p[0],bank=a.powerUnit!
  if(s.tick<bank.ready||s.tick%5)return
  const hard=s.config.boss==='elite',stage=a.stage??1
  let best=0
  for(const [j,p] of s.p.entries()){
    if(!j||!p.life||!inSight({...a,clouded:p.clouded},p))continue
    const range=skyDist(a,p),dot=ahead(a).dot(position(p).sub(a).normalize())
    const possible:Mode[]=[]
    if(stage>=2&&range<2600&&range>280&&!a.modules?.radar.disabled)possible.push('sun')
    if(range<4180&&range>810&&bank.salvo&&!a.modules?.radar.disabled)possible.push('salvo')
    if(range<5350&&range>410)possible.push('lance')
    for(const kind of possible){
      if(dot<arc(kind)||!bank[kind])continue
      if(kind==='sun'){
        const bore=position(p).sub(mount(a,X39_Laser)).normalize().applyQuaternion(frameOf(a).invert())
        if(bore.y<-.19)continue
      }
      const score=2+(kind==='salvo'?3.2:kind==='sun'?2.25:1)+(s.target[0]===j?.55:0)+(j===1?.64:0)+dot-(bank.previous===kind?1.65:0)
      if(score<=best)continue
      best=score
      const at=mount(a,station(kind))
      const charge=kind==='lance'?(hard?55:71):kind==='sun'?(hard?63:79):58
      const duration=kind==='lance'?19:kind==='sun'?86:44
      const side=(s.config.seed+bank.lance+bank.sun)%2?1:-1
      const axis=position(p).sub(at).cross(new V(0,1,0)).normalize().multiplyScalar(side)
      axis.y=kind==='sun'?.24*side:.07
      a.arsenal={kind,charge,duration,target:j,age:0,aim:coordinates(position(p)),origin:coordinates(at),
        end:coordinates(position(p)),side,fired:0,axis:coordinates(axis.normalize()),velocity:coordinates(velocity(p))}
    }
  }
  if(a.arsenal){
    const {kind,target,charge}=a.arsenal
    s.events.push({tick:s.tick,type:'warning',weapon:kind,actor:0,target,detail:names[kind]+'蓄能',value:charge})
  }
}

function shot(s:Raid,r:Arsenal,origin:V,dir:V){
  const hard=s.config.boss==='elite',salvo=r.kind==='salvo'
  const q:RaidRound={owner:0,target:r.target,id:-(s.tick*8+1),born:s.tick,lane:r.fired,rail:r.fired,
    x:origin.x,y:origin.y,z:origin.z,dx:dir.x,dy:dir.y,dz:dir.z,kind:salvo?'chaser':'bolt',
    power:salvo?(hard?13:10):(hard?29:22),pace:salvo?5.2:speed,remaining:salvo?282:lanceRange,
    lured:false,steered:false,closest:origin.distanceTo(position(s.p[r.target])),special:r.kind,
    ...(salvo?{card:'standard' as const,beat:1,modern:true}:{gun:'heavy' as const})}
  s.projectiles.push(q)
  r.fired++
}

// Continuous beam. All hulls and the terrain can cut it short, including a
// wingman crossing the scan. Every illuminated tick contributes to damage.
function sweep(s:Raid,r:Arsenal,origin:V,aim:V){
  const step=r.age-r.charge
  const distance=origin.distanceTo(aim)
  const width=clamp(distance*.082,53,179)
  const offset=step<0?-1:Math.min(1,-1+2*step/(r.duration-1))
  const dir=aim.addScaledVector(asVec(r.axis),width*offset).sub(origin).normalize()
  const end=origin.clone().addScaledVector(dir,beamLength)
  const base=capturePose(s.p[0])
  if(trace(s.p[0],origin,origin.clone().addScaledVector(dir,36),base,base,0).hit){
    r.end=r.origin
    return
  }
  const at=sweepScene(origin,end,s.p[0].map,1,beamLength)
  let t=at?.time??1,j=-1,part:RaidContact['part'],side=0
  if(step>=0)for(let i=1;i<s.p.length;i++){
    const p=s.p[i]
    if(!p.life)continue
    const v=position(p).sub(origin),along=v.dot(dir)
    if(along<0||along>beamLength*t)continue
    if(v.addScaledVector(dir,-along).lengthSq()>32**2)continue
    const pose=capturePose(p)
    const contact=trace(p,origin,end,pose,pose,1.85+.001*along)
    if(contact.hit&&contact.time<t){
      t=contact.time;j=i;side=contact.side
      part=contact.hit==='wing'?(side<0?'port':'starboard'):contact.hit==='tail'?'tail':contact.powerBay?'engine':'hull'
    }
  }
  end.lerpVectors(origin,end,t)
  r.end=coordinates(end)
  if(step<0)return
  if(j>=0||at&&step%3===0){
    s.contacts.push({owner:0,id:-s.tick*8-3,target:j,kind:'bolt',gun:'laser',special:'sun',
      surface:j<0?at!.surface:part==='port'||part==='starboard'?'wing':part==='tail'?'tail':'body',side,
      x:end.x,y:end.y,z:end.z,fromX:origin.x,fromY:origin.y,fromZ:origin.z,
      ...(j>=0?{part,power:s.config.boss==='elite'?3.5:2.5}:{})})
  }
}

export function weapons(s:Raid){
  const a=s.p[0],bank=a.powerUnit
  if(!bank||!a.duel||!a.life||a.relic)return
  if(a.arsenal)a.arsenal.age++
  else acquire(s)
  const r=a.arsenal
  if(!r)return
  const b=s.p[r.target],kind=r.kind,step=r.age-r.charge
  const abort=(reason:string)=>{
    if(step<0)s.events.push({tick:s.tick,type:'burst',actor:0,target:r.target,detail:names[kind]+'中断 · '+reason,weapon:'abort'})
    bank.ready=s.tick+(step<0?110:kind==='lance'&&bank.salvo?142:s.config.boss==='elite'?360:438)
    delete a.arsenal
  }
  if(step>=r.duration){abort('结束');return}
  if((kind==='sun'||kind==='salvo')&&a.modules?.radar.disabled){abort('雷达受损');return}
  const origin=mount(a,station(kind))
  r.origin=coordinates(origin)
  const axis=asVec(r.axis)
  const lead=kind==='lance'?skyDist(a,b)/(speed*60):kind==='sun'?.64:0
  const freeze=kind==='lance'?24:kind==='sun'?13:0
  if(step<=-freeze){
    if(!b.life||!inSight({...a,clouded:b.clouded},b)){abort('丢失目标');return}
    const direction=position(b).sub(origin).normalize()
    if(direction.dot(ahead(a))<arc(kind)-.2){abort('脱离射界');return}
    r.velocity=coordinates(velocity(b))
    r.aim=coordinates(position(b).addScaledVector(velocity(b),lead+freeze/60))
  }
  if(step===0){
    bank[kind]=(bank[kind]??1)-1;bank.previous=kind
    s.events.push({tick:s.tick,type:'launch',actor:0,target:r.target,detail:names[kind]+(kind==='salvo'?'六联齐射':kind==='lance'?'重炮':'横扫'),weapon:kind})
  }
  const aim=asVec(r.aim)
  if(kind==='sun'){
    if(step>0&&aim.clone().sub(origin).normalize().dot(ahead(a))<-.86){abort('机体遮挡');return}
    sweep(s,r,origin,aim)
    return
  }
  if(kind==='lance'){
    if(step>0)aim.addScaledVector(asVec(r.velocity),step/60)
    const dir=aim.sub(origin).normalize()
    if(dir.dot(ahead(a))<.53){abort('脱离射界');return}
    const end=origin.clone().addScaledVector(dir,lanceRange)
    const terrain=sweepScene(origin,end,a.map,1,lanceRange)
    if(terrain)end.lerpVectors(origin,end,terrain.time)
    r.end=coordinates(end)
    if(step>=0&&step%6===0&&r.fired<3){
      const lateral=[0,-14,14][r.fired]
      const d=asVec(r.aim).addScaledVector(asVec(r.velocity),step/60).addScaledVector(axis,lateral).sub(origin).normalize()
      shot(s,r,origin,d)
    }
    return
  }
  if(step<0||step%7!==0||r.fired>=6)return
  const rail=r.fired,sign=rail%2?1:-1,pair=rail>>1
  const pos=mount(a,X39_Salvo[rail])
  const visible=s.p.flatMap((p,i)=>i&&p.life&&inSight({...a,clouded:p.clouded},p)&&position(p).sub(pos).normalize().dot(ahead(a))>.12?[i]:[])
  if(!visible.length){abort('丢失目标');return}
  const target=visible[(pair+Math.max(0,visible.indexOf(r.target)))%visible.length]
  const path=position(s.p[target]).sub(pos).normalize()
  const spread=new V(sign*(.29-.055*pair),[.13,.32,.04][pair],0).applyQuaternion(frameOf(a))
  shot(s,r,pos,path.add(spread).normalize())
  s.projectiles[s.projectiles.length-1].target=target
  s.projectiles[s.projectiles.length-1].closest=skyDist(a,s.p[target])
}

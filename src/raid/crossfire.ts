import {since} from './rules.ts'
import {ahead,clamp,position,skyDist} from '../core.ts'
import type {World} from './physicsPilot.ts'

export type CrossfireStatus={active:boolean,angle:number,spotter:number}

// Deterministic crossfire geometry check between an attacker and a visible,
// actively engaging wingman. Keeps the evaluation independent of cameras or HUD.
export function crossfireStatus(s:World,attackerId:number):CrossfireStatus{
  const none:CrossfireStatus={active:false,angle:0,spotter:-1}
  if(!since(s.config.rules,10)||s.p.length<=2||attackerId<=0)return none
  const boss=s.p[0],attacker=s.p[attackerId]
  if(!boss.life||!attacker?.life||s.tracks[attackerId]?.sight?.tick!==s.tick)return none
  const dA=skyDist(boss,attacker)
  if(dA<1)return none
  const uA=position(attacker).sub(boss).divideScalar(dA)

  let bestAngle=0,bestSpotter=-1
  for(let k=1;k<s.p.length;k++){
    if(k===attackerId)continue
    const mate=s.p[k]
    if(!mate.life||s.tracks[k]?.sight?.tick!==s.tick)continue
    const dK=skyDist(boss,mate)
    if(dK<80||dK>2200)continue
    const uK=position(mate).sub(boss).divideScalar(dK)
    const aggro=ahead(mate).dot(uK.clone().negate())>=0.45||
      s.target[0]===k||boss.arsenal?.target===k||boss.shoulder?.locking?.target===k
    if(!aggro)continue
    const deg=Math.round(Math.acos(clamp(uA.dot(uK),-1,1))*180/Math.PI)
    if(deg>bestAngle){bestAngle=deg;bestSpotter=k}
  }
  if(bestSpotter<0)return none
  const inArc=bestAngle>=60&&bestAngle<=155
  const offBossNose=ahead(boss).dot(uA)<0.82
  const bossPinned=s.target[0]===bestSpotter||boss.arsenal?.target===bestSpotter
  return {active:inArc&&(offBossNose||bossPinned),angle:bestAngle,spotter:bestSpotter}
}

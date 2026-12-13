import type {Airframe} from './fleet.ts'
import {noses} from './planform.ts'

import {canopy,inlet,wingSkin,type Builder} from './sculpt.ts'

// The wing is lofted through a different set of span stations for each model.
// The leading bevel, outer tip, segmented trailing edge, and underside all
// follow that same outline, including on the reversed wing.
export function makeVariant(id:Exclude<Airframe,'falcon'>,b:Builder){
  const {paint,silver,shell,nozzle}=b
  const small=id==='wisp',fast=id==='volt',heavy=id==='orca'
  const nose=noses[id]
  const radius=small?.94:heavy?1.28:fast?.95:1
  const cap=nose+(fast?3.68:2.44)
  const front=[cap,radius*.67,radius*.55,-.03]
  shell([[nose,.006,.008,-.14],[nose+.44,.13,.104,-.1],[nose+(cap-nose)*.65,radius*.49,radius*.39,-.08],front],b.cone)
  shell([front,[cap+.057,front[1]+.017,front[2]+.017,-.03]],silver)
  shell([[cap-.019,front[1]+.003,front[2]+.003,-.03],[cap+.011,front[1]+.009,front[2]+.009,-.03]],b.black)
  const hull=small?[
    [-5.82,.86,.66,.01],[-3.8,1.06,.86,.06],[-2.43,1.34,.89,.02],[.55,1.39,1.13,-.01],
    [3.89,1.21,1.05,.02],[5.23,1.02,.99,.03]
  ]:heavy?[
    [-6.45,1.19,.96,.01],[-4.76,1.51,1.12,.01],[-2.46,1.9,1.2,.05],[1,2.46,1.14,.12],
    [3.78,2.37,.97,.13],[5.53,1.79,.77,.11],[6.38,.62,.51,.13],[7.28,.29,.34,.12],[7.62,.15,.23,.15],[7.71,.01,.02,.15]
  ]:fast?[
    [-7.32,.84,.62,.04],[-5.27,.95,.76,.09],[-3.24,1.37,.85,.09],[-1.2,1.85,.84,.07],
    [2.75,2.13,.83,.12],[5.69,2.19,.81,.11],[6.54,1.68,.67,.07],[7.36,.63,.427,.04],[8.16,.13,.21,.03],[8.34,.02,.02,.03]
  ]:[
    [-6.13,.88,.64,.02],[-4.59,1.05,.82,.07],[-3.03,1.42,.93,.08],[-.62,2.16,.9,.1],
    [2.47,2.41,.9,.05],[4.82,2.17,.8,0],[5.49,1.73,.68,0],[6.08,.74,.421,0],[7.41,.11,.2,0],[7.53,.01,.02,0]
  ]
  shell([front,...hull],paint)
  canopy(id,b)
  const cy=heavy?1.07:small?.81:.8,cz=fast?-5.56:small?-3.65:heavy?-4.61:-4.15
  shell([[cz+1.85,.52,.31,cy+.14],[cz+2.48,.62,.43,cy+.136],[cz+3.24,.68,.42,cy+.15],
    [1.21,.62,.34,cy+.08],[4.48,.32,.24,cy],[small?5.21:6.2,.14,.09,cy-.42]],paint)
  if(small)nozzle(0,.005,6.38,1.16)
  for(const side of [-1,1]){
    wingSkin(id,side,b)
    inlet(id,side,b)
    const boom=heavy?2.91:fast?1.22:1.31
    if(!small){
      const end=heavy?6.21:fast?7.14:5.84
      const inlet=fast?-4.22:heavy?-3.45:-3.3
      const mx=heavy?1.21:boom
      shell([[inlet,.04,.04,-.09],[inlet+.46,.58,.49,-.14],[inlet+1.23,.83,.72,-.12],
        [inlet+2.37,1.02,.89,-.11],[2.13,1.09,.97,.01],[end-1.07,1,.98,.02],[end,.94,.94,.01]],paint,mx*side)
      nozzle(side*mx,.02,end+1.17,heavy?1.1:fast?1.06:1.02)
      if(heavy){
        shell([[-2.74,.09,.1,.21],[-2.21,.49,.37,.2],[-.89,.71,.61,.23],[2.84,.69,.61,.3],
          [5.19,.47,.42,.39],[7.41,.32,.34,.3],[8.19,.04,.11,.26]],paint,boom*side)
      }
    }
  }
}

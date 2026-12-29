// Issue the earliest possible launch request on every tick. Do not
// reset the target or remove ordnance while measuring a sequence.
import {e8Step} from './physical.mjs'
import {matchSetup} from '../../src/catalog.ts'
import {setRange} from '../../src/e6/range.ts'
import {HZ} from '../../src/core.ts'

export function salvo(pack,missile,sim=e8Step,swap,range=1250){
  const setup=matchSetup(new URLSearchParams({jet:'falcon',gun:'classic',pack,missile}))
  setup.red={jet:'falcon',gun:'classic',pack:'--------',missile:'standard'}
  const s=sim.create(false,381,setup)
  setRange(s,'trail',sim.trim)
  const [a,b]=s.p
  b.z=a.z-range
  const groups=[],hits=[],locks=[]
  let last=0
  while(s.winner===null&&s.tick<900&&(a.rockets||a.flight)){
    const select=swap&&a.departure!==undefined?swap:undefined
    sim(s,[{lever:.26,missile:true,select},{lever:.26}])
    if(a.lock===1)locks.push(s.tick)
    if(a.departure===s.tick){
      const shots=s.projectiles.filter(p=>p.owner===0&&p.born===s.tick)
      groups.push({tick:s.tick,id:a.missile,seconds:s.tick/HZ,count:shots.length,wait:a.recycle})
    }
    if(a.rocketHits>last){
      hits.push({tick:s.tick,delta:a.rocketHits-last,life:b.life})
      last=a.rocketHits
    }
  }
  return {pack,missile,groups,hits,locks}
}
if(import.meta.main){
  for(const [pack,id,swap] of [['MMMM----','standard'],['SSSS----','swift'],['LLLL----','horizon'],
      ['DDDD----','twin'],['RRRR----','comet'],['NN------','nova'],['MSSS----','standard','swift']]){
    console.log(JSON.stringify(salvo(pack,id,e8Step,swap)))
  }
}

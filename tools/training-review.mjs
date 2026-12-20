// Headless, mirrored drill against one fixed exhibition pilot.
// The benchmark can shoot back. It does not model a human player's skill.
import {bot,create,step,sense,BRAIN,HZ} from '../src/core.ts'
import {trainingKit,trainingPilot,trainingLevels} from '../src/training.ts'
import {arenaIds} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {packed} from '../src/payload.ts'

const tier=process.argv[2]
if(tier&&!Object.hasOwn(trainingLevels,tier))throw Error('可选 rookie、hunter、ace')
const setup=jet=>packed({jet,gun:'classic',missile:'standard'},'MMMMSSLB')
function play(level,map,jet,index,seat){
  const own=trainingKit(setup(jet),level),rival=setup('falcon')
  const [blue,red]=seat?[rival,own]:[own,rival]
  const s=create(false,12+index*359,{map,blue,red,physics:'realistic'})
  const pilot=s.p[seat],stores=pilot.rockets
  let actions,window=0,contact=false,locks=0
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      const a=sense(s,seat),b=sense(s,1-seat)
      const player=bot(b,'rookie'),enemy=trainingPilot(a,level)
      actions=seat?[player,enemy]:[enemy,player]
      if(b.visible&&b.target.range<1100&&Math.hypot(b.target.right,b.target.up)<.24)window+=BRAIN/HZ
    }
    step(s,actions)
    contact||=!!s.collision
    if(pilot.lock)locks++
  }
  if(level!=='ace'&&(locks||pilot.podShots||pilot.rockets!==stores))throw Error('训练挂载限制失效')
  if(level==='rookie'&&pilot.shots)throw Error('雏燕开火')
  return {won:s.winner===seat,draw:s.winner===2,contact,crash:pilot.crashed,
    duration:s.tick/HZ,window,hits:pilot.hits,missiles:stores-pilot.rockets,opponentLoss:100-s.p[1-seat].life}
}
for(const level of tier?[tier]:Object.keys(trainingLevels)){
  const rows=arenaIds.flatMap(map=>jetIds.flatMap((jet,j)=>[0,1].map(i=>play(level,map,jet,j,i))))
  const sum=k=>rows.reduce((n,r)=>n+Number(r[k]),0)
  const avg=k=>+(sum(k)/rows.length).toFixed(1)
  console.log(level,{games:rows.length,wins:sum('won'),draws:sum('draw'),contacts:sum('contact'),
    crashes:sum('crash'),meanSeconds:avg('duration'),meanSightSeconds:avg('window'),
    gunHits:avg('hits'),storesUsed:avg('missiles'),opponentLoss:avg('opponentLoss')})
}

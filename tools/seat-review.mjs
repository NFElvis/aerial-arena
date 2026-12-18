// Swap the simulation slots while leaving the real aircraft, spawn positions,
// pilot streams and loadouts in place. This is deliberately NOT a scored leg.
import {readFile} from 'node:fs/promises'
import {assemble,assigned,roster} from '../src/challengers.ts'
import {arenaIds} from '../src/catalog.ts'
import {digest,officiate,programSeat} from '../src/contest.ts'
import {recordSight} from '../src/sight.ts'
const template=await readFile(new URL('../examples/challenge/flight.template.js',import.meta.url),'utf8')
const guest=await readFile(new URL('../examples/challengers/yaozi.pilot.js',import.meta.url),'utf8')
const [count='2',base='order-a',maps='all']=process.argv.slice(2)
let matches=0,failed=0
for(const map of maps==='all'?arenaIds:maps.split(',')){
  let changed=0
  for(let k=0;k<+count;k++)for(let i=0;i<roster.length;i++){
    const pair=[roster[i],k%2?roster[(i+3)%roster.length]:'yaozi']
    const draw=(await digest(base+'/'+k+'/'+i)).slice(0,32)
    const players=pair.map(id=>({kit:assigned(id)}))
    const sources=pair.map(id=>id==='yaozi'?guest:assemble(id,template))
    const trace=[]
    let first
    async function run(reverse){
      const {score,contact,failures}=await officiate({map,draw,players},j=>programSeat(sources[j^reverse],draw,j^reverse),{
        frame(s){
          if(reverse&&s.tick===0){s.p.reverse();s.sight=null;recordSight(s)}
          const [a,b]=[s.p[reverse],s.p[1-reverse]]
          const row=[s.sight?.tick,s.projectiles.length]
          for(const p of [a,b])row.push(p.x,p.y,p.z,p.vx,p.vy,p.vz,p.yaw,p.pitch,p.bank,p.life,
            p.engine,p.hull,p.port,p.starboard,p.tail,p.ammo,p.rockets,p.lock,p.flares,p.departure)
          if(!reverse)trace.push(row)
          else if(row.some((n,l)=>n!==trace[s.tick]?.[l]))first??=s.tick
        }
      })
      if(failures.length)throw Error(JSON.stringify(failures))
      return [score.tick,score.life[reverse],score.life[1-reverse],contact,
        score.winner===2?2:score.winner^reverse,score.verdict,score.end,
        score.points[reverse],score.points[1-reverse],score.last[reverse],score.last[1-reverse]]
    }
    const u=await run(0),v=await run(1)
    if(first!==undefined||u.join()!==v.join()){
      console.log('difference',map,pair,draw,first,u,v)
      changed++
    }
    matches++
  }
  console.log(map,changed+'/'+(+count*roster.length))
  failed+=changed
}
console.log('pairs',matches,'different',failed)
if(failed)process.exitCode=1

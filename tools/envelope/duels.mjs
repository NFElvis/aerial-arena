// Each child process installs just one fleet, avoiding cross-match state.
// tools/duel.mjs swaps the kits and the pilots for every second game.
import {execFile} from 'node:child_process'
import {promisify,parseArgs} from 'node:util'
import {availableParallelism} from 'node:os'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {jetIds} from '../../src/fleet.ts'
import {trialSets} from './trials.mjs'
import {revision as previous} from '../../src/e2/model.ts'
import {revision as entry} from '../../src/e3/revision.ts'
import {revision as e4} from '../../src/e4/limits.ts'
import {revision as e5} from '../../src/e5/revision.ts'
import {revision as e6} from '../../src/e6/revision.ts'
import {revision as e7} from '../../src/e7/revision.ts'
import {revision} from '../../src/e8/revision.ts'
import {energyRevision} from '../../src/energy.ts'
import {arenaIds} from '../../src/catalog.ts'

const {values:{fleet,out,seeds,skill}}=parseArgs({options:{
  fleet:{type:'string',default:'C1'},out:{type:'string',default:'.cache/fleet'},
  seeds:{type:'string',default:'12'},skill:{type:'string',default:'hunter'}
}})
if(![revision,e7,e6,e5,e4,entry,previous,energyRevision,...trialSets].includes(fleet)||!['hunter','rookie','ace'].includes(skill)||!Number.isInteger(+seeds)||+seeds<1||+seeds>5000)
  throw Error('Invalid fleet, skill or seed count')
const pairs=jetIds.flatMap((a,i)=>jetIds.slice(i+1).map(b=>({a,b,maps:{},outcomes:{}})))
const jobs=arenaIds.flatMap(map=>pairs.map(pair=>({map,pair})))
const run=promisify(execFile)
async function worker(){
  while(jobs.length){
    const {map,pair}=jobs.shift()
    const {stdout}=await run(process.execPath,['tools/duel.mjs',skill,skill,String(2*seeds),
      '--fleet='+fleet,'--physics=realistic','--map='+map,'--jet='+pair.a,'--red_jet='+pair.b])
    const {wins,draws,outcomes}=JSON.parse(stdout)
    pair.maps[map]=[...wins,draws]
    pair.outcomes[map]=outcomes
  }
}
await Promise.all(Array.from({length:Math.min(5,availableParallelism())},worker))
const totals={rounds:pairs.length*arenaIds.length*2*+seeds}
for(const pair of pairs){
  pair.maps=Object.fromEntries(arenaIds.map(id=>[id,pair.maps[id]]))
  pair.outcomes=Object.fromEntries(arenaIds.map(id=>[id,pair.outcomes[id]]))
  for(const map of arenaIds)for(const [key,n] of Object.entries(pair.outcomes[map]))totals[key]=(totals[key]??0)+n
  pair.total=[0,1,2].map(k=>arenaIds.reduce((sum,id)=>sum+pair.maps[id][k],0))
  console.log(fleet,pair.a,pair.b,...pair.total)
}
await mkdir(out,{recursive:true})
console.log(totals)
await writeFile(join(out,'duels-'+fleet+'.json'),JSON.stringify({fleet,skill,seeds:+seeds,totals,pairs},null,2)+'\n')

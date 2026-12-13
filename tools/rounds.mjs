import {create,step,bot,sense,BRAIN,MAX_DECOYS,HZ} from '../src/core.ts'
import {missileIds,capacity} from '../src/catalog.ts'

// Each pair gets the same seed set, equipment and map. Only contacts in
// completed matches are counted. Outstanding pieces still count as spent.
const count=Number(process.argv[2]||16)
const all=process.argv.includes('--all')
const names=['rookie','hunter','ace']
for(const missile of all?missileIds:['standard']){
  const report={missile,count:0,seconds:0,spent:0,hits:0,evades:0,decoys:0,empty:0,decoyMiss:0,expired:0,loss:0,crash:0,won:[0,0,0]}
  for(const l of names)for(const r of names)for(let seed=0;seed<count;seed++){
    const s=create(false,seed,{blue:{missile}})
    let commands
    while(s.winner===null){
      if(s.tick%BRAIN===0)commands=[bot(sense(s,0),l),bot(sense(s,1),r)]
      step(s,commands)
      for(const p of s.p)if(p.evadeAge===0&&p.evadeKind===2)report.decoyMiss++
    }
    for(const p of s.p){
      report.spent+=capacity(p.gun)-p.rockets
      report.hits+=p.rocketHits
      report.evades+=p.dodges
      report.decoys+=MAX_DECOYS-p.flares
      if(!p.flares)report.empty++
    }
    report.count++
    report.seconds+=s.tick/HZ
    if(s.reason==='时间结束')report.expired++
    else if(s.p.some(p=>p.crashed))report.crash++
    else report.loss++
    if(l!==r&&s.winner<2)report.won[names.indexOf(s.winner?r:l)]++
  }
  report.seconds=+(report.seconds/report.count).toFixed(1)
  console.log(JSON.stringify({...report,contactPercent:+(100*report.hits/Math.max(1,report.spent)).toFixed(1)}))
}

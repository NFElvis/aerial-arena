// Full-length games through the regular sandbox. Each matchup starts
// on the same seed series. Verify a recorded game for every combination.
import {settings,buildEngine,batch} from './train.mjs'
import {resolve} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=resolve(process.argv[2]??'.cache/lead11/matrix')
const n=String(process.argv[3]??6),seed=String(process.argv[4]??41077)
const engine=await buildEngine(),matrix=[],pilot='examples/raid/flight.js'
mkdirSync(dir,{recursive:true})
for(const blue of [1,2,3])for(const red of [1,2,3,'ace','elite']){
  const fight=typeof red==='number'
  const name=blue+'v'+red
  const spec=['--rules','R11','--games',n,'--workers',process.env.WORKERS??'3','--team',String(blue),'--seed',seed,'--all',pilot,
    ...fight?['--red',String(red),'--redAll',pilot]:['--boss',red],'--save','first.json']
  const {report,tape}=await batch(await settings(spec),undefined,engine)
  const {summary:s,rows}=report
  assert.equal(s.games,Number(n))
  assert.equal(report.pilots.length,blue+(fight?red:0))
  assert.equal(new Set(report.pilots.map(p=>p.sha256)).size,1)
  for(const row of rows){
    for(const p of row.planes)if(fight||p.id)assert.ok(p.usage.calls>0)
    if(fight&&row.ticks<14400){
      assert.ok(!row.alive||!row.redAlive)
      assert.equal(row.winner,row.alive?'team':row.redAlive?'boss':'draw')
    }
  }
  const record={name,games:s.games,wins:s.wins,losses:s.losses,draws:s.draws,limit:s.atLimit,
    duration:s.medianSeconds,first:tape.ticks,signature:tape.signature,code:report.pilots[0].sha256,
    retries:rows.filter(r=>r.hostRetry).length}
  matrix.push(record)
  console.log(name,s.wins,s.losses,s.draws,s.medianSeconds,tape.ticks,tape.signature)
  writeFileSync(resolve(dir,name+'.json'),JSON.stringify(report))
  writeFileSync(resolve(dir,name+'.raid.json'),JSON.stringify(tape))
  writeFileSync(resolve(dir,'matrix.json'),JSON.stringify(matrix,null,2))
}

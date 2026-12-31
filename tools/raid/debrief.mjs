// Compare the same openings, team by team. These are built-in pilots, not
// player estimates. "reply" counts actual post-release shots, not a hit
// from a round already in flight or a shot taken by the other wingman.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const n=(xs,fn)=>xs.filter(fn).length
const average=(xs,fn)=>+(xs.reduce((a,x)=>a+fn(x),0)/Math.max(1,xs.length)).toFixed(2)
function measure(rows){
  const face=rows.flatMap(r=>r.shots.filter(x=>x.frontal))
  const missed=face.filter(x=>!x.hit&&!x.blocked)
  return {
    games:rows.length,wins:n(rows,r=>r.winner==='team'),clock:n(rows,r=>r.reason==='时间耗尽'),
    seconds:average(rows,r=>r.duration),closeSeconds:average(rows,r=>r.second/60),
    disengagedSeconds:average(rows,r=>r.departure/60),
    leadGames:n(rows,r=>r.shots.some(x=>x.frontal&&x.id===1)),
    encounterGames:n(rows,r=>r.shots.some(x=>x.frontal)),
    frontShots:face.length,missed:missed.length,aim:n(missed,x=>x.aim>=9),
    reply:n(missed,x=>x.reply===true),cover:n(missed,x=>x.wing===true)
  }
}
export function compareSorties(ref,candidate){
  const {rules:a,...before}=ref.config,{rules:b,...after}=candidate.config
  assert.equal(a,'R6');assert.equal(b,'R7');assert.deepEqual(before,after)
  assert.ok(ref.rows.length&&ref.rows.length===candidate.rows.length)
  for(const run of [ref,candidate]){
    assert.equal(run.rows.length,run.report.games)
    for(const [i,row] of run.rows.entries()){
      assert.equal(row.seed,before.seed+i)
      assert.ok(Number.isFinite(row.departure)&&Number.isFinite(row.second))
      assert.ok(Array.isArray(row.shots)&&['team','boss','draw'].includes(row.winner))
    }
  }
  return {team:before.team.length,first:before.seed,last:ref.rows.at(-1).seed,
    R6:measure(ref.rows),R7:measure(candidate.rows)}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [base,trial,out]=process.argv.slice(2)
  if(!base||!trial)throw Error('node tools/raid/debrief.mjs .cache/ref .cache/trial [.cache/comparison.json]')
  const get=async(path,i)=>JSON.parse(await readFile(path+'-'+i+'.json','utf8'))
  const rows=[]
  for(let i=1;i<=3;i++){
    const entry=compareSorties(await get(base,i),await get(trial,i))
    assert.equal(entry.team,i)
    rows.push(entry)
  }
  console.table(rows.flatMap(x=>['R6','R7'].map(version=>({team:x.team,version,...x[version]}))))
  if(out)await writeFile(out,JSON.stringify(rows,null,2)+'\n')
}

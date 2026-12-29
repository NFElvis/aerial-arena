// Compact, reproducible report. Leave all individual games in .cache/.
// An alternative run may supply --main, --presets and --cup as file names.
import {readFile,writeFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import assert from 'node:assert/strict'
import {pointsByCard,runs,railTicks,podPause,grazePoints,novaRadius} from '../../src/e6/weapons.ts'

const {values:input}=parseArgs({options:{
  main:{type:'string',default:'e6-duels-E6'},
  presets:{type:'string',default:'e6-duels-E6-varied'},
  cup:{type:'string',default:'e6-cup-check-all'}
}})
const read=async file=>JSON.parse(await readFile('.cache/'+file+'.json','utf8'))
const pair=(values,fn)=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,fn(v)]))
const brief=({games,wins,medianSec,meanSec,firstHitSec,combatSpanSec,under20s,endingCategories,categories})=>
  ({games,wins,medianSec,meanSec,firstHitSec,combatSpanSec,under20s,endingCategories,
    missileDamagePercent:categories.missile.damagePercent})
const edition=t=>({...brief(t.all),endings:t.all.endings,weapons:t.all.weapons,
  bySkill:pair(t.bySkill,brief),byTest:pair(t.byTest,brief),byVariant:pair(t.byVariant,brief)})
async function compare(previous,current,count){
  const a=await read(previous),b=await read(current)
  assert.deepEqual([a.edition,b.edition],['E5','E6'])
  assert.deepEqual(a.sets,b.sets)
  const scenarios=t=>t.rows.map(({games,...rest})=>({...rest,seats:games.map(g=>g.seat)}))
  assert.deepEqual(scenarios(a),scenarios(b))
  for(const t of [a,b]){
    assert.equal(t.all.games,count)
    assert.equal(t.rows.length*2,count)
    assert.equal(Object.values(t.all.endingCategories).reduce((x,y)=>x+y),count)
    for(const r of t.rows)assert.deepEqual(r.games.map(g=>g.seat),[0,1])
  }
  return {notes:b.notes,sets:b.sets,E5:edition(a),E6:edition(b)}
}

const scenarios=await compare('e6-duels-E5',input.main,960)
const presets=await compare('e6-duels-E5-varied',input.presets,480)
const {notes,roster,draws,results,rows,e6,decoyCooldownTicks}=await read(input.cup)
assert.equal(rows.length,108)
assert.equal(decoyCooldownTicks,360)
assert.deepEqual(e6,{pointsByCard,grazePoints,novaRadius,podPause,railTicks,runs})
for(const x of Object.values(results))assert.equal(x.games,108)
const cup={notes,roster,draws,decoyCooldownTicks,...results}
await writeFile('docs/reports/balance-e6.json',JSON.stringify({scenarios,presets,cup},null,2)+'\n')
for(const [label,t] of Object.entries({scenarios,presets,cup})){
  for(const rev of ['E5','E6']){
    const r=t[rev]
    console.log(label,rev,r.games,r.medianSec,r.under20s,r.endingCategories.missile,
      r.missileDamagePercent??r.categories.missile.sharePercent)
  }
}

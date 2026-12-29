// Materialize the paired roll-up and offline experiment viewer.
// Run from the project root, see tools/envelope/README.md.
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {fleet,jetIds} from '../../src/fleet.ts'
import {iconPaths} from '../../src/planform.ts'
import {HZ,LIMIT} from '../../src/contestRules.ts'
import {summarizeKits} from './e83-loadout-summary.mjs'

const {values:v}=parseArgs({options:{
  old:{type:'string',default:'.cache/81-hold384.json'},
  before:{type:'string',default:'.cache/82-hold960.json'},
  after:{type:'string',default:'.cache/f83-hold960.json'},
  kits:{type:'string',default:'.cache/kit83-final.json'},
  check:{type:'string',default:'.cache/kit83-confirm.json'},
  baseVolt:{type:'string',default:'.cache/volt83-82.json'},
  newVolt:{type:'string',default:'.cache/volt83-83.json'},
  out:{type:'string',default:'.cache/review83'}
}})
const get=path=>JSON.parse(read(path,'utf8'))
const [old,before,after,equipment]=[v.old,v.before,v.after,v.kits].map(get)
const identity=({games,...job})=>job
for(const data of [old,before,after]){
  assert.equal(data.edition,'E8')
  for(const r of data.rows){
    assert.deepEqual(r.games.map(g=>g.swap),[0,1])
    assert.ok(r.pair.length===2&&r.pair[0]!==r.pair[1])
    for(const g of r.games){
      assert.ok([...r.pair,'draw'].includes(g.winner))
      assert.deepEqual(g.flight.map(f=>f.jet),r.pair)
    }
  }
}
assert.deepEqual(after.rows.map(identity),before.rows.map(identity))
assert.deepEqual(old.rows.map(identity),after.rows.filter(r=>r.pair.includes('volt')).map(identity))
assert.equal(after.rows.length,480)
assert.equal(equipment.hz,HZ)
assert.equal(equipment.limit,LIMIT)
assert.ok(!equipment.quick&&equipment.sets.length===5)
// The unchanged three jets serve as a deterministic negative control.
for(const [i,r] of after.rows.entries())if(!r.pair.some(j=>['volt','raven'].includes(j)))
  assert.deepEqual(r.games,before.rows[i].games)

const total=(rows,fn)=>rows.reduce((n,x)=>n+fn(x),0)
const compact=({rows})=>rows.flatMap(r=>r.games.map(g=>({...g,pair:r.pair,level:r.level,kit:r.kit})))
function plane(games,jet){
  const rows=games.filter(g=>g.pair.includes(jet))
  const f=rows.map(g=>g.flight.find(a=>a.jet===jet)),n=rows.length
  const dur=total(rows,g=>g.duration)
  const rate=k=>100*total(f,x=>x[k])/dur
  const count=fn=>rows.filter(fn).length
  return {n,w:count(g=>g.winner===jet),d:count(g=>g.winner==='draw'),
    late:count(g=>g.duration===LIMIT),kmh:total(f,x=>x.kmh)/n,
    fast:rate('fast'),slow:rate('slow'),lit:rate('lit'),empty:rate('empty')}
}
const brief=rows=>{
  const durations=rows.map(g=>g.duration).sort((a,b)=>a-b)
  const n=rows.length
  return {n,median:(durations[n/2-1]+durations[n/2])/(2*HZ),
    timeout:rows.filter(g=>g.duration===LIMIT).length,early:rows.filter(g=>g.duration<20*HZ).length,
    near:rows.filter(g=>g.sustained).length,draws:rows.filter(g=>g.winner==='draw').length}
}
const versions=[old,before,after].map(compact)
const comparisons={}
for(const kit of ['all','balanced','gun'])for(const level of ['all','hunter','ace']){
  const [v1,v2,v3]=versions.map(list=>list.filter(g=>(kit==='all'||g.kit===kit)&&(level==='all'||g.level===level)))
  const planes=Object.fromEntries(jetIds.map(j=>{
    const baseline=plane(v2,j),updated=plane(v3,j)
    assert.equal(baseline.n,updated.n)
    const opponents=Object.fromEntries(jetIds.filter(t=>t!==j).map(t=>{
      const rows=v3.filter(g=>g.pair.includes(j)&&g.pair.includes(t))
      assert.equal(rows.length*4,updated.n)
      return [t,{n:rows.length,w:rows.filter(g=>g.winner===j).length,d:rows.filter(g=>g.winner==='draw').length}]
    }))
    return [j,{baseline,updated,opponents}]
  }))
  const prior=plane(v1,'volt')
  assert.equal(prior.n,planes.volt.updated.n)
  comparisons[kit+'_'+level]={prior,planes,before:brief(v2),after:brief(v3)}
}
const icons=Object.fromEntries(jetIds.map(j=>{
  const {body,wing,fin}=iconPaths(j)
  return [j,{name:fleet[j].name,code:fleet[j].code,path:[wing,body,fin].join(' ')}]
}))
const gear=summarizeKits(equipment)
const check=get(v.check)
assert.deepEqual(check.kits,equipment.kits)
assert.equal(equipment.rows.length,840)
assert.equal(check.rows.length,288)
const seen=new Set(equipment.rows.map(r=>r.seed))
assert.ok(check.rows.every(r=>!seen.has(r.seed)))
const extra=summarizeKits(check)
const checks=[]
for(const [key,set] of Object.entries(extra.sets))for(const next of set.pairs){
  const base=gear.sets[key].pairs.find(t=>t.pair.join('/')===next.pair.join('/'))
  assert.equal(next.games,72)
  assert.equal(base.games,48)
  const selected=check.rows.filter(r=>r.set===key&&r.pair.join('/')===next.pair.join('/'))
  const byJet=Object.fromEntries(jetIds.map(j=>{
    const matches=selected.filter(r=>r.jet===j).flatMap(r=>r.games)
    return [j,{n:matches.length,w:matches.filter(g=>g.winner===0).length}]
  }))
  const sideWins=[0,1].map(i=>selected.filter(r=>r.games[i].winner===0).length)
  checks.push({key,base,next,byJet,sideWins})
}
const vp=[get(v.baseVolt),get(v.newVolt)]
assert.deepEqual(vp[0].rows.map(identity),vp[1].rows.map(identity))
const trainingSeeds=new Set(before.rows.map(r=>r.seed))
assert.ok(vp[0].rows.every(r=>!trainingSeeds.has(r.seed)&&r.pair.includes('volt')))
assert.equal(vp[0].rows.length,96)
for(const doc of vp)for(const row of doc.rows)
  assert.deepEqual(row.games.map(g=>g.swap),[0,1])
const extraVolt=Object.fromEntries(['all','balanced','gun'].flatMap(k=>
  ['all','ace','hunter'].map(level=>[k+'_'+level,vp.map(doc=>plane(compact(doc)
    .filter(g=>(k==='all'||g.kit===k)&&(level==='all'||g.level===level)),'volt'))])))
const data={icons,comparisons,extraVolt,gear,checks,equipmentGames:equipment.rows.length*2,
  checkGames:check.rows.length*2,draws:equipment.draws,seed:equipment.seed}
const json=JSON.stringify(data,(k,x)=>typeof x==='number'?+x.toFixed(5):x)
const template=read(new URL('./e83-report.html',import.meta.url),'utf8')
mkdirSync(v.out,{recursive:true})
write(join(v.out,'summary.json'),json+'\n')
write(join(v.out,'机体与配装实测.html'),template.replace('/*REPORT*/null',()=>json.replaceAll('<','\\u003c')))
console.log('Verified',versions.map(g=>g.length),data.equipmentGames,'output',v.out)

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {frozen} from './version.mjs'
import {commitment,plan,policy} from './schedule.mjs'
import {finalStandings,overview,scoresCSV,csv} from './summary.mjs'
import {decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {analyse,alias,eventColumns} from './review.mjs'
import {sha} from './draw.mjs'
export const fileName=no=>'replays/'+String(no).padStart(5,'0')+'.sortie.json'
export async function verify(dir,expected){
  const index=JSON.parse(readFileSync(join(dir,'index.json'),'utf8'))
  const {session,phase,seats,config,judge,key,commit,rows}=index
  assert.equal(index.format,'arena-invitation-1')
  assert.equal(frozen.fingerprint,judge.fingerprint)
  assert.deepEqual(config,policy(config.seats.length,config.mode),'赛制与公开版本不符')
  assert.ok(seats.length>=2,'至少两个有效席位')
  assert.equal(commit,commitment(config,phase,key),'开局承诺不符')
  if(expected)assert.equal(commit,expected,'提供的赛前承诺不符')
  assert.deepEqual(seats,config.seats.filter(x=>seats.includes(x)))
  const planned=plan(config,phase,key,seats)
  assert.equal(planned.length,rows.length)
  const results=[],events=[],kits=new Map()
  for(const [i,game] of planned.entries()){
    const path=fileName(game.no)
    const raw=readFileSync(join(dir,path),'utf8')
    const r=await decodeSortie(raw,judge)
    assert.equal(r.fixture.draw,game.draw);assert.equal(r.fixture.map,game.map)
    assert.equal(r.engine.commit,judge.commit)
    assert.equal(r.engine.runtime,judge.runtime)
    for(const [j,card]of r.fixture.players.entries()){
      const id=j?game.red:game.blue
      assert.deepEqual(card,alias(card,id,session))
      if(kits.has(id))assert.deepEqual(card.kit,kits.get(id))
      kits.set(id,card.kit)
    }
    reviewSortie(r,judge,false)
    const out=analyse(r,game)
    const row={...out.summary,path,sha256:sha(raw)}
    assert.deepEqual(row,rows[i],'战报不符 '+game.no)
    results.push(row);events.push(...out.events)
  }
  assert.deepEqual(Object.fromEntries(kits),index.kits)
  assert.deepEqual(overview(results,seats,phase),index.scores)
  if(config.weights&&phase==='final'){
    const opening=join(dir,'..','first')
    const first=JSON.parse(readFileSync(join(opening,'index.json'),'utf8'))
    assert.equal(first.phase,'first')
    await verify(opening)
    assert.deepEqual(index.overall,finalStandings(first,index),'综合榜与两轮成绩不符')
  }else assert.equal(index.overall,undefined)
  assert.equal(sha(scoresCSV(results)),sha(readFileSync(join(dir,'overview.csv'))),'逐局表不符')
  assert.equal(sha(csv(eventColumns,events)),sha(readFileSync(join(dir,'events.csv'))),'事件表不符')
  return {phase,verified:rows.length,paired:rows.length/2,events:events.length,commit}
}

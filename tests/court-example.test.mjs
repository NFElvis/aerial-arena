import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {courtExample} from '../tools/court-example.mjs'
import {decodeSortie,reviewSortie} from '../src/sortie.ts'
import {LIMIT,EXTRA,CLOSE} from '../src/contestRules.ts'

test('初代飞行员按本版重赛，末段双方得分且正好差十点，连续加时到终场',async()=>{
  const build={commit:'teaching',fingerprint:'a'.repeat(64)}
  const bytes=Buffer.from(await courtExample(build),'base64')
  const record=await decodeSortie(gunzipSync(bytes).toString('utf8'),build)
  assert.deepEqual(record.fixture.players.map(c=>c.callsign),['礁钟·初代','驰笺·初代'])
  assert.equal(record.fixture.map,'fjord')
  const limit=record.checkpoints.find(s=>s.tick===LIMIT)
  assert.equal(limit.winner,null)
  assert.equal(limit.p[0].life-limit.p[1].life,CLOSE)
  assert.deepEqual(limit.p.map(p=>p.life),[14,4])
  assert.deepEqual(limit.court.last,[8546,7840])
  assert.equal(limit.court.end,LIMIT+EXTRA)
  assert.equal(record.decision.score.verdict,'extra')
  assert.deepEqual(record.decision.score.life,[14,3])
  assert.equal(reviewSortie(record,build,false).corrections,0)
})

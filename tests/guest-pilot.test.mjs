import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {register,runContest,digest} from '../src/contest.ts'
import {entrant} from '../tools/referee.mjs'
import {sweep} from '../tools/sweep.mjs'
const file='examples/probes/full.pilot.js'

test('文件载入的追踪程序使用当前规则，在单图抽查里按两席真实裁决记分',async()=>{
  const who=await register(await readFile(file,'utf8'))
  assert.equal(who.card.callsign,'满油门追踪')
  assert.equal(who.card.kit.jet,'falcon')
  assert.equal(who.card.kit.pack,'MMMMSSLB')
  const foe=await entrant('ace:post')
  const {games,results}=await sweep([file,'ace:post','--maps=coast','--base=check','--seeds=1'])
  assert.deepEqual(games,[2])
  const row=results[0],map=row.perMap.coast
  assert.equal(row.sha256,foe.card.sha256)
  assert.equal(row.penalties+row.rivalPenalties,0)
  assert.deepEqual(Object.keys(row.perMap),['coast'])
  const draw=(await digest('check/0/coast')).slice(0,32)
  const blue=await runContest([who,foe],'coast',draw)
  const red=await runContest([foe,who],'coast',draw)
  assert.equal(row.points,blue.score.points[0]+red.score.points[1])
  assert.equal(row.w,Number(blue.score.winner===0)+Number(red.score.winner===1))
  for(const key of Object.keys(map))assert.equal(map[key],row[key])
})

test('挑战者对照拒绝无效或重复地图、过量开局和旧版文件，不能暗改参赛声明',async()=>{
  for(const flag of ['--seeds=0','--seeds=99999','--seeds=2.2','--maps=coast,coast','--maps=not-a-map','--seed=1'])
    await assert.rejects(sweep([file,'ace:post',flag]))
  await assert.rejects(sweep([file,'examples/aces/wisp.pilot.js','--seeds=1']),/参赛规则|参赛版本/)
})

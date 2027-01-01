// Run on the packaged release to keep the recorded cockpit example reproducible.
// Only Human supplies seat 2 commands. No physical state or enemy input is set.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEngine} from '../../tools/raid/train.mjs'
import {Human} from '../../src/raid/human.ts'
import {lessons,lessonControl,lessonEnd} from '../../src/raid/lessons.ts'
import {beginExercise,observeExercise} from '../../src/raid/exercise.ts'

if(process.env.AA_R1_CHECK_DIST)test('R12 · 鹞击试炼同帧接管，短扫实际离膛，改变按键可以躲开',async()=>{
  const doc=readFileSync(process.env.RAID_HTML??'dist/raid-r12/index.html','utf8')
  const engine=await loadEngine(readFileSync(process.env.RAID_ENGINE??'dist/raid-practice-r12/tools/raid/engine.mjs'))
  const mark=lessons.talon
  const film=new engine.Projection(JSON.parse(doc.match(/id="reels">(.+?)<\/script>/)[1])[mark.reel])
  assert.ok(film.index())
  const at=lessonControl('talon',film.events)
  const base=film.seek(at)
  assert.equal(base.config.seed,3214106)
  assert.equal(base.tick,2021)
  assert.equal(mark.seat,2)
  for(const [delay,loss] of [[Infinity,44],[18,0],[21,11],[27,44]]){
    const s=structuredClone(base),a=s.p[mark.seat]
    const h=new Human(),x=beginExercise('talon',s),shots=[]
    h.enter(a)
    for(let t=0;t<lessonEnd('talon')-at;t++){
      if(t===delay||t===delay+60){
        for(const key of ['KeyA','KeyW'])h.input(key,t===delay)
      }
      engine.stepRaid(s,[undefined,undefined,h.command(a)])
      observeExercise(x,s)
      for(const q of s.projectiles){
        if(q.born===s.tick&&!q.owner&&q.target===mark.seat&&q.special==='talon')shots.push(s.tick-at)
      }
    }
    assert.equal(x.finished,lessonEnd('talon'))
    assert.equal(x.launched,true)
    assert.deepEqual(shots,[44,46,48,50,52,54])
    assert.equal(x.loss,loss)
    assert.equal(x.hits*11,loss)
    assert.equal(a.life,100-loss)
  }
})

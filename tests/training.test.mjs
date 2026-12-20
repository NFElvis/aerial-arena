import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BRAIN,HZ,create,sense,step,bot} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {packed,primaryIds} from '../src/payload.ts'
import {trainingKit,trainingPilot} from '../src/training.ts'

const armed=(jet='falcon',gun='classic')=>packed({jet,gun,missile:'horizon'},'PPDDLNFB')
test('训练配置只改本场对手，保留防御和加力，困难档与机库整备相同',()=>{
  for(const jet of jetIds)for(const gun of primaryIds){
    const kit=Object.freeze(armed(jet,gun))
    for(const level of ['rookie','hunter']){
      const red=trainingKit(kit,level)
      assert.equal(red.pack,'FB------')
      assert.equal(red.jet,jet)
      assert.equal(red.gun,gun)
      const [a,b]=create(false,23,{physics:'realistic',blue:kit,red}).p
      assert(a.rockets>0&&a.podLinked)
      assert.equal(b.rockets,0)
      assert(!b.podLinked)
    }
    assert.deepEqual(trainingKit(kit,'ace'),kit)
    assert.equal(kit.pack,'PPDDLNFB')
  }
})

test('雏燕在瞄准、失联、受击、避障和回场时都不会开火，游隼不连射挂载',()=>{
  for(const map of arenaIds)for(const jet of jetIds){
    const s=create(false,41,{map,physics:'realistic',blue:armed(jet),red:armed()})
    const v=sense(s,0)
    for(const patch of [{},{visible:false,other:null},{incoming:true,incomingTime:.4},{clearance:5,obstacleAhead:true},{edge:10}]){
      const o={...v,visible:true,other:s.p[1],target:{range:550,right:0,up:0},time:18.4,...patch}
      const c=trainingPilot(o,'rookie')
      assert(!c.fire&&!c.pod&&!c.missile&&c.select==null)
      const d=trainingPilot(o,'hunter')
      assert(!d.pod&&!d.missile&&d.select==null)
    }
  }
})

test('实战步进中雏燕无锁定无射击，游隼开炮，夜枭能发射，玩家未被限武器',()=>{
  for(const tier of ['rookie','hunter','ace']){
    let shells=0,launches=0,attempts=0
    for(const [map,seed] of [['coast',12],['canyon',371]]){
      const kit=packed(armed(),'MMMMSSLB')
      const s=create(false,seed,{map,physics:'realistic',blue:trainingKit(kit,tier),red:kit})
      let actions
      while(s.winner===null&&s.tick<90*HZ){
        if(s.tick%BRAIN===0){
          actions=[trainingPilot(sense(s,0),tier),bot(sense(s,1),'rookie')]
          if(actions[0].missile||actions[0].fire)attempts++
          if(tier==='hunter'&&s.tick<=10*HZ)assert(!actions[0].fire)
          if(tier==='ace'&&s.tick<=10*HZ)assert(!actions[0].missile)
        }
        step(s,actions)
        if(tier!=='ace')assert.equal(s.p[0].lock,0)
      }
      const a=s.p[0]
      shells+=a.shots
      if(a.departure!==undefined)launches++
      assert.equal(s.p[1].pack,'MMMMSSLB')
    }
    if(tier==='rookie')assert.equal(attempts,0)
    else assert(attempts>0,tier)
    if(tier==='hunter')assert(shells>0)
    assert.equal(launches>0,tier==='ace')
  }
})

test('机库只有一个挑战入口，保留机体、地图和正常观战',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  assert.doesNotMatch(html,/防御试飞|破招练习|代表战|开始挑战/)
  assert.equal(html.match(/id="acesBtn"/g)?.length,1)
  const duel=html.split('id="difficulty"')[1].split('</section>')[0]
  for(const key of ['rookie','hunter','ace','acesBtn','duelMap','duelPlayer','duelRival','launchDuel'])
    assert(duel.includes('id="'+key+'"'))
  assert(html.includes('id="watchBtn"'))
})

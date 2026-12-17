import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile} from '../src/brain.ts'
import {BRAIN,HZ,create,step,bot,sense} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {matchSetup} from '../src/catalog.ts'
import {defaultPack,parsePack,primaryIds} from '../src/payload.ts'

const names=new Set()
for (const id of jetIds) test('王牌文件 · '+id, async()=>{
  const source=readFileSync(new URL('../examples/aces/'+id+'.pilot.js',import.meta.url),'utf8')
  const header=source.match(/^\/\* @aerial-pilot\r?\n([^*]+)\*\//)[1]
  const {callsign,author,jet,gun,pack,engine}=Object.fromEntries(
    [...header.matchAll(/^(\w+): (\S+)/gm)].map(m=>[m[1],m[2]]))
  assert.ok(callsign && author && engine && !names.has(callsign))
  names.add(callsign)
  assert.equal(jet,id)
  assert.ok(primaryIds.includes(gun))
  assert.equal(pack.length,8)
  assert.equal(parsePack(pack),pack)
  const setup=matchSetup(new URLSearchParams({jet,gun,pack,red_jet:'falcon',
    red_pack:defaultPack,red_gun:'classic',red_missile:'standard'}))

  // Run through the first crossing with independent VMs, not just the
  // two-second editor check. No test requires a particular winner.
  async function fly() {
    const ai=await compile(source)
    const s=create(false,7193,setup)
    let actions
    try {
      while (s.winner===null && s.tick<24*HZ) {
        if (s.tick%BRAIN===0) actions=[ai.tick(sense(s,0)),bot(sense(s,1),'ace')]
        step(s,actions)
      }
      const {x,y,z,shots,rockets}=s.p[0]
      assert.ok(Number.isFinite(x+y+z))
      assert.ok(shots>0 || rockets<sense(s,0).loadout.capacity)
      return [x,y,z,shots,rockets]
    } finally { ai.dispose() }
  }
  assert.deepEqual(await fly(),await fly())

  const ai=await compile(source)
  try {
    // Missing contact and a short break in visibility are different cases.
    const hidden=sense(create(false,0,{...setup,map:'pillars'}),0)
    assert.equal(hidden.visible,false)
    assert.ok(Number.isFinite(ai.tick(hidden).thrust))
    const lastSeen={x:20,y:900,z:40,vx:0,vy:0,vz:200,age:.4}
    const target={range:500,right:-.44,up:.12}
    assert.ok(Number.isFinite(ai.tick({...hidden,lastSeen,target}).thrust))
  } finally { ai.dispose() }
})

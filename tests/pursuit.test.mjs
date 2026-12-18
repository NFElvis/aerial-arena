import test from 'node:test'
import assert from 'node:assert/strict'
import {create,clone,HZ,step} from '../src/core.ts'
import {behindTarget,pursuitMoment} from '../src/pursuit.ts'
import {analyseFlight} from '../src/debrief.ts'
import {highlights} from '../src/chapters.ts'
import {trimStart} from '../src/aero.ts'
import {matchSetup} from '../src/catalog.ts'
import {recordSight} from '../src/sight.ts'

function position(s,red=false){
  const [a,b]=s.p
  for(const p of s.p){
    Object.assign(p,{x:0,y:1400,z:(p===a)!==red?430:0,yaw:0,speed:180})
    trimStart(p)
  }
  recordSight(s)
}

// Fly a real sequence into gun range. Only the precursor for a swapped
// advantage is staged, all the trigger, projectile and hit frames are live.
function duel(swap=false){
  const s=create(false,33,matchSetup())
  position(s,swap)
  const f=[clone(s)]
  while(s.tick<8*HZ){
    if(s.tick===3*HZ)position(s,false)
    step(s,[{fire:s.tick>6*HZ},{}])
    f.push(clone(s))
    if(s.winner!==null)break
  }
  f.at(-1).winner=0
  f.at(-1).reason='时间结束'
  return f
}

test('持续后位有实际命中才标咬尾，近距离迎头、背对、失去目视不算',()=>{
  const s=create(false,33,matchSetup())
  position(s)
  assert.equal(behindTarget(s),0)
  s.sight.tick--
  assert.equal(behindTarget(s),undefined)
  position(s,true)
  assert.equal(behindTarget(s),1)
  s.p[0].yaw=Math.PI
  trimStart(s.p[0])
  assert.equal(behindTarget(s),undefined)
  s.p[1].yaw=Math.PI
  trimStart(s.p[1])
  assert.equal(behindTarget(s),0)
  position(s)
  s.p[0].yaw=Math.PI
  trimStart(s.p[0])
  assert.equal(behindTarget(s),undefined)
  const f=duel()
  assert.equal(pursuitMoment(f.slice(0,6*HZ),0),undefined)
  const m=pursuitMoment(f,0)
  assert.equal(m.weapon,'猎隼')
  assert.equal(m.seat,0)
  assert.equal(m.reversed,false)
  assert.ok(m.launch<m.tick&&f[m.tick].p[1].life<100)
  assert.ok(f[m.launch].projectiles.some(p=>p.born===m.launch&&p.owner===0))
  assert.equal(analyseFlight(f).moments.find(e=>e.title==='咬尾命中').tick,m.tick)
})

test('反咬从此前被追的一段开始看，接管、长时间遮挡和空白帧切断旧追击',()=>{
  const f=duel(true)
  const m=pursuitMoment(f,0)
  assert.ok(m.reversed&&m.at<3*HZ)
  assert.equal(behindTarget(f[m.at]),1)
  assert.equal(behindTarget(f[m.launch]),0)
  assert.equal(analyseFlight(f).moments.find(e=>e.title==='反咬命中').rewind,m.at)
  assert.equal(highlights(f,0).find(e=>e.label==='反咬').at,m.at)
  assert.ok(!highlights(f,0,4*HZ).some(e=>e.label==='反咬'))
  const later=pursuitMoment(f,4*HZ)
  assert.ok(!later.reversed&&later.at>=4*HZ)
  assert.equal(pursuitMoment(f.slice(0,m.tick+1),m.launch+1),undefined)
  const cut=f.slice()
  cut[3*HZ]=undefined
  assert.equal(pursuitMoment(cut,0).reversed,false)
  for(let t=3*HZ;t<5*HZ;t++)f[t].sight=null
  assert.equal(pursuitMoment(f,0).reversed,false)
})

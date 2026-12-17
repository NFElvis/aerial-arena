// Controlled trials, no display, bot or copied hit formula. Run from the checkout
// to test, or pass the path to another checkout as the first argument.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Vector3} from 'three'
import assert from 'node:assert/strict'

const [game,kit,payload,arm,shot,aero]=await Promise.all(
  ['core','catalog','payload','armament','projectiles','aero'].map(name=>
    import(pathToFileURL(resolve(process.argv[2]??'.','src',name+'.ts')))))
const {create,step,HZ,position}=game
const {primaryIds,specials,glyph}=payload

// Each emitted round gets its own stationary, parallel target at the centre
// of the bore sight. No accumulated target motion or death between rounds.
function burst(gun,mode){
  const s=create(true,37,kit.matchSetup(new URLSearchParams({gun,pack:'--------'})))
  const [a]=s.p,points=[0,0,0,0],targets=[250,550,800,1050]
  let pause=null,locked=0,emitted=0,first=0
  for(let t=0;t<6*HZ;t++){
    const fire=mode==='hold'||(gun==='heavy'?a.charge===kit.CHARGE_TICKS:t%HZ<HZ/2)
    step(s,[{fire},{}])
    assert.ok(!a.respawned)
    if(a.overheat&&!pause)pause=s.tick
    if(a.overheat)locked++
    for(const p of s.projectiles){
      if(p.born!==s.tick)continue
      emitted+=p.power
      if(s.tick>HZ)continue
      first+=p.power
      const from=position(p),to=from.clone().addScaledVector(new Vector3(p.dx,p.dy,p.dz),p.remaining)
      for(const [j,d] of targets.entries()){
        const target=shot.outlet(a).addScaledVector(game.ahead(a),d)
        const pose=shot.capturePose({...a,x:target.x,y:target.y,z:target.z})
        if(shot.sweepHull(from,to,pose,pose,'falcon',.1).hit)points[j]+=p.power
      }
    }
  }
  return {gun,mode,shots:a.shots,first,points,pause,locked,emitted}
}

// Begin at an eligible release, deliberately excluding acquisition, recovery
// and the other six slots. The aircraft continue flying under real inputs.
// The wave has to resolve against a moving hull or scenery, even on a miss.
function wave(card,range,aspect,offset,turn,defense){
  const pack=glyph[card].repeat(payload.widthOf(glyph[card]))
  const s=create(false,37,kit.matchSetup(new URLSearchParams({pack,missile:card})))
  const [a,b]=s.p
  Object.assign(a,{x:0,y:2300,z:1300,yaw:offset,speed:235})
  Object.assign(b,{x:0,y:2360,z:1300-range,yaw:aspect,speed:220})
  for(const p of s.p)aero.trimStart(p)
  a.warming=0
  assert.equal(kit.rangeStatus(card,game.skyDist(a,b)),0)
  assert.ok(game.openView(a,b))
  arm.beginGroup(s,0)
  let graze=false
  while(a.flight||a.salvo){
    step(s,[{},{right:turn,flare:defense&&s.tick===Math.round(range/25)-10}])
    graze ||= s.contacts.some(c=>c.owner===0&&c.splash)
    assert.ok(s.tick<300&&s.winner===null&&!s.collision,[card,range,aspect,offset,turn,s.tick].join('/'))
  }
  return {points:100-b.life,hits:a.rocketHits,graze}
}
function measure(card){
  const rows=[]
  for(const range of [650,1200,1800,2400,3000,3300,4200]){
    if(kit.rangeStatus(card,range))continue
    const outcomes=[]
    for(const aspect of [0,Math.PI/3,Math.PI/2,Math.PI])for(const offset of [-.18,-.09,0,.09,.18])
      for(const turn of [-1,0,1])for(const defense of [false,true])
        outcomes.push({...wave(card,range,aspect,offset,turn,defense),defense})
    const score=d=>outcomes.filter(o=>o.defense===d).reduce((s,o)=>s+o.points,0)
    rows.push({range,n:outcomes.length,hit:outcomes.filter(o=>o.hits).length,
      both:outcomes.filter(o=>o.hits===2).length,graze:outcomes.filter(o=>o.graze).length,
      open:score(false),decoy:score(true)})
  }
  return rows
}
const bursts=primaryIds.flatMap(g=>['hold','tap'].map(m=>burst(g,m)))
const waves=Object.fromEntries(specials.map(id=>[id,measure(id)]))
console.log(JSON.stringify({bursts,waves}))

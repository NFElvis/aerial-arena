// Independent R13 flight survey. Swap entire rosters at one seed, not
// positions in an active simulation. This covers both ends of the same
// course without assuming a symmetric map, weapon load or flight decision.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {arenaIds} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {ground,obstacle} from '../../src/terrain.ts'
import {roof} from '../../src/regions.ts'
import {buildEngine,loadEngine} from './train.mjs'

const [file,raw='139321',count='96']=process.argv.slice(2)
const base=Number(raw),batches=Number(count)
assert.ok(Number.isInteger(base)&&base>0&&base<=2147483000)
assert.ok(Number.isInteger(batches)&&batches>0&&batches<=512)
const engine=await loadEngine(await buildEngine())
const kit=i=>({jet:jetIds[i%5],gun:['classic','stream','laser','heavy'][i%4],pack:'MMMMSSLB',missile:'standard'})
const batch=(size,k)=>Array.from({length:size},(_,i)=>kit(k+i))
const rows=[],lanes=[]
for(const [m,map] of arenaIds.entries()){
  const start={map,slots:0,minimum:Infinity}
  for(let i=0;i<batches;i++){
    const c={rules:'R13',boss:'spar',map,seed:base+i,team:batch(3,i),rivals:batch(3,i+3),limit:14400}
    const s=engine.createRaid(c)
    for(const a of s.p){
      assert.equal(a.map,map)
      start.slots++
      for(let j=0;j<=300;j++){
        const t=j/60,x=a.x+a.vx*t,y=a.y+a.vy*t,z=a.z+a.vz*t
        const gap=y-Math.max(ground(x,z,map),map==='city'?roof(x,z,12):0)
        assert.ok(gap>=149.999&&!obstacle(x,y,z,map),map+' '+c.seed+' '+a.jet+' '+j+' '+gap)
        start.minimum=Math.min(start.minimum,gap)
      }
    }
  }
  lanes.push(start);console.log('进场',JSON.stringify(start))
  for(let blue=1;blue<=3;blue++)for(let red=1;red<=3;red++){
    const k=m*9+3*(blue-1)+red,seed=base+k
    let team=batch(blue,k),rivals=batch(red,k+2)
    for(const swapped of [false,true]){
      if(swapped)[team,rivals]=[rivals,team]
      const c={rules:'R13',map,seed,team,rivals,boss:'spar',limit:14400}
      const s=engine.createRaid(c),rec=new engine.Recorder(s.config)
      const r={map,seed,swapped,blue:team.length,red:rivals.length,jets:s.p.map(p=>p.jet),
        deaths:[],obstructed:0,warnings:0,hits:0,closest:Infinity}
      while(!s.winner){
        if(s.tick%30===0)for(const [i,p] of s.p.entries())if(p.life){
          const v=engine.senseRaid(s,i)
          assert.equal(v.map,map);assert.equal(v.timeLimit,240)
          if(v.obstacleAhead)r.warnings++
          if(!v.visible)r.obstructed++
          r.closest=Math.min(r.closest,v.clearance)
        }
        engine.stepRaid(s);rec.append(s)
        for(const e of s.events){
          if(e.type==='hit')r.hits++
          if(e.type==='crash')r.deaths.push({seat:e.actor,reason:e.detail,tick:e.tick,jet:s.p[e.actor].jet})
        }
        assert.ok(s.tick<=c.limit)
      }
      const tape=rec.finish(s),replay=new engine.Projection(JSON.parse(JSON.stringify(tape)))
      assert.equal(tape.format,'AA-R13')
      assert.ok(replay.index())
      assert.equal(replay.state.winner,s.winner)
      for(const at of [.7,.05,.36,0,1])replay.seek(Math.round(s.tick*at))
      const extract=x=>x.p.map(a=>[a.x,a.y,a.z,a.life,a.shots])
      assert.deepEqual(extract(replay.state),extract(s))
      const row={...r,ticks:s.tick,winner:s.winner,signature:tape.signature}
      rows.push(row);console.log(JSON.stringify(row))
      if(file)await writeFile(file,JSON.stringify({lanes,rows}))
    }
  }
}
console.log('完成',rows.length,'局，逐步复算',rows.reduce((sum,r)=>sum+r.ticks,0),'步，坠毁或相撞',rows.flatMap(r=>r.deaths).length)

// Optional integration run after the R13 combat rules and show have both landed.
// Keep the six full matches separate from the quick smoke matrix.
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {arenaIds} from '../../src/catalog.ts'
import assert from 'node:assert/strict'
import {Director13,angles13,ending13,picks13,playlist13,clipLens13,map13,verdict13} from '../../src/raid/show13Plan.ts'
import {Commentary13} from '../../src/raid/show13Call.ts'
const kit={jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}
const side=n=>Array.from({length:n},()=>({...kit}))
const e=await loadEngine(await buildEngine())
let n=0,frames=0,clips=0,legs=0,cutCount=0,total=0
for(const map of arenaIds){
 for(const blue of [1,2,3])for(const red of [1,2,3]){
   const full=blue===red&&red===3
   const config={seed:41077+n,team:side(blue),rivals:side(red),boss:'spar',limit:full?14400:360,map,rules:'R13'}
   const s=e.createRaid(config),rec=new e.Recorder(config)
   const d=new Director13(),talk=new Commentary13()
   let cam={focus:1,mode:'track'}
   while(!s.winner){
     e.stepRaid(s)
     const c=d.cut(s,cam)
     if(c){cam=c;cutCount++}
     talk.observe(s)
     assert.ok(s.p[cam.focus].life>0||!s.p.some(p=>p.life>0))
     if(cam.partner!==undefined)assert.ok(s.p[cam.partner].life>0)
     rec.append(s);frames++
   }
   const proj=new e.Projection(rec.finish(s))
   assert.ok(proj.index())
   assert.equal(proj.state.winner,s.winner)
   const end=ending13(proj.state,proj.events)
   assert.ok(end)
   const list=playlist13(picks13(s,proj.events),end)
   assert.ok(list.at(-1).terminal)
   clips+=list.length
   if(full){
     for(const [angle] of angles13(end)){
       proj.seek(end.first)
       while(proj.next()){
         const l=clipLens13(proj.state,end,angle)
         assert.ok(proj.state.p[l.focus].life||!proj.state.p.some(p=>p.life))
         if(l.projectile!==undefined)assert.ok(proj.state.projectiles.find(p=>p.id===l.projectile))
         total++
       }
       legs++
     }
     console.log(map13(s),s.tick,verdict13(s),end.name,angles13(end).map(t=>t[1]).join(','))
   }
   n++
 }
}
console.log({n,frames,clips,cutCount,legs,total})

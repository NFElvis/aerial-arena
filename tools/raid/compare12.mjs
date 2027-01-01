// Make paired R11/R12 recordings using the original, unmodified entry.
// Run from the checkout. Inputs are local, outputs go to a fresh directory.
// node tools/raid/compare12.mjs <R11 风切对照> <out> [snapshot]
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings,play,practiceRound} from './train.mjs'

const [folder,out,snapshot]=process.argv.slice(2)
const data=p=>readFileSync(p),file=p=>data(join(folder,p))
const save=(p,x)=>writeFileSync(join(out,p),x,{flag:'wx'})
const hash=b=>createHash('sha256').update(b).digest('hex')
const entry=join(folder,'风切.js'),source=file('风切.js')
assert.equal(hash(source),'ce7631fb0b508242e0e83f1a03070f10ba417ef70fb57c60d5c6d94d8782aa49')
const bytes=snapshot?data(snapshot):await buildEngine(),engine=await loadEngine(bytes)
const pilots=[1,2].map(id=>({id,source:source.toString('utf8')}))
const cases=[[5837179,'八秒九拆雷达'],[27984722,'僚机独战百秒'],[2065240,'雷达已毁仍被反杀'],[136416074,'双机生还'],[136416090,'喷口失效']]
const labels={twin:'叠羽',comet:'岩鹰',talon:'鹞击',lance:'贯星',salvo:'赤潮',frost:'霜刃',laser:'星弦',classic:'机炮',fence:'断层'}
const n=x=>Math.round(x*10)/10
function sample(tape,tag){
 const film=new engine.Projection(tape)
 assert.ok(film.index())
 const final=film.state,frames=[],events=[]
 const capture=s=>frames.push([s.tick,...s.p.map(p=>[n(p.x),n(p.z),n(p.y),n(p.yaw*180/Math.PI),n(p.speed*3.6),
   n(p.life),n((p.alpha||0)*180/Math.PI),n(p.normalG),n(p.vx),n(p.vz),n(p.pitch*180/Math.PI)])])
 const p=new engine.Projection(tape)
 capture(p.state)
 const first=new Set()
 while(p.next()){
   const s=p.state
   if(!(s.tick%6)||s.winner)capture(s)
   for(const e of s.events){
     const {type,actor,target,weapon,tick}=e
     let label=e.detail
     if(type==='kill'||type==='crash')label=type==='crash'?label:'击落 · '+(labels[weapon]??'命中')
     else if(type==='hit'){
       const key=actor+'-'+target
       if(first.has(key))continue
       first.add(key)
       label='首次命中 · '+(labels[weapon]??e.detail)
     }else if(type==='warning'){
       if(actor||weapon!=='talon')continue
     }else if(type==='launch'){
       if(actor)continue
     }else if(!['phase','module','burst','maneuver'].includes(type)||actor)continue
     events.push([tick,type,actor,target,label])
   }
 }
 assert.equal(final.winner,p.state.winner)
 assert.deepEqual(p.state.damage,final.damage)
 console.log(tag,final.tick,final.winner,final.p.map(b=>n(b.life)),events.filter(e=>e[1]==='module').map(e=>[n(e[0]/60),e[4]]))
 return {file:tag,winner:final.winner,reason:final.reason,signature:tape.signature,ticks:tape.ticks,events,frames}
}
mkdirSync(out)
save('风切.js',source)
const battles=[]
for(const [i,[seed,title]] of cases.entries()){
 const item={seed,title}
 for(const rules of ['R11','R12']){
   const kit='raven:laser:DDDDRRBB:comet'
   const {config}=await settings(['--rules',rules,'--boss','elite','--team','2','--seed',String(seed),'--kit1',kit,'--kit2',kit])
   const prior=rules==='R11'&&i<3&&readdirSync(folder).find(x=>x.endsWith('-'+seed+'.raid.json'))
   if(i<3&&rules==='R11')assert.ok(prior)
   const raw=prior?file(prior):Buffer.from(JSON.stringify((await practiceRound(config,()=>play(engine,config,pilots,true))).tape))
   const tape=JSON.parse(raw)
   assert.deepEqual(tape.config,config)
   const tag=String(i+1).padStart(2,'0')+'-'+rules+'-'+seed+'.raid.json'
   item[rules]=sample(tape,tag);save(tag,raw)
 }
 battles.push(item)
}
save('samples.json',JSON.stringify({pilot:hash(data(entry)),engine:hash(bytes),battles}))

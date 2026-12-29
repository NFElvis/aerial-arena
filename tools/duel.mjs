import {readFile} from 'node:fs/promises'
import {sense} from '../src/e6/observe.ts'
import {bot,step,create,HZ,BRAIN,LIMIT} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {revision as previous} from '../src/e2/model.ts'
import {revision as entry} from '../src/e3/revision.ts'
import {revision as e4} from '../src/e4/limits.ts'
import {revision as e5} from '../src/e5/revision.ts'
import {revision as e6} from '../src/e6/revision.ts'
import {revision as e7} from '../src/e7/revision.ts'
import {revision} from '../src/e8/revision.ts'
import {energyRevision} from '../src/energy.ts'
import {installTrial,trialSets,trialSet} from './envelope/trials.mjs'
import {compile} from '../src/brain.ts'
import {arenaIds,matchSetup} from '../src/catalog.ts'
import {packed,parsePack,primaryIds,specials} from '../src/payload.ts'
import {parse} from '../src/pilotFile.ts'
import {builtinPilot} from './builtin-pilot.mjs'
if(process.argv.slice(2).includes('--official')){
  const {main}=await import('./referee.mjs')
  await main(process.argv.slice(2).filter(v=>v!=='--official'))
}else await exhibition()

async function exhibition(){
  const [a='examples/pilot.js',b='hunter',count='12',...flags]=process.argv.slice(2)
  const settings=new URLSearchParams()
  const supported={fleet:[revision,e7,e6,e5,e4,entry,previous,energyRevision,...trialSets],map:arenaIds,jet:jetIds,red_jet:jetIds,gun:primaryIds,missile:specials,red_gun:primaryIds,red_missile:specials,physics:['realistic','classic']}
  for(const flag of flags){
    const [key,value]=flag.replace(/^--/,'').split('=')
    if(key==='pack'||key==='red_pack'){
      if(!parsePack(value)||flag.split('=').length!==2)throw Error('无效的八格挂载 '+flag)
      settings.set(key,parsePack(value));continue
    }
    if(!Object.hasOwn(supported,key)||!supported[key].includes(value))throw Error('地图、机型或挂载选项无效 '+flag)
    settings.set(key,value)
  }
  if(!settings.has('physics'))settings.set('physics','realistic')
  if(settings.get('physics')==='classic'&&settings.has('fleet'))
    throw Error('机体性能组只适用于拟真飞行')
  const trial=settings.get('fleet')??(settings.get('physics')==='realistic'?revision:'C1')
  let simulate=step
  if(trial===revision)simulate=(await import('./envelope/physical.mjs')).e8Step
  else if(trial===e7)simulate=(await import('./envelope/physical.mjs')).e7Step
  else if(trial===e6)simulate=(await import('./envelope/physical.mjs')).e6Step
  else if(trial===e5)simulate=(await import('./envelope/physical.mjs')).e5Step
  else if(trial===e4)simulate=(await import('./envelope/physical.mjs')).e4Step
  else if(trial===entry)simulate=(await import('./envelope/physical.mjs')).entryStep
  else if(trial===previous)simulate=(await import('./envelope/physical.mjs')).practiceStep
  else if(trial===energyRevision)simulate=(await import('./envelope/energy.mjs')).flight.practiceStep
  else installTrial(trialSet(trial))
  const setup=matchSetup(settings)
  const wins=[0,0,0],n=Number(count)
  if(!Number.isInteger(n)||n<1||n>10000) throw Error('对局数应在 1 到 10000 之间')
  const pilots=[null,null]
  async function load(name,i){
    if(['rookie','hunter','ace'].includes(name))
      return ()=>({tick:v=>(simulate.bot??bot)(v,name),dispose(){}})
    // Built-ins use the very same header validation, hashes, loadouts and VM
    // as a .pilot.js exported by the browser. Never evaluate guest code here.
    const id=name.startsWith('ace:')?name.slice(4):undefined
    const text=id===undefined?await readFile(name,'utf8'):builtinPilot(id)
    const {meta,source,identity,sha256,errors}=await parse(text)
    if(errors.length)throw Error(name+' '+errors.join('，'))
    if(meta){
      // Apply file settings after CLI defaults so the other pilot never inherits them.
      const {jet,gun,pack}=meta
      setup[i===0?'blue':'red']=packed({jet,gun,missile:meta.first??'standard'},pack)
      pilots[i]={identity,sha256}
    }
    return ()=>compile(source)
  }
  const players=await Promise.all([a,b].map(load))
  let total=0
  const outcomes={contact:0,collisionEnd:0,timeLimit:0,quietEnd:0}
  for(let j=0;j<n;j++){
   // Alternate starting positions, keeping each kit attached to its program.
   const config=j%2?{...setup,blue:setup.red,red:setup.blue}:setup
   const s=(simulate.create??create)(false,Math.floor(j/2),config),p=await Promise.all(players.map(f=>f()))
   let touched=false,lastLoss=0
   if(j%2)p.reverse()
   try{
     let actions
     while(s.winner===null){
       if(s.tick%BRAIN===0)actions=p.map((brain,i)=>brain.tick(sense(s,i)))
       const before=s.p[0].life+s.p[1].life
       simulate(s,actions)
       if(s.collision)touched=true
       if(s.p[0].life+s.p[1].life<before)lastLoss=s.tick
     }
   }finally{p.forEach(x=>x.dispose())}
   total+=s.tick
   if(touched)outcomes.contact++
   if(s.reason==='空中相撞')outcomes.collisionEnd++
   if(s.tick>=LIMIT)outcomes.timeLimit++
   if(s.tick-lastLoss>=30*HZ)outcomes.quietEnd++
   wins[s.winner===2?2:(s.winner^(j%2))]++
  }
  console.log(JSON.stringify({players:[a,b],fleet:setup.physics==='realistic'?trial:null,physics:setup.physics??'classic',
    pilots:pilots.some(Boolean)?pilots:undefined,
    setup,rounds:n,wins:wins.slice(0,2),draws:wins[2],outcomes,meanTimeSeconds:+(total/HZ/n).toFixed(2)},null,2))
}

import {build} from 'esbuild'
import {acceleration} from '../engine/plugin.mjs'
import {portable} from '../engine/artifact.mjs'
import {fileURLToPath} from 'node:url'
import {readFile,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {jetIds,fleet} from '../../src/fleet.ts'
import {guns,missiles,arenaIds,minimumRange,HEAT_PAUSE,LASER_PAUSE} from '../../src/catalog.ts'
import {arenas} from '../../src/venues.ts'
import {runs} from '../../src/inbound.ts'
import {travel,podZero} from '../../src/projectiles.ts'
import {focusLevel} from '../../src/stores.ts'
import {primaryIds,specials,glyph,rows,widthOf,maxGroups,pointsByCard,grazePoints,secondBeat} from '../../src/payload.ts'
import {selfFields} from '../../src/contestView.ts'
import {approaches} from '../../src/approaches.ts'
import {recordSight} from '../../src/sight.ts'
import {HZ,BRAIN,budget} from '../../src/contestRules.ts'
import {builtinPilot} from '../builtin-pilot.mjs'
import {frozenBuild} from '../frozen.mjs'
import {start,place,observe,branch} from './physics.mjs'
import {frozen} from './version.mjs'
import {sha} from './draw.mjs'
import {coaches} from './schedule.mjs'
import {zip} from './io.mjs'

const repo=fileURLToPath(new URL('../../',import.meta.url))
const home=join(repo,'tools','invite')
const load=async path=>(await readFile(join(home,path),'utf8')).replaceAll('\r\n','\n')
const json=d=>JSON.stringify(d,null,2)+'\n'
const entries=(keys,map)=>Object.fromEntries(keys.map(id=>[id,map(id)]))

async function packFile(file,kernel){
  const entry=kernel?{stdin:{resolveDir:home,contents:"export * from './physics.mjs';export {backend} from '../engine/runtime.mjs'"}}:
    {entryPoints:[join(home,file)]}
  const r=await build({absWorkingDir:repo,...entry,target:'node24',bundle:true,write:false,
    minify:true,metafile:true,treeShaking:true,platform:'node',format:'cjs',external:['./physics.cjs'],
    plugins:[...(kernel?[acceleration(kernel)]:[]),{name:'exclude-private-pilots',setup(p){
      // The release engine imports pilot strategies from core.ts for the
      // game. These modules have no required side-effects in this entry.
      p.onResolve({filter:/\/(fleetPilot|combatPilot|valleyPilot|fastTrack|pilotProfile)\.ts$/},
        a=>({path:resolve(a.resolveDir,a.path),sideEffects:false}))
    }}],define:{'import.meta.filename':'__filename'}})
  const used=Object.entries(Object.values(r.metafile.outputs)[0].inputs).filter(([,v])=>v.bytesInOutput).map(([k])=>k)
  const forbidden=used.filter(f=>/examples\/|pilotProfile|fleetPilot|valleyPilot|combatPilot|fastTrack|builtin-pilot|coach-server|challengers|src\/brain|quickjs|tools\/invite\/(?:event|practice|worker|round|server|host|bundle)/i.test(f))
  if(forbidden.length)throw Error('工具包包含内部选手或运行器模块 '+forbidden.join(','))
  const bytes=Buffer.from(r.outputFiles[0].contents)
  for(const raw of ['arena.gull','arena.wick','arena.post','arena.bell','@aerial-pilot','function pilot('])
    if(bytes.includes(raw))throw Error('不应交付策略片段 '+file)
  return {bytes,used}
}
export async function buildPhysics(kernel=portable()){
  await frozenBuild()
  return packFile('physics.mjs',kernel)
}
function dataFiles(){
  const bench=[]
  const controls={cruise:{thrust:1},boost:{thrust:1,boost:true},turn:{right:.86,up:.45,thrust:.7},
    climb:{up:.68,thrust:1},flaps:{right:.86,up:.45,thrust:.7,flaps:true}}
  for(const jet of jetIds){
    const base=start({map:'coast',seed:57,blue:{jet,gun:'classic',pack:'MMMMSSLB'}})
    for(const speed of [145,185,245]){
      const s=place(base,0,{x:0,z:2800,y:1000,yaw:0,speed})
      for(const [kind,blue]of Object.entries(controls)){
        const {track}=branch(s,[{steps:50,blue}])
        const p=track.at(-1).planes[0]
        const fix=x=>Math.round(x*100)/100
        bench.push({jet,speed,kind,seconds:track.length/10,speedEnd:fix(p.speed),heightEnd:fix(p.y),yawEndDeg:fix(p.yaw*180/Math.PI),
          pitchEndDeg:fix(p.pitch*180/Math.PI),peakG:fix(Math.max(...track.map(f=>Math.abs(f.planes[0].g)))),boostEnd:fix(p.boost),crashed:p.crash})
      }
    }
  }
  const maps=entries(arenaIds,k=>({name:arenas[k].name,tag:arenas[k].tag,approaches:approaches[k]}))
  const main=entries([...primaryIds,'pod'],k=>({name:guns[k].name,description:guns[k].note,
    nominalDamage:guns[k].damage,range:guns[k].range,clip:guns[k].clip,beat:guns[k].beat,
    reload:guns[k].reload,speed:travel[k]*HZ,
    ...(k==='stream'?{cool:HEAT_PAUSE}:k==='laser'?{cool:LASER_PAUSE,focusRange:guns.laser.focusRange,
      powerByPriorHits:Array.from({length:7},(_,focusHits)=>focusLevel({focusHits}))}:k==='pod'?{zero:podZero}:{})}))
  const secondary=entries(specials,k=>({name:missiles[k].name,glyph:glyph[k],impact:pointsByCard[k],
    range:missiles[k].range,minimum:minimumRange(k),lock:missiles[k].lock,cycle:missiles[k].cycle,
    speed:runs[k].pace*HZ,lifeTicks:runs[k].ticks,...(k==='nova'?{graze:grazePoints}:k==='twin'?{secondBeat}:{})}))
  const board=rows.map(({key,name,note})=>({key,name,note,width:widthOf(key),cap:maxGroups(key)}))
  const s=place(place(start(),0,{x:0,y:2500,z:200,yaw:0}),1,{x:0,y:2500,z:-200,yaw:Math.PI})
  const near=observe(s)
  s.p[1].z=10000;s.sight=null;recordSight(s)
  const lost=observe(s)
  if(!near.visible||lost.visible||lost.other.x!==null)throw Error('观察样本生成错误')
  return {'data/aircraft.json':json(fleet),
    'data/trials.json':json({conditions:{map:'coast',seed:57,pack:'MMMMSSLB',gun:'classic',x:0,y:1000,z:2800,yaw:0,controls},bench}),
    'data/weapons.json':json({units:'m/s, m, ticks at 60 Hz',main,secondary,board}),
    'data/maps.json':json({columns:['x1','z1','x2','z2','height','lateralWindow'],maps}),
    'data/observation.json':json({HZ,BRAIN,budget,selfFields,near,lost})}
}
export function contentHash(files){
  return sha(JSON.stringify(Object.keys(files).sort().map(k=>[k,sha(files[k])])))
}
export async function buildBundle(kernel=portable()){
  await frozenBuild()
  const names=['kit/START.md','kit/RULES.md','kit/template.pilot.js','kit/flight-intro.md','kit/plan.cjs','kit/plan.json','../pilot-kit/README.md',
    '../../node_modules/three/LICENSE','../../node_modules/fflate/LICENSE','../../engine/NOTICE.txt']
  const [content,lab,client,audit,sources]=await Promise.all([Promise.all(names.map(load)),packFile('physics.mjs',kernel),packFile('client.cjs'),packFile('verify-cli.mjs'),
    readdir(home).then(files=>Promise.all(files.filter(k=>/\.(mjs|cjs|html)$/.test(k)).sort().map(async k=>[k,await load(k)])))])
  const [intro,rules,template,basic,example,trial,manual,three,fflate,rust]=content
  const notice='three\n'+three+'\n\nfflate\n'+fflate+'\n'+(kernel?'\n'+rust:'')
  if(!manual.includes('## 机体、装备与空域'))throw Error('选手包缺少必读飞行说明')
  const flight=basic+'\n'+manual.slice(manual.indexOf('## 机体、装备与空域'))
    .replaceAll('node arena.cjs --fields','data/observation.json').replaceAll('维港','霓湾新城')
  const files={'START.md':intro,'RULES.md':rules,'FLIGHT.md':flight,'examples/template.pilot.js':template,
    'examples/plan.cjs':example,'examples/plan.json':trial,'physics.cjs':lab.bytes,'NOTICE.txt':notice,...dataFiles()}
  const kitHash=contentHash({...files,'arena.cjs':client.bytes})
  files['manifest.json']=json({format:'s1-kit',...frozen,kitHash,files:entries(Object.keys(files),k=>sha(files[k])),client:sha(client.bytes)})
  const boots={'arena.cjs':client.bytes,'NOTICE.txt':notice}
  const revision=contentHash({...Object.fromEntries(sources),...entries(Object.values(coaches),k=>builtinPilot(k)),kitHash,
    runtime:process.version,verify:audit.bytes})
  const raw=zip(files)
  return {kitHash,revision,raw,hash:sha(raw),boots,files,verify:audit.bytes,notice,used:[...new Set([...lab.used,...client.used,...audit.used])]}
}

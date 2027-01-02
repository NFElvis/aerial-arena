import {build} from 'esbuild'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {flightAssets} from '../flight-assets.mjs'
import {raidDefines,raidWorld} from './assets.mjs'
import {raidPhysics} from './physics-plugin.mjs'
import {loadEmber8} from './ember8.mjs'
import {calls} from '../../src/raid/channel.ts'
import {radioAssets} from './voice.mjs'
import {buildEngine,loadEngine,play,settings} from './train.mjs'
process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const text=file=>readFile(file,'utf8')
const practice=process.argv.includes('--r15c1')
const r15c=practice||process.argv.includes('--r15c')
const r15b=r15c||process.argv.includes('--r15b')
const r15=r15b||process.argv.includes('--r15')
const r141=r15||process.argv.includes('--r141')
const r14=r141||process.argv.includes('--r14')
const r131=r14||process.argv.includes('--r131')
const r13=r131||process.argv.includes('--r13')
const single=r13||process.argv.includes('--r122')
const orbit=single||process.argv.includes('--r121')
const r12=orbit||process.argv.includes('--r12'),r11=r12||process.argv.includes('--r11'),r10=r11||process.argv.includes('--r10'),r9=r10||process.argv.includes('--r9'),r8=r9||process.argv.includes('--r8'),r7=r8||process.argv.includes('--r7'),r6=r7||process.argv.includes('--r6'),r5=r6||process.argv.includes('--r5'),r4=r5||process.argv.includes('--r4'),r3=r4||process.argv.includes('--r3'),r2=r3||process.argv.includes('--r2')
const dir=orbit?'dist/raid-r121':r12?'dist/raid-r12':r11?'dist/raid-r11':r10?'dist/raid-r10':r9?'dist/raid-r9':r8?'dist/raid-r8':r7?'dist/raid-r7':r6?'dist/raid-r6':r5?'dist/raid-r5':r4?'dist/raid-r4':r3?'dist/raid-r3':r2?'dist/raid-r2':'dist/raid'
const raidSandbox={
  name:'raid-sandbox',
  setup(b){
    const target=resolve(r10?'src/raid/browserPilot.ts':'src/raid/browserPilotStub.ts')
    b.onResolve({filter:/^arena:raid-sandbox$/},()=>({path:target}))
    b.onResolve({filter:/^(fs|path|crypto|module|url|worker_threads)$/},args=>({path:args.path,namespace:'node-stub'}))
    b.onLoad({filter:/.*/,namespace:'node-stub'},()=>({contents:'export default {};',loader:'js'}))
  }
}
const tracks=r2?await radioAssets(process.argv.includes('--voices')):{}
const ember=[],fx={}
if(r8){
  const clips=await loadEmber8()
  Object.assign(tracks,clips.voices);Object.assign(fx,clips.fx);ember.push(...clips.music)
}else if(r6){
  const encoded=async k=>(await readFile('assets/raid/ember/'+k+'.mp3')).toString('base64')
  for(const key of Object.keys(calls).filter(k=>k.startsWith('ash')))tracks[key]=await encoded(key)
  for(const k of ['approach','pursuit','duel'])ember.push(await encoded(k))
}
// Legacy editions only use their original cues. New entries are prepended in channel.ts.
if(r2&&!r5)for(const key of Object.keys(tracks)){
  if(key===(r4?'rollCall':r3?'duel':'contact'))break
  delete tracks[key]
}
const lance15=r15?await text('examples/raid/lance15.js'):''
const [defs,air,template,style,license,samplePilot]=await Promise.all([raidDefines(),flightAssets(),text('src/raid/index.html'),text('src/raid/style.css'),text('node_modules/three/LICENSE'),r14?text('examples/raid/wing14.js'):r11?text('examples/raid/flight.js'):r10?text('examples/raid/coop-pair.js'):Promise.resolve('')])
const js=(await build({entryPoints:['src/raid/main.ts'],plugins:[raidSandbox,raidPhysics,raidWorld],bundle:true,write:false,format:'iife',target:'es2022',minify:true,
  define:{...defs,PRACTICE15_EDITION:String(practice),R15C_EDITION:String(r15c),R15C_PASS:JSON.stringify(r15c?await text('examples/raid/pass15c.js'):''),R15B_EDITION:String(r15b),R15B_HOOK:JSON.stringify(r15b?await text('examples/raid/hook15b.js'):''),R15B_RIDGE:JSON.stringify(r15b?await text('examples/raid/ridge15b.js'):''),R15_LANCE:JSON.stringify(lance15),R15_EDITION:String(r15),R141_EDITION:String(r141),R14_EDITION:String(r14),R131_EDITION:String(r131),R13_EDITION:String(r13),R122_EDITION:String(single),R121_EDITION:String(orbit),R12_EDITION:String(r12),R11_EDITION:String(r11),R10_EDITION:String(r10),R10_SAMPLE_PILOT:JSON.stringify(samplePilot),R9_EDITION:String(r9),R8_EDITION:String(r8),R8_FX:JSON.stringify(fx),R7_EDITION:String(r7),R6_EDITION:String(r6),EMBER_TRACKS:JSON.stringify(ember),R5_EDITION:String(r5),R4_EDITION:String(r4),R3_EDITION:String(r3),R2_EDITION:String(r2),RADIO_TRACKS:JSON.stringify(tracks),JET_BEDS:JSON.stringify(air),RAVEN_SHEETS:'{}',SKY_CUP:'null',...(single?{RAID_HANGAR:'""',RAID_HANGAR_CSS:'""'}:r9?await (await import('./hangar9.mjs')).raidHangarDefines():{}),...(r10?await (await import('../cabinBake.mjs')).packedCabin():{})}})).outputFiles[0].text
// Build the three spectator selections with the exact same module graph as
// the trainers. No private footage or local recordings are read at build time.
const cacheFile='.cache/raid122-reels.json'
const quick=!practice&&single&&process.argv.includes('--reuse-reels')
const reels=quick?JSON.parse(await text(cacheFile)):[]
if(!practice&&!quick){
const engine=await loadEngine(await buildEngine())
const picks=r12?[[64534,1,'ace'],[64526,2,'ace'],[64522,3,'ace']]:r11?[[64549,1,'ace'],[64532,2,'ace'],[64521,3,'ace']]:r10?[[64542,1,'ace'],[64549,2,'ace'],[64542,3,'ace']]:r9?[[64542,1,'ace'],[64549,2,'ace'],[64521,3,'ace']]:r8?[[7157,1,'ace'],[52915,2,'ace'],[52917,3,'ace']]:r7?[[7116,1,'ace'],[46343,2,'ace'],[46330,3,'ace']]:r6?[[7116,1,'ace'],[7109,2,'ace'],[7112,3,'ace']]:r5?[[7111,1,'ace'],[7125,2,'ace'],[7108,3,'ace']]:r4?[[7125,1,'ace'],[7120,2,'ace'],[7141,1,'elite']]:r3?[[7120,2,'ace'],[7147,1,'ace'],[7125,3,'elite']]:r2?[[4613,2,'ace'],[4636,3,'ace'],[4652,2,'elite']]:[[4608,2,'ace'],[4631,3,'ace'],[4672,2,'elite']]
for(const [seed,n,boss] of picks){
  const {config}=await settings(['--seed',String(seed),'--team',String(n),'--boss',boss,'--rules',r12?'R12':r11?'R11':r10?'R10':r9?'R9':r8?'R8':r7?'R7':r6?'R6':r5?'R5':r4?'R4':r3?'R3':r2?'R2':'R1'])
  const {tape}=await play(engine,config,[],true)
  reels.push(tape)
}
if(r9){
  // Resolve the same two unprivileged programs on both editions. Embed
  // only recorded pilot inputs. No executable submission is distributed
  // inside the game or read during playback.
  const kit='raven:laser:RRRRSSFF:comet',code='examples/raid/pair.js'
  for(const rules of ['R8','R9']){
    const {config,pilots}=await settings(['--rules',rules,'--boss','elite','--team','2','--seed','87191',
      '--pilot1',code,'--pilot2',code,'--kit1',kit,'--kit2',kit])
    const {tape}=await play(engine,config,pilots,true)
    reels.push(tape)
  }
}
if(r10){
  const {config,pilots}=await settings(['--rules',r12?'R12':r11?'R11':'R10','--boss','ace','--team','2','--seed','2401',
    '--pilot1','examples/raid/coop-pair.js','--pilot2','examples/raid/coop-pair.js',
    '--kit1','falcon:classic:MMMMSSLB','--kit2','volt:stream:MMMMSSLB'])
  config.roster=[{name:'范例·长机'},{name:'范例·僚机'}]
  const {tape}=await play(engine,config,pilots,true)
  reels.push(tape)
}
if(r11){
  const program='examples/raid/flight.js'
  for(const args of [
    ['--seed',r12?'3214134':'483932','--team','2','--boss','elite','--all',r12?program:'examples/raid/coop-pair.js',
      '--kit1','falcon:heavy:RRMMSSFF:comet','--kit2','volt:classic:MMMMSSLB'],
    ['--seed','41077','--team','3','--red','3','--all',program,'--redAll',program],
    ...(r12?[[ '--seed','3214106','--team','2','--boss','elite','--all',program,
      '--kit1','falcon:heavy:RRMMSSFF:comet','--kit2','volt:classic:MMMMSSLB']]:[])
  ]){
    const {config,pilots}=await settings(['--rules',r12?'R12':'R11',...args])
    config.roster=config.team.map((_,i)=>({name:(config.rivals?'双翼':'协同')+' '+(i+1)}))
    if(config.rivals)config.redRoster=config.rivals.map((_,i)=>({name:'双翼 '+(i+1)}))
    const {tape}=await play(engine,config,pilots,true)
    reels.push(tape)
  }
  if(r12){
    const {lessons,matchesLesson,lessonControl}=await import('../../src/raid/lessons.ts')
    const seen=new Map()
    for(const [key,mark] of Object.entries(lessons)){
      const tape=reels[mark.reel],p=seen.get(mark.reel)??new engine.Projection(tape)
      if(!seen.has(mark.reel)&&!p.index())throw Error('R12 精选复算失败')
      seen.set(mark.reel,p)
      if(tape.format!=='AA-R12'||!p.events.some(e=>matchesLesson(e,mark)))throw Error('第 '+mark.reel+' 卷缺少 '+mark.detail+' '+mark.at)
      const state=p.seek(lessonControl(key,p.events))
      if(!state.p[mark.seat]?.life||state.winner)throw Error('试炼不可接管 '+key)
      console.log('R12 试炼',mark.detail,tape.config.seed,mark.at,mark.seat,Math.ceil(state.p[mark.seat].life))
    }
  }else for(const [i,events] of [[0,['贯星电磁炮']],[1,['贯星电磁炮','赤潮齐射']],[2,['贯星电磁炮','矢量斜切']],[5,['越肩霜刃','赤潮齐射','贯星电磁炮']],[6,['眼镜蛇反咬']]]){
    const film=new engine.Projection(reels[i])
    if(!film.index())throw Error('R11 精选录像复算失败')
    for(const label of events){
      const event=film.events.find(e=>e.actor===0&&e.detail===label&&['maneuver','launch'].includes(e.type))
      if(!event)throw Error('第 '+i+' 卷缺少 '+label)
      console.log('R11 精选',reels[i].config.seed,event.tick,label)
    }
  }
}
if(single){await mkdir('.cache',{recursive:true});await writeFile(cacheFile,JSON.stringify(reels))}
}
if(r13&&!practice){
  // Always rebuild this selection, even when reusing the old immutable ace clips.
  const e=await loadEngine(await buildEngine())
  const lineup=[['coast',41085,3,3],['city',41090,2,3],['fjord',41103,1,1]]
  if(r141)lineup.push(['caldera',51008,3,3,'R13','323491219'],['canyon',51007,3,3,'R14','-1902255885'],
    ['caldera',52009,3,3,'R14','651665528'])
  for(const [map,seed,blue,red,rules=r15?'R15':r14?'R14':'R13',signature] of lineup){
    const side=n=>Array.from({length:n},()=>({jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'}))
    const cfg={seed,team:side(blue),rivals:side(red),boss:'spar',rules,map,limit:14400,...signature?{}:{redPaints:Array(red).fill(1)}}
    const s=e.createRaid(cfg),rec=new e.Recorder(cfg)
    while(!s.winner){e.stepRaid(s);rec.append(s)}
    const t=rec.finish(s),projection=new e.Projection(t)
    if(!projection.index()||projection.state.winner!==s.winner)throw Error('R13 录像校验失败')
    if(signature&&t.signature!==signature)throw Error('战术录像与历史结果不一致 '+map+' '+t.signature)
    if(signature){
      const folder=r15c?'dist/raid-examples-r15c':r15b?'dist/raid-examples-r15b':r15?'dist/raid-examples-r15':'dist/raid-examples-r141'
      await mkdir(folder,{recursive:true})
      const label={51008:'01-熔火环礁-孤机逆转',51007:'02-赤砂峡谷-指挥交接',52009:'03-熔火环礁-出局后命中'}[seed]
      await writeFile(folder+'/'+label+'.raid.json',JSON.stringify(t))
    }
    reels.push(t)
    console.log('自由对战',map,seed,blue,red,s.tick,s.reason)
  }
  if(r15){
    // Rebuild the same two formations from public pilot programs. The
    // gallery contains their recorded commands, not an edited result.
    const kits=jet=>[0,1].map(()=>({jet,gun:'classic',pack:'PPDDSSFF',missile:'twin'}))
    const roster=jet=>[0,1].map(()=>({name:jet==='wisp'?'疾矢·侧切':'疾矢·追射'}))
    for(const left of ['wisp','raven']){
      const right=left==='wisp'?'raven':'wisp'
      const c={rules:'R15',seed:730155,limit:14400,map:'caldera',boss:'spar',team:kits(left),rivals:kits(right),roster:roster(left),redRoster:roster(right)}
      const pilots=[0,1,2,3].map(id=>({id,source:([1,2].includes(id)?left:right)==='wisp'?
        lance15.replace("const tactic='press'","const tactic='brace'"):lance15}))
      const {tape}=await play(e,c,pilots,true)
      const verified=new e.Projection(tape)
      if(!verified.index()||!verified.state.winner)throw Error('疾矢对照校验失败')
      const label=left==='wisp'?'04-疾矢-飞萤蓝方':'05-疾矢-飞萤红方'
      console.log(label,tape.signature,tape.ticks,verified.state.winner)
      await writeFile((r15c?'dist/raid-examples-r15c/':r15b?'dist/raid-examples-r15b/':'dist/raid-examples-r15/')+label+'.raid.json',JSON.stringify(tape))
      reels.push(tape)
    }
    if(r15c)await (await import('./r15c-film.mjs')).gallery(e,reels)
    else if(r15b)await (await import('./r15b-film.mjs')).tacticalFilms(e,reels)
  }
}
const demo=practice?'':'<script type="application/json" id="reels">'+JSON.stringify(reels).replaceAll('<','\\u003c')+'</script>'
const themed=r2?template.replaceAll('围猎折锋','日蚀行动').replace('联合作战　/　01','特别行动　/　02').replace('R1　/　试飞版','R2　/　日蚀行动')
  .replace('<button id="sound">','<button id="mix">音轨</button><button id="sound">'):template
const r3Page=r3?themed.replaceAll('日蚀行动','黑日决战').replace('R2　/','R3　/').replace('特别行动　/　02','特别行动　/　03')
  .replace('<button id="size"></button>','<div class="tabs" id="team"><button id="solo">单机</button><button id="pair">双机</button><button id="size">三机</button></div>'):themed
const page=r4?r3Page.replaceAll('黑日决战','最后一课').replace('R3　/',r12?'R12　/':r11?'R11　/':r10?'R10　/':r9?'R9　/':r8?'R8　/':r7?'R7　/':r6?'R6　/':r5?'R5　/':'R4　/').replace('特别行动　/　03',r12?'特别行动　/　12':r11?'特别行动　/　11':r10?'特别行动　/　10':r9?'特别行动　/　09':r8?'特别行动　/　08':r7?'特别行动　/　07':r6?'特别行动　/　06':r5?'特别行动　/　05':'特别行动　/　04')
  .replace('<div id="models"', '<div id="shapes" class="tabs"><button>自动</button><button>后掠</button><button>展翼</button><button>前掠</button></div><div id="models"')
  .replace('<button id="mix">','<button id="dossier">任务档案</button><button id="mix">')
  .replace('编队挑战','王牌战役').replace('正在整备联队…','正在载入第 01 号飞行档案…'):r3Page
const shell=r6?page.replaceAll('任务档案','作战简报').replace('正在载入第 01 号飞行档案…','正在进入战区…'):page
const css=r2?style+'\n'+await text('src/raid/eclipse.css')+(r4?'\n'+await text('src/raid/lastClass.css'):''):style
const broadcast=r7?await text('src/raid/broadcast.css'):''
const loadout=r8?await text('src/raid/loadout.css'):''
const pilotCss=r10?'\n'+await text('src/raid/pilotBench.css')+(r11?'\n'+await text('src/raid/formation.css'):'')+(r12?'\n'+await text('src/raid/flight12.css'):''):''
const layout=r7?shell.replace('<select id="chapters"', '<button id="cinema" title="B 切换电影模式，空格暂停">电影</button><select id="chapters"')
  .replace('<button id="auto">观战编队</button></div>',m=>m+'<button id="feature">▶　迎头交锋　<small>双机实战回放</small></button>'):shell
const orbitalShell=orbit?layout.replace('<title>苍穹竞技场 · 最后一课</title>','<title>苍穹竞技场 · R12.1 环视</title>').replace('R12　/　最后一课','R12.1　/　环视'):layout
const orbitalStyle=orbit?await text('src/raid/orbit.css'):''
const playable=practice?layout
  .replace('<button id="take">接管</button>','')
  .replace('<button id="dossier">作战简报</button>','')
  .replace(/<button id="feature">.*?<\/button>/,'')
  .replace('<button id="library">战斗录像</button>','<button id="library">导入录像</button>'):layout
// The unified build exports just the combat instruments, roster and runtime.
export const mission=single?{
  code:js,style:(css+broadcast+loadout+pilotCss).replaceAll(':root',':host').replace(/\bbody(?=\s*[{,])/g,':host'),
  panel:playable.split('<body>')[1].split('<!--SCRIPT-->')[0]+demo
}:null
if(!single){
const html=orbitalShell.replace('/*STYLE*/',()=>css+broadcast+loadout+pilotCss+orbitalStyle).replace('<!--SCRIPT-->',()=>demo+'<script>'+js.replaceAll(/<\/script/gi,'<\\/script')+'</script>\n<!-- Three.js\n'+license+'\n-->')
await mkdir(dir,{recursive:true})
await writeFile(dir+'/index.html',html)
console.log((r2?(r12?'R12':r11?'R11':r10?'R10':r9?'R9':r8?'R8':r7?'R7':r6?'R6':r5?'R5':r4?'R4':r3?'R3':'R2'):'R1')+' · '+Object.keys(tracks).length+' 段无线电 · '+dir+'/index.html · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB')
}

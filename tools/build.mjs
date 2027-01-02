import { readFile,writeFile,mkdir,readdir } from 'node:fs/promises'
import { build } from 'esbuild'
import {physicalFlight} from './envelope/physical-plugin.mjs'
import {energyFlight} from './envelope/energy-plugin.mjs'
import {acceleration} from './engine/plugin.mjs'
import {portable,hash} from './engine/artifact.mjs'
import {openTools} from './duet/open/build.mjs'
import {loadSkyCup} from './sky-cup-assets.mjs'
import {frozen} from './invite/version.mjs'
import { ruleBuild } from './rule-build.mjs'
import {webRevision,stampShell} from './web-version.mjs'
import { courtExample,broadcastExample } from './court-example.mjs'
import sharp from 'sharp'
import {arenaIds} from '../src/catalog.ts'
import {ravenArt} from '../src/paint.ts'
import {readVoices} from './voice-assets.mjs'
import {flightAssets} from './flight-assets.mjs'
import {hangarGeometry} from './hangar-geometry.mjs'
import {overviewPrint} from './airspace.mjs'
import {approaches} from '../src/approaches.ts'
import {entryProfile} from '../src/entryProfile.ts'
import {packedCabin} from './cabinBake.mjs'
import {soundtrackBlocks} from './soundtrack.mjs'
import {safePublicationAssets,siteShell} from './public-site-assets.mjs'
const refereeBuild=await ruleBuild()
const publicSite=process.argv.includes('--public-sites')
const practice=process.argv.includes('--r15c1')&&!publicSite
const r15c=practice||process.argv.includes('--r15c')&&!publicSite
const r15b=r15c||process.argv.includes('--r15b')&&!publicSite
const r15=r15b||process.argv.includes('--r15')&&!publicSite
const r141=r15||process.argv.includes('--r141')&&!publicSite
const r14=r141||process.argv.includes('--r14')&&!publicSite
const r131=r14||process.argv.includes('--r131')&&!publicSite
const r13=r131||process.argv.includes('--r13')&&!publicSite
const single=r13||process.argv.includes('--r122')&&!publicSite
const mission=single?(await import('./raid/build.mjs')).mission:null
const orbit=single||process.argv.includes('--r121')&&!publicSite
const output=practice?'dist/arena-r15c1':r15c?'dist/arena-r15c':r15b?'dist/arena-r15b':r15?'dist/arena-r15':r141?'dist/arena-r141':r14?'dist/arena-r14':r131?'dist/arena-r131':r13?'dist/arena-r13':single?'dist/arena-r122':publicSite?'dist-public':orbit?'dist/classic-r121':'dist'
const text=path=>readFile(path,'utf8')
// The cup is assembled exclusively from the checked-in, published archive.
const wantCup=process.argv.includes('--with-cup')
const skipCup=process.argv.includes('--no-cup')
if(wantCup&&skipCup)throw Error('请只选 --with-cup 或 --no-cup')
const matchesCup=refereeBuild.fingerprint===frozen.fingerprint
if(wantCup&&!matchesCup)throw Error('当前模拟内核与第一届苍穹杯不符')
const includeCup=wantCup||(!publicSite&&!skipCup&&matchesCup)
const skyCup=includeCup?await loadSkyCup(refereeBuild.fingerprint):null
if(!publicSite&&!skipCup&&!matchesCup)console.warn('内核版本已变更，本次构建不加载第一届苍穹杯')
const image=async(path,quality)=>'data:image/webp;base64,'+(await sharp(path).webp({quality,effort:5}).toBuffer()).toString('base64')
const bundle=async(entry,define={})=>(await build({
  // Accelerate new contests in the worker. Keep the original JS interpreter
  // for archived matches and independent replay verification on the main thread.
  plugins:entry==='src/browserEntry.ts'?[energyFlight,physicalFlight]:
    entry==='src/worker.ts'&&matchesCup?[openTools,acceleration(portable())]:[],
  entryPoints:[entry],bundle:true,write:false,platform:'browser',format:'iife',target:['es2022'],minify:true,
  external:['fs','path','crypto','node:*','module'],define
})).outputFiles[0].text
const [shell,styles,sky,worker,example,rival,licenses,effects,pkg]=await Promise.all([
  text('index.html'),Promise.all(['style','hangar','envelope','panels','mission','inspection','flightUI','pack','debrief','challenge','watch','contest','cup','broadcast','paint','launch','syncReview'].map(key=>text('src/'+key+'.css'))).then(styles=>styles.join('\n')),image('assets/sky.png',93),
  bundle('src/worker.ts'),text('examples/pilot.js'),text('examples/rival.js'),Promise.all(['three','quickjs-emscripten-core','@jitl/quickjs-singlefile-cjs-release-sync'].map(p=>text('node_modules/'+p+'/LICENSE'))),
  bundle('src/effectWorker.ts'),text('package.json')
])
if(refereeBuild.fingerprint===frozen.fingerprint)licenses.push(await text('engine/NOTICE.txt'))
if(skyCup){
  licenses.push(skyCup.notice)
  console.log('苍穹杯挑战 · '+skyCup.pilots.length+' 席 · 上下半场 · '+skyCup.sheets.length+' 套涂装')
  delete skyCup.notice
}
const css=(skyCup?styles+'\n'+await text('src/skyBay.css'):styles)+(single?'\n'+await text('src/arena122.css'):'')
const cards={}
for(const map of arenaIds){
  const path=map==='coast'||map==='canyon'?'assets/'+map+'-v11.jpg':'assets/course-'+map+'.jpg'
  // The short profile is static. Don't load harbour collision geometry
  // or sample mountain spires in response to a player's menu click.
  const profiles=approaches[map].map((_,index)=>entryProfile(map,index))
  cards[map]={photo:await image(path,88),chart:await overviewPrint(map),profiles}
}
// Split the material atlas before mip generation so that neighbouring biomes
// never bleed across the edges of a distant, steeply inclined rock face.
const atlas=sharp('assets/terrain-v11.png')
const {width,height}=await atlas.metadata()
const w=Math.floor(width/2),h=Math.floor(height/2)
const terrain=await Promise.all([0,1,2,3].map(async i=>{
  const tile=atlas.clone().extract({left:(i%2)*w+6,top:(i>>1)*h+6,width:w-12,height:h-12})
  return 'data:image/webp;base64,'+(await tile.resize(640,640).webp({quality:89,effort:5}).toBuffer()).toString('base64')
}))
// Compact, source-controlled realism tiles. No runtime fetch, data server or CDN.
// Stable keys are shared by the independently authored map style modules.
const realismRoot='assets/realism'
async function dir(path){
  try{return await readdir(path,{withFileTypes:true})}
  catch(error){if(error.code==='ENOENT')return [];throw error}
}
const realism={}
let realismBytes=0
for(const group of (await dir(realismRoot)).filter(d=>d.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  if(!/^[a-z0-9-]+$/.test(group.name))throw new Error('Invalid realism group: '+group.name)
  const folder=realismRoot+'/'+group.name
  for(const item of (await dir(folder)).filter(x=>x.isFile()&&x.name.endsWith('.webp')).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
    const key=group.name+'/'+item.name.slice(0,-5)
    if(!/^[a-z0-9-]+\/[a-z0-9_-]+$/.test(key))throw new Error('Invalid realism tile: '+key)
    const bytes=await readFile(folder+'/'+item.name)
    const {format,width,height}=await sharp(bytes).metadata()
    if(format!=='webp'||!width||!height||width>2048||height>2048||bytes.length>768*1024)
      throw new Error('Realism tile exceeds 2K/768 KiB or is not WebP: '+key)
    realismBytes+=bytes.length
    realism[key]='data:image/webp;base64,'+bytes.toString('base64')
  }
}
if(realismBytes>5*1024*1024)throw new Error('Embedded realism texture budget exceeds 5 MiB; resize or prune unused variants')
// Keep the spoken warnings local to the same single-file game.
const [cockpitVoice,air,music]=await Promise.all([
  publicSite?safePublicationAssets():readVoices(),
  flightAssets(),soundtrackBlocks(publicSite?{staticDirectory:output+'/media/bgm'}:{})
])
const ravenSheets=publicSite?{}:Object.fromEntries(await Promise.all(ravenArt.map(async({id,name},i)=>
  [id,await image('assets/liveries/X-09/0'+(i+1)+' · '+name+'.png',96)])))
const js=await bundle('src/browserEntry.ts',{
  ...await packedCabin(),PRACTICE15_EDITION:String(practice),R15C_EDITION:String(r15c),R15B_EDITION:String(r15b),R15_EDITION:String(r15),R141_EDITION:String(r141),R14_EDITION:String(r14),R131_EDITION:String(r131),R13_EDITION:String(r13),R122_EDITION:String(single),R121_EDITION:String(orbit),
  RAVEN_SHEETS:JSON.stringify(ravenSheets),
  SKY_CUP:JSON.stringify(skyCup),
  PUBLIC_SITE:JSON.stringify(publicSite),
  REFEREE_BUILD:JSON.stringify({...refereeBuild,runner:'web-worker-1/'+hash(worker)}),
  COURT_EXAMPLE:JSON.stringify(await courtExample(refereeBuild)),CAST_EXAMPLE:JSON.stringify(await broadcastExample(refereeBuild)),
  HANGAR_OUTLINES:JSON.stringify(await hangarGeometry()),
  PARKED_WORKER:JSON.stringify(await bundle('src/parkedWorker.ts')),
  PARK_PARTS:JSON.stringify((await readFile('assets/dusk-gear.glb')).toString('base64')),
  JET_BEDS:JSON.stringify(air),EFFECT_WORKER:JSON.stringify(effects),
  COCKPIT_VOICE:JSON.stringify(cockpitVoice),REALISM_MAP_TILES:JSON.stringify(realism),TERRAIN_SOURCE:JSON.stringify(terrain),CARD_PHOTOS:JSON.stringify(cards),SKY_SOURCE:JSON.stringify(sky),WORKER_CODE:JSON.stringify(worker),EXAMPLE:JSON.stringify(example),RIVAL:JSON.stringify(rival)})
// The optional read-only flight recorder ships with the offline page. It
// uses saved numeric samples and never needs the external engine or its code.
const [records,labStyle]=await Promise.all([text('docs/reports/flight-v18.json'),text('src/flightLab.css')])
const lab=await bundle('src/flightLab.ts',{LAB_DATA:records,LAB_CSS:JSON.stringify(labStyle)})
const launch="if(new URLSearchParams(location.search).get('lab')==='flight'){"+lab+"}else{"+js+"}"
let publishedShell=siteShell(shell,publicSite)
if(mission){
  const ui='<template id="missionTemplate"><style>'+mission.style+'\n'+await text('src/raid/mission.css')+(r13?'\n'+await text('src/raid/free13.css'):'')+(r131?'\n'+await text('src/inspection.css')+'\n'+await text('src/raid/pause131.css'):'')+(r14?'\n'+await text('src/raid/command14.css'):'')+(r141?'\n'+await text('src/raid/review141.css'):'')+(r15?'\n'+await text('src/raid/board15.css'):'')+'</style>'+mission.panel+'</template>'
  publishedShell=publishedShell.replace('/*SCRIPT*/',()=> 'function startArenaMissions(){'+mission.code.replace(/<\/script/gi,'<\\/script')+'}\n/*SCRIPT*/')
  publishedShell=publishedShell.replace('<div id="arenaSurface">',()=>ui+'<div id="arenaSurface">')
    .replace(/<title>.*?<\/title>/,practice?'<title>苍穹竞技场 · R15C.1 实战练习</title>':r15c?'<title>苍穹竞技场 · R15C 战术分化</title>':r15b?'<title>苍穹竞技场 · R15B 双机战术</title>':r15?'<title>苍穹竞技场 · R15 空战兵棋</title>':r141?'<title>苍穹竞技场 · R14.1 战术复盘</title>':r14?'<title>苍穹竞技场 · R14 并肩作战</title>':r131?'<title>苍穹竞技场 · R13.1 全域空战</title>':r13?'<title>苍穹竞技场 · R13 全域空战</title>':'<title>苍穹竞技场 · R12.2</title>')
}
if(practice)publishedShell=publishedShell
  .replace('<button id="take" class="orange">接管战机</button>','')
  .replace('，或在「赛事中心」中按 <b data-bind="take"></b> 接管','')
  .replace('按 <b data-bind="take"></b> 接管战机。','')
  .replace('　·　按 <kbd data-bind="take"></kbd> 接管当前战机','')
  .replace('从接管时刻重飞','重新试飞')
  .replace('按 T 随时接管。','')
const page=stampShell(publishedShell,JSON.parse(pkg).version,webRevision(refereeBuild.commit),[css,launch,music])
const html=page.replace('/*STYLES*/',()=>css).replace('<!--SOUNDTRACK-->',()=>music)
  .replace('/*SCRIPT*/',()=>launch.replace(/<\/script/gi,'<\\/script'))+'\n<!--\n'+licenses.join('\n')+'\n-->'
await mkdir(output,{recursive:true})
await writeFile(output+'/index.html',html)
console.log(output+'/index.html · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB · '+(publicSite?'static site + media/bgm/':'standalone'))

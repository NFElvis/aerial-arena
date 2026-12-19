import { readFile,writeFile,mkdir,readdir } from 'node:fs/promises'
import { build } from 'esbuild'
import { ruleBuild } from './rule-build.mjs'
import {webRevision,stampShell} from './web-version.mjs'
import { courtExample,broadcastExample } from './court-example.mjs'
import sharp from 'sharp'
import {arenaIds} from '../src/catalog.ts'
import {readVoices} from './voice-assets.mjs'
import {flightAssets} from './flight-assets.mjs'
import {hangarGeometry} from './hangar-geometry.mjs'
import {overviewPrint} from './airspace.mjs'
import {approaches} from '../src/approaches.ts'
import {entryProfile} from '../src/entryProfile.ts'
import {packedCabin} from './cabinBake.mjs'
import {soundtrackBlocks} from './soundtrack.mjs'
import {safePublicationAssets} from './public-site-assets.mjs'
const publicSite=process.argv.includes('--public-sites')
const text=path=>readFile(path,'utf8')
const image=async(path,quality)=>'data:image/webp;base64,'+(await sharp(path).webp({quality,effort:5}).toBuffer()).toString('base64')
const bundle=async(entry,define={})=>(await build({
  entryPoints:[entry],bundle:true,write:false,platform:'browser',format:'iife',target:['es2022'],minify:true,
  external:['fs','path','crypto','node:*','module'],define
})).outputFiles[0].text
const [shell,css,sky,worker,example,rival,licenses,effects,pkg]=await Promise.all([
  text('index.html'),Promise.all(['style','hangar','panels','mission','flightUI','pack','debrief','challenge','watch','contest','cup','broadcast'].map(key=>text('src/'+key+'.css'))).then(styles=>styles.join('\n')),image('assets/sky.png',93),
  bundle('src/worker.ts'),text('examples/pilot.js'),text('examples/rival.js'),Promise.all(['three','quickjs-emscripten-core','@jitl/quickjs-singlefile-cjs-release-sync'].map(p=>text('node_modules/'+p+'/LICENSE'))),
  bundle('src/effectWorker.ts'),text('package.json')
])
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
const [publication,air,music]=await Promise.all([
  publicSite?safePublicationAssets():readVoices().then(cockpitVoice=>({cockpitVoice})),
  flightAssets(),soundtrackBlocks(publicSite?{staticDirectory:'dist/media/bgm'}:{})
])
const {cockpitVoice}=publication
const refereeBuild=await ruleBuild()
const js=await bundle('src/main.ts',{
  ...await packedCabin(),
  ...(publicSite?{PUBLIC_SITE:'true'}:{}),
  REFEREE_BUILD:JSON.stringify(refereeBuild),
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
const publishedShell=publicSite?shell
  .replace(' · 03 号机库 · {{VERSION}}',' · {{VERSION}}')
  .replace('</head>', '<meta name="description" content="苍穹竞技场：单机三维驾驶、自由飞行、AI 观战与挑战。"></head>')
  .replace('恢复大厅单曲和三首战斗轮播，保留音量','恢复大厅单曲和战斗曲库轮播，保留音量')
  .replace('Work With Sounds / Torsten Nilsson</a> 提供，按', 'Work With Sounds / Torsten Nilsson</a> 提供，Rune Malmberg 录制，来源为 Flygvapenmuseum，按')
  .replace('<p>配乐和本地音频可在大厅右上角的音乐栏管理。</p>', '<p>配乐和本地音频可在大厅右上角的音乐栏管理。</p><p>内置中英文告警由项目用 <a href="https://huggingface.co/hexgrad/Kokoro-82M" target="_blank" rel="noopener noreferrer">Kokoro</a> 与 <a href="https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh" target="_blank" rel="noopener noreferrer">Kokoro 普通话</a> 制作。</p>')
  .replace('<p id="deckNote" role="status" hidden></p>', `<p id="deckNote" role="status" hidden></p>
    <details><summary>配乐署名</summary><p>Scott Buckley：<a href="https://www.scottbuckley.com.au/library/horizons/" target="_blank" rel="noopener noreferrer">Horizons</a>、<a href="https://www.scottbuckley.com.au/library/terminus/" target="_blank" rel="noopener noreferrer">Terminus</a>、<a href="https://www.scottbuckley.com.au/library/simulacra/" target="_blank" rel="noopener noreferrer">Simulacra</a>，<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>。使用作者原档，播放时调节音量。</p>
    <p>OpenGameArt（CC0）：pauliuw · <a href="https://opengameart.org/content/the-field-of-dreams" target="_blank" rel="noopener noreferrer">The Field Of Dreams</a>；Vehicle · <a href="https://opengameart.org/content/col-legno" target="_blank" rel="noopener noreferrer">Col Legno</a>；cynicmusic · <a href="https://opengameart.org/content/battle-theme-a" target="_blank" rel="noopener noreferrer">Battle Theme A</a>；nene · <a href="https://opengameart.org/content/fight-for-better-future-rockmetal" target="_blank" rel="noopener noreferrer">Fight for Better Future</a>。</p></details>`)
  .replace('<p id="mapNote"></p>', '<p id="mapNote"></p><p id="publishedTerrainCredit" style="margin:.65em 0 0;font-size:.875rem;line-height:1.4">维港地形与岸线：香港特别行政区政府地政总署测绘处，经 <a href="https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm" target="_blank" rel="noopener noreferrer">DATA.GOV.HK</a> 发布。<a href="https://data.gov.hk/en/terms-and-conditions" target="_blank" rel="noopener noreferrer">使用条款</a></p>'):shell
const page=stampShell(publishedShell,JSON.parse(pkg).version,webRevision(refereeBuild.commit),[css,launch,music])
const html=page.replace('/*STYLES*/',()=>css).replace('<!--SOUNDTRACK-->',()=>music)
  .replace('/*SCRIPT*/',()=>launch.replace(/<\/script/gi,'<\\/script'))+'\n<!--\n'+licenses.join('\n')+'\n-->'
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',html)
console.log('dist/index.html · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB · standalone')

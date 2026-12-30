import {build} from 'esbuild'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {flightAssets} from '../flight-assets.mjs'
import {raidDefines,raidWorld} from './assets.mjs'
import {raidPhysics} from './physics-plugin.mjs'
import {radioAssets} from './voice.mjs'
import {buildEngine,loadEngine,play,settings} from './train.mjs'
process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const text=file=>readFile(file,'utf8')
const r3=process.argv.includes('--r3'),r2=r3||process.argv.includes('--r2')
const dir=r3?'dist/raid-r3':r2?'dist/raid-r2':'dist/raid'
const tracks=r2?await radioAssets(process.argv.includes('--voices')):{}
const [defs,air,template,style,license]=await Promise.all([raidDefines(),flightAssets(),text('src/raid/index.html'),text('src/raid/style.css'),text('node_modules/three/LICENSE')])
const js=(await build({entryPoints:['src/raid/main.ts'],plugins:[raidPhysics,raidWorld],bundle:true,write:false,format:'iife',target:'es2022',minify:true,
  define:{...defs,R3_EDITION:String(r3),R2_EDITION:String(r2),RADIO_TRACKS:JSON.stringify(tracks),JET_BEDS:JSON.stringify(air),RAVEN_SHEETS:'{}',SKY_CUP:'null'}})).outputFiles[0].text
// Build the three spectator selections with the exact same module graph as
// the trainers. No private footage or local recordings are read at build time.
const engine=await loadEngine(await buildEngine()),reels=[]
const picks=r3?[[7120,2,'ace'],[7147,1,'ace'],[7125,3,'elite']]:r2?[[4613,2,'ace'],[4636,3,'ace'],[4652,2,'elite']]:[[4608,2,'ace'],[4631,3,'ace'],[4672,2,'elite']]
for(const [seed,n,boss] of picks){
  const {config}=await settings(['--seed',String(seed),'--team',String(n),'--boss',boss,'--rules',r3?'R3':r2?'R2':'R1'])
  const {tape}=await play(engine,config,[],true)
  reels.push(tape)
}
const demo='<script type="application/json" id="reels">'+JSON.stringify(reels).replaceAll('<','\\u003c')+'</script>'
const themed=r2?template.replaceAll('围猎折锋','日蚀行动').replace('联合作战　/　01','特别行动　/　02').replace('R1　/　试飞版','R2　/　日蚀行动')
  .replace('<button id="sound">','<button id="mix">音轨</button><button id="sound">'):template
const page=r3?themed.replaceAll('日蚀行动','黑日决战').replace('R2　/','R3　/').replace('特别行动　/　02','特别行动　/　03')
  .replace('<button id="size"></button>','<div class="tabs" id="team"><button id="solo">单机</button><button id="pair">双机</button><button id="size">三机</button></div>'):themed
const css=r2?style+'\n'+await text('src/raid/eclipse.css'):style
const html=page.replace('/*STYLE*/',()=>css).replace('<!--SCRIPT-->',()=>demo+'<script>'+js.replaceAll(/<\/script/gi,'<\\/script')+'</script>\n<!-- Three.js\n'+license+'\n-->')
await mkdir(dir,{recursive:true})
await writeFile(dir+'/index.html',html)
console.log((r2?(r3?'R3':'R2')+' · '+Object.keys(tracks).length+' 段无线电':'R1')+' · '+dir+'/index.html · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB')

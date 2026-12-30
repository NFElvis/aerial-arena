import {build} from 'esbuild'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {flightAssets} from '../flight-assets.mjs'
import {raidDefines,raidWorld} from './assets.mjs'
import {raidPhysics} from './physics-plugin.mjs'
import {buildEngine,loadEngine,play,settings} from './train.mjs'
process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const text=file=>readFile(file,'utf8')
const [defs,air,template,style,license]=await Promise.all([raidDefines(),flightAssets(),text('src/raid/index.html'),text('src/raid/style.css'),text('node_modules/three/LICENSE')])
const js=(await build({entryPoints:['src/raid/main.ts'],plugins:[raidPhysics,raidWorld],bundle:true,write:false,format:'iife',target:'es2022',minify:true,
  define:{...defs,JET_BEDS:JSON.stringify(air),RAVEN_SHEETS:'{}',SKY_CUP:'null'}})).outputFiles[0].text
// Build the three spectator selections with the exact same module graph as
// the trainers. No private footage or local recordings are read at build time.
const engine=await loadEngine(await buildEngine()),reels=[]
for(const [seed,n,boss] of [[4608,2,'ace'],[4631,3,'ace'],[4672,2,'elite']]){
  const {config}=await settings(['--seed',String(seed),'--team',String(n),'--boss',boss])
  const {tape}=await play(engine,config,[],true)
  reels.push(tape)
}
const demo='<script type="application/json" id="reels">'+JSON.stringify(reels).replaceAll('<','\\u003c')+'</script>'
const html=template.replace('/*STYLE*/',()=>style).replace('<!--SCRIPT-->',()=>demo+'<script>'+js.replaceAll(/<\/script/gi,'<\\/script')+'</script>\n<!-- Three.js\n'+license+'\n-->')
await mkdir('dist/raid',{recursive:true})
await writeFile('dist/raid/index.html',html)
console.log('R1 · dist/raid/index.html · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB')

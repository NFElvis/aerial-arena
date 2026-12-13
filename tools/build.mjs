import { readFile,writeFile,mkdir } from 'node:fs/promises'
import { build } from 'esbuild'
import sharp from 'sharp'
import {arenaIds} from '../src/catalog.ts'
const text=path=>readFile(path,'utf8')
const image=async(path,quality)=>'data:image/webp;base64,'+(await sharp(path).webp({quality,effort:5}).toBuffer()).toString('base64')
const bundle=async(entry,define={})=>(await build({
  entryPoints:[entry],bundle:true,write:false,platform:'browser',format:'iife',target:['es2022'],minify:true,
  external:['fs','path','crypto','node:*','module'],define
})).outputFiles[0].text
const [shell,css,cover,sky,worker,example,rival,licenses]=await Promise.all([
  text('index.html'),text('src/style.css'),image('assets/cover.png',93),image('assets/sky.png',93),
  bundle('src/worker.ts'),text('examples/pilot.js'),text('examples/rival.js'),Promise.all(['three','quickjs-emscripten-core','@jitl/quickjs-singlefile-cjs-release-sync'].map(p=>text('node_modules/'+p+'/LICENSE')))
])
const cards={}
for(const map of arenaIds){
  const path=map==='coast'||map==='canyon'?'assets/'+map+'-v11.jpg':'assets/course-'+map+'.jpg'
  cards[map]='data:image/webp;base64,'+(await sharp(path).resize({width:490}).webp({quality:84}).toBuffer()).toString('base64')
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
const js=await bundle('src/main.ts',{TERRAIN_SOURCE:JSON.stringify(terrain),CARD_PHOTOS:JSON.stringify(cards),SKY_SOURCE:JSON.stringify(sky),WORKER_CODE:JSON.stringify(worker),EXAMPLE:JSON.stringify(example),RIVAL:JSON.stringify(rival)})
const html=shell.replace('/*STYLES*/',()=>css.replace('COVER_SOURCE',cover)).replace('/*SCRIPT*/',()=>js.replace(/<\/script/gi,'<\\/script'))+'\n<!--\n'+licenses.join('\n')+'\n-->'
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',html)
console.log('dist/index.html · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB · standalone')

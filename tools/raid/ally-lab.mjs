// node tools/raid/ally-lab.mjs
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
const root=new URL('../../',import.meta.url)
const src=name=>new URL('examples/boss-lab/'+name,root)
const prefix=process.argv.includes('--from-source')?'dist/raid-labs/行岳工作台/':'dist/ally-lab/'
const dist=name=>new URL(prefix+name,root)
const [page,kit,license]=await Promise.all([
  readFile(src('index.html'),'utf8'),
  build({entryPoints:[fileURLToPath(src('preview.js'))],format:'iife',bundle:true,write:false,
    minify:true,platform:'browser',target:'es2022',legalComments:'inline'}),
  readFile(new URL('node_modules/three/LICENSE',root),'utf8')
])
const html=page.replace('/*PREVIEW*/',()=>kit.outputFiles[0].text.replace(/<\/script/ig,'<\\/script'))
if(!html.includes('src="./行岳.js"')||html.includes('/*PREVIEW*/'))throw Error('预览入口不完整')
await mkdir(dist(''),{recursive:true})
await Promise.all([
  writeFile(dist('预览.html'),html),
  copyFile(src('行岳.js'),dist('行岳.js')),
  writeFile(dist('第三方许可.txt'),'Three.js / OrbitControls\n\n'+license)
])
console.log('行岳 · 美术预览 → '+prefix+'预览.html')

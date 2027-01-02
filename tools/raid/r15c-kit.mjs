import {build} from 'esbuild'
import {practiceOpponents} from './c15/opponents.mjs'
import {fleet} from '../../src/fleet.ts'
import {arenas,guns,missiles} from '../../src/catalog.ts'
import {glyph,rows} from '../../src/payload.ts'
import {deployments} from '../../src/raid/rules.ts'
import {raidPhysics} from './physics-plugin.mjs'

export async function kit({save,read,id,notices,guide}){
 const base='tools/raid/c15/',load=k=>read(base+k)
 const bundle=async (name,platform)=> (await build({
   entryPoints:[base+name],format:platform==='node'?'esm':'iife',platform,plugins:[raidPhysics],
   minify:true,bundle:true,write:false,target:'es2022'
 })).outputFiles[0].text
 const catalog={maps:arenas,entries:deployments,fleet,guns,missiles,glyph,modules:rows}
 const starter={default:{entry:'cruise',pilots:['entry.js','entry.js'],kits:['falcon:classic:MMMMSSLB','falcon:classic:MMMMSSLB']},maps:{}}
 const atlas=(await bundle('atlas.mjs','browser')).replaceAll('</script','<\\/script')
 await Promise.all([
   save('tools/raid/opponents.json',JSON.stringify(await practiceOpponents())),
   save('给 AI 的驾驶指南.txt',guide),save('LICENSES.txt',notices.join('\n\n')),
   save('引擎版本.txt','AA-R15C '+id),save('catalog.json',JSON.stringify(catalog,null,2)),
   save('team.json',JSON.stringify(starter,null,2),true),save('entry.js',await load('entry.js'),true),
   save('aa.mjs',await load('aa.mjs')),save('target.js',await load('target.js')),
   save('先读我.md',await load('README.md')),save('terrain.mjs',await bundle('survey.mjs','node')),
   save('航线沙盘.html',(await load('map.html')).replace('/*SOURCE*/',()=>atlas))
 ])
}

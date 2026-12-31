// The raid uses the ordinary preparation panel, parked jet and art.
// Only livery sheets from the public archive are bundled. No Cup pilots.
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {hangarGeometry} from '../hangar-geometry.mjs'
import {ravenArt} from '../../src/paint.ts'
import {ravenSheet} from '../../src/localPaint.ts'
import {fleet,jetIds} from '../../src/fleet.ts'
import sharp from 'sharp'

const read=file=>readFile(new URL('../../'+file,import.meta.url))
const text=async file=>(await read(file)).toString('utf8')
const picture=async source=>'data:image/webp;base64,'+(await sharp(source).webp({quality:96}).toBuffer()).toString('base64')

async function cupArt(){
  const folder='cups/01/art/liveries/'
  const manifest=(await text(folder+'index.csv')).trim().split(/\r?\n/).slice(1)
  if(manifest.length!==13)throw Error('首届涂装清单有变动')
  return Promise.all(manifest.map(async line=>{
    const [seat,name,,half,code,,file,hash]=line.split(',')
    const jet=jetIds.find(j=>fleet[j].code===code)
    if(!jet||!/^[A-J]$/.test(seat)||!/^[A-J]-[a-zA-Z]+-[A-Z]-\d\d\.png$/.test(file))throw Error('首届涂装条目无效')
    const bytes=await read(folder+file)
    if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('首届涂装文件校验失败 '+file)
    const {dominant:{r,g,b}}=await sharp(bytes).stats()
    const id=64+2*(seat.charCodeAt(0)-65)+Number(half==='下半场')
    return {id,jet,name:'苍穹杯 · '+name,ink:'#'+Buffer.from([r,g,b]).toString('hex'),...ravenSheet(bytes,jet,'sheet'),url:await picture(bytes)}
  }))
}

export async function raidHangarDefines(){
  const [html,shape,gear,worker,paints,sheets,notice,styles]=await Promise.all([
    text('index.html'),hangarGeometry(),read('assets/dusk-gear.glb'),
    build({entryPoints:['src/parkedWorker.ts'],bundle:true,write:false,platform:'browser',format:'iife',target:'es2022',minify:true}),
    Promise.all(ravenArt.map(async({id,name},i)=>[id,await picture(await read('assets/liveries/X-09/0'+(i+1)+' · '+name+'.png'))])),
    cupArt(),text('cups/01/art/ORIGINAL-ART-LICENSE.txt'),
    Promise.all(['hangar','envelope','pack','paint','raid/hangar9'].map(style=>text('src/'+style+'.css')))
  ])
  const model=html.match(/<section id="planeLab" hidden>[\s\S]*?<\/section>/)?.[0]
  const tools=(await text('src/panels.css')).match(/\.turntable\{[\s\S]*?#moveReadout\{[^}]*\}/)?.[0]
  if(!model||!tools)throw Error('未能定位模型特写')
  styles.unshift(':where(#lobby,#envelope) button{border:0;border-radius:0;display:inline-flex;align-items:center;justify-content:center;gap:.65em;padding:0;background:none;white-space:nowrap;touch-action:manipulation}'+
    ':where(#lobby,#envelope) button:is(:hover,[aria-pressed=true]){color:inherit;background-color:transparent;border-color:transparent}'+
    ':where(#lobby,#envelope) svg{width:1.38em;height:1.38em;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;flex:none}')
  styles.push(tools.replaceAll('#panel','#raidStudio'))
  const panel=html.match(/<div class="orbitTools"[\s\S]*?<\/main>\s*<dialog id="envelope"[\s\S]*?<\/dialog>/)?.[0]
  const root=html.match(/<main id="lobby">[\s\S]*?<div id="hangarUI" class="chrome">/)?.[0]
  if(!panel||!root)throw Error('未能定位原版战机整备区')
  const glyphs=Array.from(html.matchAll(/<symbol id="(?:pilotLoad|pilotSave|arrow|orbit|recenter|cameraGlyph|dice)" [\s\S]*?<\/symbol>/g),m=>m[0])
  const credits='首届苍穹杯 · 角色形象设计参考 小叶子XIYZ（B 站） · 美术和制作 喵了个猫了个咪了个猫\nhttps://github.com/chen-006/meow-ai-arena\n'+notice
  const ui='<svg width="0" height="0" style="position:absolute" aria-hidden="true">'+glyphs.join('')+'</svg>'+
    root+panel+'<dialog id="raidStudio">'+model.replace(' hidden>','>')+'</dialog><!-- '+credits.replaceAll('--','—')+' -->'
  return {
    RAID_HANGAR:JSON.stringify(ui),RAID_HANGAR_CSS:JSON.stringify(styles.join('\n')),
    HANGAR_OUTLINES:JSON.stringify(shape),PARK_PARTS:JSON.stringify(gear.toString('base64')),
    PARKED_WORKER:JSON.stringify(worker.outputFiles[0].text),
    RAVEN_SHEETS:JSON.stringify(Object.fromEntries(paints)),SKY_CUP:JSON.stringify({pilots:[],sheets})
  }
}

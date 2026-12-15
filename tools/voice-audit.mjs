// Build a standalone, silent browser test. It never loads the game or a
// live audio context. Extract just the instrument readings from real frames.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {build} from 'esbuild'
import {configure} from '../src/catalog.ts'
import {create} from '../src/core.ts'
import {flyTour} from '../src/tour.ts'
import {exhibition} from '../src/exhibition.ts'
import {cockpitIndicators} from '../src/cockpitAlerts.ts'
import {readVoices} from './voice-assets.mjs'
import {flightAssets} from './flight-assets.mjs'

const setup=configure({map:'coast',physics:'realistic',blue:{jet:'falcon'}})
function reading(self,other){
  const s=create(!other,0,setup)
  Object.assign(s.p[0],self)
  if(other)Object.assign(s.p[1],other)
  return cockpitIndicators(s,0)
}
const inputs={
  angle:reading({alpha:.27}),
  altitude:reading({y:72,vy:-7}),
  engine:cockpitIndicators(flyTour('powerLoss',setup).frames[150],0),
  traffic:reading({x:0,z:0},{x:0,z:-185,y:820}),
  'pull-up':cockpitIndicators(flyTour('skim',setup).frames[235],0),
  'over-g':cockpitIndicators(flyTour('bank',setup).frames[102],0),
  locked:cockpitIndicators(exhibition(1237,setup,['ace','hunter'])[680],0),
  incoming:cockpitIndicators(exhibition(1237,setup)[715],0)
}
for(const [cue,lamps] of Object.entries(inputs)){
  if(!lamps[cue])throw Error('Refresh the reference frame for '+cue)
}
const [voices,recording,air,worker]=await Promise.all([
  readVoices(),readFile('assets/archive-music/EDIS-SRP-0197-06.mp3'),flightAssets(),
  build({entryPoints:['src/effectWorker.ts'],bundle:true,write:false,target:'es2022',format:'iife',minify:true})
])
const {outputFiles}=await build({
  entryPoints:['tools/voice-offline.ts'],bundle:true,write:false,target:'es2022',format:'iife',
  define:{JET_BEDS:JSON.stringify(air),EFFECT_WORKER:JSON.stringify(worker.outputFiles[0].text),COCKPIT_VOICE:JSON.stringify(voices),AUDIT_INPUTS:JSON.stringify(inputs),EDIS_41877:JSON.stringify(recording.toString('base64'))}
})
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>座舱语音静音检查</title>'+
  '<style>body{background:#0c1d30;color:#def;font:16px/1.6 system-ui;margin:6vh auto;max-width:680px}pre{line-height:1.8}</style>'+
  '<h1>座舱语音 · 静音检查</h1><p>仅在内存中计算，不连接扬声器或麦克风。</p><pre></pre><strong>检查中</strong>'+
  '<script>'+outputFiles[0].text+'</script></html>'
await mkdir('.cache',{recursive:true})
await writeFile('.cache/voice-audit.html',html)
console.log('.cache/voice-audit.html')
// Optional one-shot loopback server for browsers that cannot open file URLs.
if(process.argv.includes('--serve')){
  const server=createServer((req,res)=>{
    if(req.url!=='/'||req.method!=='GET'){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Connection':'close'})
    res.end(html)
    server.close()
  })
  server.listen(4180,'127.0.0.1',()=>console.log('http://127.0.0.1:4180/'))
  setTimeout(()=>server.close(),120000).unref()
}

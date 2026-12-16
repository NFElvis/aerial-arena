// Build a standalone Chromium audit with no assets, requests, or live audio.
import {mkdir,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
const worker=await build({entryPoints:['src/effectWorker.ts'],bundle:true,write:false,format:'iife',target:'es2022',minify:true})
const audit=await build({entryPoints:['tools/finale-audio-offline.ts'],bundle:true,write:false,format:'iife',target:'es2022',minify:true,
  define:{EFFECT_WORKER:JSON.stringify(worker.outputFiles[0].text)}})
await mkdir('.cache',{recursive:true})
await writeFile('.cache/finale-audio-audit.html','<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><title>终场声场 · 静音检测</title>'+
  '<h1>终场声场 · 静音检测</h1><p>只在内存计算，不接入扬声器。</p><pre></pre><strong>检查中</strong>'+
  '<script>'+audit.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script></html>')
console.log('.cache/finale-audio-audit.html')

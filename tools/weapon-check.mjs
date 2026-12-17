// Optional local QA. Same offline dependency as tools/soundcheck.mjs.
// No live audio device, external media, voice clips, changes to system volume.
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {OfflineAudioContext} from '../.cache/soundcheck/node_modules/node-web-audio-api/index.js'
import {flightAssets} from './flight-assets.mjs'
import {create,clone,step,HZ} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {beginGroup} from '../src/armament.ts'
import {Sound} from '../src/sound.ts'

globalThis.window={}
globalThis.JET_BEDS=await flightAssets()
const rate=44100,steps=HZ*4.5,len=steps*rate/HZ
const folder=new URL('../.cache/weapon-'+(process.argv.includes('--reference')?'before':'current')+'/',import.meta.url)
await mkdir(folder,{recursive:true})
const demos=['stream','cockpit','classic','heavy','pod','laser','twin','comet','boost','cut','stutter','muted']
const take=process.argv.find(x=>x.startsWith('--only='))?.slice(7)
const stream=new Set(['stream','cockpit','boost','cut','stutter','muted'])
const gunCommand=(kind,i)=>{
  if(kind==='heavy')return i===13||i===93||i>158&&i<191
  if(kind==='pod')return [13,78,120,183].includes(i)
  if(kind==='cut'||kind==='muted')return i>=10&&i<160
  if(kind==='twin'||kind==='comet')return false
  return i>=12&&i<=15||i>=50&&i<151||i>=197&&i<229
}
function wav(samples){
  const out=Buffer.alloc(44+len*4)
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8)
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(2,22)
  out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*4,28);out.writeUInt16LE(4,32);out.writeUInt16LE(16,34)
  out.write('data',36);out.writeUInt32LE(len*4,40)
  for(let i=0;i<len;i++)for(const ch of [0,1])out.writeInt16LE(Math.round(samples[ch][i]*32767),44+4*i+ch*2)
  return out
}
const db=energy=>+Math.max(-120,10*Math.log10(energy)).toFixed(1)
function levels(data,from,to){
  let low=0,full=0,hi=0,mid=0,peak=0,count=0
  for(const ch of data){
    let x=0,y=0
    for(let i=Math.round(from*rate);i<Math.round(to*rate);i++){
      const s=ch[i];x+=.034*(s-x);y+=.294*(s-y)
      low+=x*x;hi+=(s-y)**2;mid+=(y-x)**2;full+=s*s;count++
      peak=Math.max(peak,Math.abs(s))
    }
  }
  return {peak:+peak.toFixed(4),db:db(full/count),bottom:db(low/count),body:db(mid/count),air:db(hi/count)}
}
for(const kind of demos){
  if(take&&!take.split(',').includes(kind))continue
  const launch=kind==='twin'||kind==='comet'
  const gun=stream.has(kind)?'stream':launch||kind==='pod'?'classic':kind
  const pack=kind==='twin'?'DD':kind==='comet'?'RR':kind==='pod'?'PPM':'M'
  const s=create(!launch,37,matchSetup(new URLSearchParams({jet:'falcon',pack,gun})))
  const ctx=new OfflineAudioContext(2,len,rate)
  const dev=new Proxy(ctx,{get(o,k){
    if(k==='state')return 'running'
    const v=Reflect.get(o,k,o);return typeof v==='function'?v.bind(o):v
  }})
  const bus=new Sound()
  bus.setVoice('off')
  if(kind!=='boost')bus.setMix('flight',0)
  if(kind==='muted')bus.setMix('events',0)
  bus.connect(dev,ctx.destination)
  const frames=[clone(s)]
  bus.step(s,0,kind==='cockpit',undefined,frames)
  const stops=Array.from({length:steps-1},(_,j)=>ctx.suspend((j+1)/HZ))
  // This optional Node backend registers the native suspend requests
  // asynchronously. Let it drain the queue before its offline clock starts.
  await new Promise(resolve=>setTimeout(resolve,40))
  const rendered=ctx.startRendering()
  for(let i=1;i<steps;i++){
    await stops[i-1]
    step(s,[{fire:gunCommand(kind,i),pod:kind==='pod',boost:kind==='boost',lever:1},{}])
    if(launch&&i===22)beginGroup(s,0)
    frames.push(clone(s))
    if(i===steps-16||kind==='cut'&&i===63)bus.mute()
    else if(i<steps-16&&(kind!=='cut'||i<63)&&(kind!=='stutter'||i%5===0))
      bus.step(s,0,kind==='cockpit',undefined,frames)
    await ctx.resume()
  }
  const mix=await rendered,data=[mix.getChannelData(0),mix.getChannelData(1)]
  const all=levels(data,0,len/rate),tail=levels(data,4.45,4.5)
  assert.ok(all.peak<.98&&tail.peak<.0003,kind+' peak or tail '+JSON.stringify({all,tail}))
  if(kind==='muted')assert.equal(all.peak,0)
  else assert.ok(all.peak>.04,kind)
  if(kind==='cut')assert.ok(levels(data,1.14,4.5).peak<.0001)
  const mid=levels(data,1.36,1.94)
  console.log(kind,JSON.stringify({all,mid}))
  if(kind!=='muted')await writeFile(new URL(kind+'.wav',folder),wav(data))
}

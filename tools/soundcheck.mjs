// Optional local QA only. The game itself uses the browser's Web Audio API.
// npm install --prefix .cache/soundcheck --no-save --ignore-scripts node-web-audio-api@2.3.0
// node tools/soundcheck.mjs
import {mkdir,writeFile} from 'node:fs/promises'
import {flightAssets} from './flight-assets.mjs'
import {OfflineAudioContext} from '../.cache/soundcheck/node_modules/node-web-audio-api/index.js'
import {Sound} from '../src/sound.ts'
import {create,step,HZ} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {fromLink} from '../src/catalog.ts'
import {exhibition} from '../src/exhibition.ts'

globalThis.JET_BEDS=await flightAssets()
const rate=44100,seconds=12,length=seconds*rate
const context=new OfflineAudioContext(2,length,rate)
// While the offline clock is stopped at each frame, present it to the game
// as an active playback device. No system audio or microphone is accessed.
const device=new Proxy(context,{get(ctx,key){
  if(key==='state')return 'running'
  const prop=Reflect.get(ctx,key,ctx)
  return typeof prop==='function'?prop.bind(ctx):prop
}})
globalThis.window={}
let seed=1985
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const audio=new Sound()
audio.connect(device,context.destination)
const flight=create(true,1237,{physics:'realistic'})
flight.p[0].speed=1000/3.6
flight.p[0].lever=flight.p[0].throttle=1
trimStart(flight.p[0])
const frames=exhibition(1237,fromLink(new URLSearchParams('gun=stream&missile=nova&red_gun=classic&red_missile=swift')))
const schedule=i=>{
  if(i<7*HZ){
    step(flight,[{lever:i<5.4*HZ?1:-1,boost:i>=1*HZ&&i<5.4*HZ,up:i>1.5*HZ&&i<2.3*HZ?.38:0},{}])
    audio.step(flight,0,i>=3*HZ&&i<5*HZ)
  }else if(i===7*HZ||i===Math.ceil(11.83*HZ))audio.mute()
  else if(i>7.2*HZ&&i<11.83*HZ)audio.step(frames[870+i-7*HZ],0,false)
}
schedule(0)
const pauses=Array.from({length:seconds*HZ-1},(_,i)=>context.suspend((i+1)/HZ))
const result=context.startRendering()
for(let i=1;i<seconds*HZ;i++){
  await pauses[i-1]
  schedule(i)
  await context.resume()
}
const stereo=await result
const channels=[stereo.getChannelData(0),stereo.getChannelData(1)]
const wav=Buffer.alloc(44+length*4)
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22)
wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*4,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34)
wav.write('data',36);wav.writeUInt32LE(length*4,40)
let peak=0,energy=0
const rms=[]
for(let i=0;i<length;i++){
  for(const [j,ch] of channels.entries()){
    const sample=ch[i]
    if(!Number.isFinite(sample)||Math.abs(sample)>=1)throw Error('Audio exceeds headroom at '+i)
    peak=Math.max(peak,Math.abs(sample))
    energy+=sample**2
    wav.writeInt16LE(Math.round(sample*32767),44+i*4+j*2)
  }
  if((i+1)%rate===0){rms.push(+Math.sqrt(energy/(rate*2)).toFixed(4));energy=0}
}
if(peak<.01||rms.some(x=>x===0))throw Error('Missing audio')
await mkdir(new URL('../.cache/',import.meta.url),{recursive:true})
await writeFile(new URL('../.cache/soundcheck.wav',import.meta.url),wav)
console.log({seconds,peak,rms})

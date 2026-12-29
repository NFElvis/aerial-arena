// Offline only. Reuse the dependency installed for tools/soundcheck.mjs:
// npm install --prefix .cache/soundcheck --no-save --ignore-scripts node-web-audio-api@2.3.0
// node tools/e7-soundcheck.mjs
// WEB_AUDIO_MODULE may instead name an existing absolute path to index.js.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {HZ,clone,create} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {playPrimary} from '../src/e6/armament.ts'
import {runs} from '../src/e6/weapons.ts'
import {Sound} from '../src/sound.ts'
import {flightAssets} from './flight-assets.mjs'

const modulePath=process.env.WEB_AUDIO_MODULE?pathToFileURL(process.env.WEB_AUDIO_MODULE):
  new URL('../.cache/soundcheck/node_modules/node-web-audio-api/index.js',import.meta.url)
const {OfflineAudioContext}=await import(modulePath.href)
globalThis.window={}
globalThis.JET_BEDS=await flightAssets()
const folder=new URL('../.cache/e7-audio/',import.meta.url)
await mkdir(folder,{recursive:true})
const rate=44100
function wav(data){
  const n=data[0].length,out=Buffer.alloc(44+4*n)
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8)
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(2,22)
  out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*4,28);out.writeUInt16LE(4,32);out.writeUInt16LE(16,34)
  out.write('data',36);out.writeUInt32LE(n*4,40)
  for(let i=0;i<n;i++)for(const ch of [0,1])out.writeInt16LE(Math.round(data[ch][i]*32767),44+4*i+ch*2)
  return out
}

const db=v=>+Math.max(-120,10*Math.log10(v)).toFixed(2)
function levels(data,from=0,to=data[0].length/rate){
  let peak=0,full=0,diff=0,low=0,high=0,steps=0
  for(const ch of data){
    let bass=0,soft=0,last=0
    for(let i=Math.round(from*rate);i<Math.round(to*rate);i++){
      const x=ch[i]
      peak=Math.max(peak,Math.abs(x));full+=x*x
      bass+=.035*(x-bass);low+=bass*bass
      soft+=.405*(x-soft);high+=(x-soft)**2
      if(i>Math.round(from*rate))diff=Math.max(diff,Math.abs(x-last))
      last=x;steps++
    }
  }
  return {peak:+peak.toFixed(4),rmsDb:db(full/steps),lowDb:db(low/steps),highDb:db(high/steps),maxStep:+diff.toFixed(4)}
}

// Authored isolated Foley timeline, not a scored game. Use the real gun
// actuator for shot cadence. Missiles and hits are stand-in snapshots at
// marked times, fed through the SAME mixer, event limiters and filter.
const scenes=[
  ['01-流光','stream',4],['02-猎隼','classic',3],['03-雷鸣','heavy',4],
  ['04-双岚','pod',3],['05-星弦','laser',4],['06-六种导弹','missiles',9],
  ['07-命中对手','outgoing',4],['08-座舱受击','incoming',4],
  ['09-流光联动双岚','duplex',4],['10-座舱交火','cockpit',4],
  [null,'stutter',3],[null,'muted',3],[null,'cut',3],[null,'fader',3]
]
const rails=['standard','swift','horizon','nova','twin','comet']
const parts=['port','starboard','tail','engine','hull']
function fixture(kind,gun,s,i){
  const [a,b]=s.p
  s.tick=i;s.contacts=[];s.projectiles=[]
  for(const key of ['podCd','cd','overheat','reload'])if(a[key])a[key]--
  a.heat=Math.max(0,a.heat-(a.overheat?1.1:.68))
  a.flash=0
  if(kind==='missiles'){
    for(const [index,card] of rails.entries()){
      const born=14+index*82,age=i-born
      if(age<0||age>runs[card].ignition+4)continue
      for(let j=0;j<(card==='twin'?2:1);j++){
        s.projectiles.push({kind:'chaser',born,id:born*32+j+1,owner:0,card,lane:(index+j)%2,beat:j+1,
          engineOn:age>=runs[card].ignition,x:0,y:1000,z:0,dx:0,dy:0,dz:-1})
      }
    }
    return
  }
  const practice=kind==='incoming'||kind==='outgoing'
  const fire=!practice&&(kind==='heavy'?[14,68,133].includes(i):
    kind==='pod'?[16,64,105].includes(i):
    kind==='cut'||kind==='fader'?i>=12&&i<=95:
    i>=12&&i<=18||i>=43&&i<103||i>=133&&i<Math.min(175,kind==='classic'?150:175))
  if(kind==='pod'){
    // Exercise the linked wing mounts while the main is unavailable.
    a.reload=5
  }
  if(gun==='laser'&&fire){
    const hit=i>69&&i<103
    a.laserBeam={x:0,y:0,z:0,hit};a.flash=1;a.shots++;a.heat+=1.1
    if(hit&&i%2===0)strike(0,4,false,1)
  }else if(gun==='laser')delete a.laserBeam
  else playPrimary(s,0,{fire})
  function strike(owner,zone,heavy=false,power=2){
    const p=s.p[owner],q=s.p[1-owner]
    if(heavy)p.rocketHits++
    else p.hits++
    q.life-=power
    s.contacts.push({id:i*32+owner*16,owner,kind:heavy?'chaser':'bolt',part:parts[zone],
      power,side:zone===0?-1:zone===1?1:0,...(heavy?{card:'standard'}:{gun:p.gun})})
  }
  if(practice){
    const owner=kind==='incoming'?1:0
    if(i===14||i===44)strike(owner,i===14?0:1)
    if(i>=76&&i<=104&&i%2===0)strike(owner,i%5)
    if(i===137)strike(owner,2)
    if(i===172)strike(owner,3,true,40)
  }
  if(kind==='duplex'||kind==='cockpit'){
    if(i>=55&&i<=102&&i%2===0)strike(0,i%5)
    if(i>=64&&i<=93&&i%3===0)strike(1,i%5)
    if(i===144)strike(1,0,true,41)
  }
}
async function render(kind,seconds){
  const linked=['duplex','cockpit','pod'].includes(kind)
  const gun=['laser','heavy','classic'].includes(kind)?kind:'stream'
  const s=create(false,37,matchSetup(new URLSearchParams({jet:'falcon',gun,pack:linked?'PPMMSSSS':'MMMMSSLB'})))
  for(const p of s.p)p.flightModel='E7'
  const ctx=new OfflineAudioContext(2,rate*seconds,rate)
  const proxy=new Proxy(ctx,{get(o,k){
    if(k==='state')return 'running'
    const v=Reflect.get(o,k,o);return typeof v==='function'?v.bind(o):v
  }})
  const mixer=new Sound(),history=[clone(s)]
  const inside=kind==='cockpit'||kind==='incoming'
  mixer.setVoice('off');mixer.setMix('alerts',0)
  if(kind!=='cockpit')mixer.setMix('flight',0)
  if(kind==='muted')mixer.setMix('events',0)
  mixer.connect(proxy,ctx.destination)
  mixer.step(s,0,inside,undefined,history)
  const steps=seconds*HZ
  const stops=Array.from({length:steps-1},(_,j)=>ctx.suspend((j+1)/HZ))
  // Queue native suspend requests before rendering the offline buffer.
  await new Promise(resolve=>setTimeout(resolve,50))
  const rendered=ctx.startRendering()
  for(let i=1;i<steps;i++){
    await stops[i-1]
    fixture(kind,gun,s,i)
    history.push(clone(s))
    if(kind==='fader'&&i===58)mixer.setMix('events',0)
    if(i===steps-17||kind==='cut'&&i===58)mixer.mute()
    else if(i<steps-17&&(kind!=='cut'||i<58)&&(kind!=='stutter'||i%5===0))
      mixer.step(s,0,inside,undefined,history)
    await ctx.resume()
  }
  const buffer=await rendered
  // Preserve the samples after the native offline buffer is collected.
  return [buffer.getChannelData(0).slice(),buffer.getChannelData(1).slice()]
}

const review=[],clips=[]
let time=0
for(const [name,kind,seconds] of scenes){
  const pcm=await render(kind,seconds)
  const stats=levels(pcm),tail=levels(pcm,seconds-.05,seconds)
  console.log(kind,JSON.stringify(stats))
  assert.ok(stats.peak<.89&&stats.maxStep<.32&&tail.peak<.0004,kind+' peak, transient or tail')
  if(kind==='muted')assert.equal(stats.peak,0)
  else assert.ok(stats.peak>.04&&stats.highDb<stats.rmsDb-5,kind+' dynamics')
  if(kind==='cut'||kind==='fader')assert.ok(levels(pcm,1.12,seconds).peak<.0001)
  if(kind==='stream'){
    const body=levels(pcm,.98,1.54)
    assert.ok(body.rmsDb> -29&&body.rmsDb< -15)
    assert.ok(body.lowDb>body.highDb+8)
  }
  if(name){
    await writeFile(new URL(name+'.wav',folder),wav(pcm))
    clips.push(pcm)
  }
  review.push({name,kind,seconds,start:name?time:null,...stats})
  if(name)time+=seconds
}
const joined=[0,1].map(ch=>{
  const out=new Float32Array(time*rate)
  let pos=0
  for(const pair of clips){out.set(pair[ch],pos);pos+=pair[ch].length}
  return out
})
await writeFile(new URL('00-武器与命中试听.wav',folder),wav(joined))
await writeFile(new URL('levels.json',folder),JSON.stringify({rate,seconds:time,review},null,2)+'\n','utf8')
console.log('Offline weapons mix verified, '+time+' s')

// node tests/raid/r7-mix.mjs [seed] [team size] [start tick]
// A continuous 18-second cut of a real run at 60 Hz. Capture the web
// game's own mix, never system audio. Do not edit or splice the events.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'
import {flightAssets} from '../../tools/flight-assets.mjs'
import {calls} from '../../src/raid/channel.ts'
import {passBy} from '../../src/raid/passAudio.ts'

const [seed='46343',team='2',manual]=process.argv.slice(2)
const {config}=await settings(['--rules','R7','--team',team,'--seed',seed,'--boss','ace'])
const engine=await loadEngine(await buildEngine())
const s=engine.createRaid(config),rec=new engine.Recorder(config),ear=s.p[1]
let best=-1,at=0
const moments=[]
while(!s.winner){
  engine.stepRaid(s)
  rec.append(s)
  if(!ear.life)continue
  for(const q of s.projectiles)if(q.special==='lance'&&q.born<s.tick){
    const edge=passBy(ear,q,q.dx*q.pace,q.dy*q.pace,q.dz*q.pace)
    if(edge&&edge.gain>best){at=s.tick;best=edge.gain}
  }
  if(s.radio?.since===s.tick)moments.push([s.tick,s.radio.cue])
  if(s.p[0].vent&&s.contacts.some(h=>h.owner===1&&h.target===0&&h.power&&['hull','engine'].includes(h.part)))
    moments.push([s.tick,'counter'])
}
const tape=rec.finish(s)
const frames=18*60
if(!manual)assert.ok(at,'未遇到从长机身边掠过的贯星，请换开局或手动指定起始步数')
// Include the normal three-second outro when the kill is inside the cut.
const offset=manual?Number(manual):Math.max(0,Math.min(tape.ticks+180-frames,at-660))
assert.ok(Number.isInteger(offset)&&offset>=0&&offset<tape.ticks)
const folder=process.env.SCORE_DIR??'.cache/sound7'
await mkdir(folder,{recursive:true})
const clips=async k=>(await readFile('assets/raid/ember/'+k+'.mp3')).toString('base64')
const radio={}
for(const k of Object.keys(calls).filter(k=>k.startsWith('ash')))radio[k]=await clips(k)
const music=await Promise.all(['approach','pursuit','duel'].map(clips))
const code=(await build({
  stdin:{loader:'ts',resolveDir:process.cwd(),contents:[
    "export {RaidSound} from './src/raid/audio.ts'",
    "export {Projection} from './src/raid/tape.ts'",
    "export {chase} from './src/chase.ts'",
    "export {PerspectiveCamera} from 'three'"
  ].join('\n')},
  plugins:[raidPhysics],bundle:true,write:false,format:'iife',globalName:'mix',minify:true,
  define:{R6_EDITION:'true',R7_EDITION:'true',EMBER_TRACKS:JSON.stringify(music),
    RADIO_TRACKS:JSON.stringify(radio),JET_BEDS:JSON.stringify(await flightAssets())}
})).outputFiles[0].text
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking']})
try{
  const page=await browser.newPage(),errors=[],rate=44100
  page.on('pageerror',e=>errors.push(e.message))
  await page.addScriptTag({content:code})
  const result=await page.evaluate(async({tape,offset,frames,rate})=>{
    const film=new mix.Projection(tape)
    film.index()
    const s=film.seek(offset),camera=new mix.PerspectiveCamera(57,16/9,.35,48000)
    const c=new OfflineAudioContext(2,frames*rate/60,rate)
    window.AudioContext=class{constructor(){return c}}
    const sound=new mix.RaidSound()
    sound.wake();sound.prime()
    await sound.score.ember.decoded()
    for(let i=0;i<200&&sound.voices!==13;i++)await new Promise(r=>setTimeout(r,10))
    const cracks=[],old=sound.crack.bind(sound)
    sound.crack=(id,gain,pan,close)=>{
      cracks.push([s.tick,+gain.toFixed(3),+pan.toFixed(3)])
      old(id,gain,pan,close)
    }
    const step=()=>{
      if(!film.next())return
      mix.chase(camera,s.p[1],s.tick/60,1,false,false)
      sound.play(s,1,camera.quaternion)
    }
    step()
    await Promise.resolve()
    for(let i=1;i<frames;i++)c.suspend(i/60).then(async()=>{
      try{step();await Promise.resolve()}finally{await c.resume()}
    })
    const render=await c.startRendering(),a=render.getChannelData(0),b=render.getChannelData(1)
    const pcm=new Int16Array(a.length*2)
    let peak=0,rms=0,delta=0
    for(let i=0;i<a.length;i++){
      const fade=Math.min(1,i/(rate*.045),(a.length-1-i)/(rate*.45))
      peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]))
      rms+=a[i]*a[i]+b[i]*b[i];delta+=(a[i]-b[i])**2
      pcm[i*2]=Math.round(a[i]*fade*32767);pcm[i*2+1]=Math.round(b[i]*fade*32767)
    }
    window.data=new Uint8Array(pcm.buffer)
    return {voices:sound.voices,cracks,peak,rms:Math.sqrt(rms/pcm.length),stereo:Math.sqrt(delta/a.length),
      length:window.data.length,lastTick:s.tick}
  },{tape,offset,frames,rate})
  const report={seed:config.seed,team:config.team.length,offset,
    startSeconds:+(offset/60).toFixed(3),endSeconds:+((offset+frames)/60).toFixed(3),
    moments:moments.filter(([tick])=>tick>offset&&tick<=offset+frames),...result}
  console.log({...report,moments:report.moments.filter(([tick,k],i,all)=>k!=='counter'||all[i-1]?.[1]!==k)})
  assert.deepEqual(errors,[])
  assert.equal(result.voices,13)
  assert.equal(result.lastTick,Math.min(tape.ticks,offset+frames))
  assert.ok(result.peak<1&&result.rms>.015&&result.stereo>.003)
  if(!manual)assert.ok(result.cracks.length>0)
  const bytes=Buffer.alloc(44+result.length)
  bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8)
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22)
  bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*4,28);bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34)
  bytes.write('data',36);bytes.writeUInt32LE(result.length,40)
  for(let i=0;i<result.length;i+=524288){
    const str=await page.evaluate(i=>{
      let raw=''
      for(let j=i;j<i+524288;j+=8192)raw+=String.fromCharCode(...window.data.subarray(j,j+8192))
      return btoa(raw)
    },i)
    Buffer.from(str,'base64').copy(bytes,44+i)
  }
  const file=folder+'/mix-'+seed+'-'+team
  await writeFile(file+'.wav',bytes)
  await writeFile(file+'.raid.json',JSON.stringify(tape))
  await writeFile(file+'.json',JSON.stringify(report,null,2))
}finally{await browser.close()}

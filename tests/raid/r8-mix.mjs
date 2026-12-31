// node tests/raid/r8-mix.mjs [seed=52915] [team=2] [start tick|auto] [seat|all] [seconds=18]
//   --list    show actual shot times, no render
//   --dry     intentionally remove only the dedicated R8 weapon samples
// Set SCORE_DIR, CHROME and PLAYWRIGHT as for the R7 audio test.
// Output is a single unedited take per seat, with short safety fades at
// the file boundaries. Render the real events, never the system output.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'
import {flightAssets} from '../../tools/flight-assets.mjs'
import {loadEmber8,fxNames} from '../../tools/raid/ember8.mjs'
import {Salvos} from '../../src/raid/weaponField.ts'

const args=process.argv.slice(2),dry=args.includes('--dry')
const [seed='52915',team='2',start='auto',focus='1',length='18']=args.filter(a=>!a.startsWith('--'))
const {config}=await settings(['--rules','R8','--team',team,'--seed',seed,'--boss','ace'])
const engine=await loadEngine(await buildEngine())
const s=engine.createRaid(config),rec=new engine.Recorder(config)
const frames=Math.round(Number(length)*60),rate=44100
const seats=focus==='all'?s.p.map((_,i)=>i):[Number(focus)]
assert.ok(seats.every(n=>Number.isInteger(n)&&s.p[n]),'指定座位无效，0 为余烬，1 为长机，2、3 为僚机')
assert.ok(Number.isInteger(frames)&&frames>=60&&frames<=14400,'片段长度应为 1 至 240 秒')
const track=new Salvos(),events=[],expected=[]
while(!s.winner){
  engine.stepRaid(s)
  rec.append(s)
  if(s.radio?.since===s.tick)events.push({tick:s.tick,voice:s.radio.cue})
  // Cross-check independent authoritative sim events with the per-seat
  // audio ledger. A silent controller and a missing renderer are distinct.
  for(const e of s.events){
    const key=e.type==='launch'&&e.weapon==='lance'?'rail':
      e.type==='warning'&&e.weapon==='lance'?'charge':
      e.type==='launch'&&['frost','salvo'].includes(e.weapon)?e.weapon:
      e.type==='maneuver'&&e.detail==='眼镜蛇反咬'?'cobra':undefined
    if(key)expected.push({tick:s.tick,key,detail:e.detail})
  }
  if(s.contacts.some(h=>h.airburst))expected.push({tick:s.tick,key:'fence',detail:'断层起爆'})
  for(const cue of track.collect(s,focus==='all'?1:seats[0]))if(fxNames.includes(cue.key)){
    const actual=expected.findLast(e=>e.tick===s.tick&&e.key===cue.key)
    const detail=actual?.detail??(cue.key==='cobra'?s.events.find(e=>e.type==='maneuver')?.detail:undefined)
    events.push({tick:s.tick,key:cue.key,detail,target:cue.target,weight:+cue.weight.toFixed(3)})
  }
}
const tape=rec.finish(s)
if(args.includes('--list')){
  console.log({seed,team,ticks:s.tick,events})
  process.exit(0)
}
const at=events.filter(e=>e.key==='crack').sort((a,b)=>b.weight-a.weight)[0]?.tick??
  events.find(e=>e.key==='rail'||e.key==='frost'||e.key==='salvo')?.tick??0
const offset=start==='auto'?Math.max(0,Math.min(tape.ticks+180-frames,at-Math.round(frames*.52))):Number(start)
assert.ok(Number.isInteger(offset)&&offset>=0&&offset<tape.ticks,'起始步数超出录像')
const folder=process.env.SCORE_DIR??'.cache/sound8'
await mkdir(folder,{recursive:true})
const {voices,fx,music}=await loadEmber8()
const files=dry?{}:fx
const code=(await build({
  stdin:{loader:'ts',resolveDir:process.cwd(),contents:[
    "export {RaidSound} from './src/raid/audio.ts'",
    "export {Projection} from './src/raid/tape.ts'",
    "export {chase} from './src/chase.ts'",
    "export {PerspectiveCamera} from 'three'"
  ].join('\n')},
  plugins:[raidPhysics],bundle:true,write:false,format:'iife',globalName:'mix',minify:true,
  define:{R6_EDITION:'true',R7_EDITION:'true',R8_EDITION:'true',R8_FX:JSON.stringify(files),
    EMBER_TRACKS:JSON.stringify(music),RADIO_TRACKS:JSON.stringify(voices),JET_BEDS:JSON.stringify(await flightAssets())}
})).outputFiles[0].text
const stem=folder+'/mix-'+seed+'-'+team+'-'+offset+(dry?'-dry':'')
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking']})
try{
  for(const seat of seats){
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addScriptTag({content:code})
    const result=await page.evaluate(async({tape,offset,frames,rate,seat,count})=>{
      const film=new mix.Projection(tape)
      film.index()
      const s=film.seek(offset),camera=new mix.PerspectiveCamera(57,16/9,.35,48000)
      const c=new OfflineAudioContext(2,frames*rate/60,rate)
      window.AudioContext=class{constructor(){return c}}
      const sound=new mix.RaidSound()
      sound.wake();sound.prime()
      const field=sound.weapons
      await Promise.all([sound.score.ember.decoded(),field.ready])
      for(let i=0;i<300&&sound.voices!==count;i++)await new Promise(r=>setTimeout(r,10))
      const calls=[],bus=[],round=x=>+x.toFixed(4)
      field.audit=q=>calls.push({...q,pan:round(q.pan),weight:round(q.weight),delay:round(q.delay),distance:round(q.distance)})
      // A parallel analyser is only a meter. It is never mixed back into
      // the audible signal. Measurements include the procedural backups.
      const meter=c.createAnalyser(),scratch=new Float32Array(1024)
      meter.fftSize=scratch.length
      field.bus.connect(meter)
      const step=()=>{
        meter.getFloatTimeDomainData(scratch)
        let sum=0
        for(const v of scratch)sum+=v*v
        bus.push(Math.sqrt(sum/scratch.length))
        if(!film.next())return
        mix.chase(camera,s.p[seat],s.tick/60,1,false,false)
        sound.play(s,seat,camera.quaternion)
      }
      step()
      await Promise.resolve()
      for(let i=1;i<frames;i++)c.suspend(i/60).then(async()=>{
        try{step();await Promise.resolve()}finally{await c.resume()}
      })
      const rendered=await c.startRendering(),a=rendered.getChannelData(0),b=rendered.getChannelData(1)
      const pcm=new Int16Array(a.length*2)
      let peak=0,rms=0,delta=0,nearPeak=0
      for(let i=0;i<a.length;i++){
        const fade=Math.min(1,i/(rate*.045),(a.length-1-i)/(rate*.32))
        const v=Math.max(Math.abs(a[i]),Math.abs(b[i]))
        peak=Math.max(peak,v)
        if(v>.9)nearPeak++
        rms+=a[i]*a[i]+b[i]*b[i];delta+=(a[i]-b[i])**2
        pcm[i*2]=Math.round(a[i]*fade*32767);pcm[i*2+1]=Math.round(b[i]*fade*32767)
      }
      for(const q of calls){
        const index=q.tick-offset+Math.floor(q.delay*60)
        q.busRms=round(Math.max(0,...bus.slice(index,index+24)))
      }
      window.data=new Uint8Array(pcm.buffer)
      return {seat,voices:sound.voices,loaded:[...field.loaded.keys()].sort(),peak,rms:Math.sqrt(rms/pcm.length),
        stereo:Math.sqrt(delta/a.length),nearPeak,length:window.data.length,lastTick:s.tick,calls}
    },{tape,offset,frames,rate,seat,count:Object.keys(voices).length})
    const report={seed:config.seed,team:config.team.length,offset,frames,
      startSeconds:+(offset/60).toFixed(3),endSeconds:+((offset+frames)/60).toFixed(3),
      expected:expected.filter(e=>e.tick>offset&&e.tick<=offset+frames),
      events:events.filter(e=>e.tick>offset&&e.tick<=offset+frames),...result}
    const highlights=result.calls.filter(q=>fxNames.includes(q.key))
    console.log({seed,seat,offset,startSeconds:report.startSeconds,endSeconds:report.endSeconds,
      voices:result.voices,loaded:result.loaded,peak:result.peak,rms:result.rms,stereo:result.stereo,nearPeak:result.nearPeak,
      cues:highlights.map(e=>[e.tick,e.key,e.pan,e.sample?'sample':'dry',e.busRms])})
    assert.deepEqual(errors,[])
    assert.equal(result.voices,Object.keys(voices).length)
    assert.deepEqual(result.loaded,Object.keys(files).sort())
    assert.equal(result.lastTick,Math.min(tape.ticks,offset+frames))
    assert.ok(result.peak<.95&&result.rms>.005)
    for(const e of report.expected){
      const matches=highlights.filter(q=>q.key===e.key&&q.tick===e.tick)
      assert.equal(matches.length,1,'音效遗漏或重复 '+e.detail+' '+e.tick+' 机位 '+seat)
      assert.equal(matches[0].sample,!!files[e.key])
    }
    for(const q of highlights)if(q.tick+q.delay*60+24<offset+frames)
      assert.ok(q.busRms>.002,'武器总线无输出 '+q.key+' '+q.tick)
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
    const file=stem+'-seat'+seat
    await writeFile(file+'.wav',bytes)
    await writeFile(file+'.json',JSON.stringify(report,null,2))
    await page.close()
  }
  await writeFile(stem+'.raid.json',JSON.stringify(tape))
}finally{await browser.close()}

// Export an audition with the real Web Audio buses and clips. No device
// audio, no background ambience. The three excerpts share a fixed timeline.
import {createRequire} from 'node:module'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {calls} from '../../src/raid/channel.ts'
const out=process.env.SCORE_DIR??'.cache/sound6'
await mkdir(out,{recursive:true})
const require=createRequire(import.meta.url)
const read=async k=>(await readFile('assets/raid/ember/'+k+'.mp3')).toString('base64')
const music=await Promise.all(['approach','pursuit','duel'].map(read)),speech={}
for(const key of Object.keys(calls).filter(k=>k.startsWith('ash')))speech[key]=await read(key)
const code=(await build({entryPoints:['src/raid/emberScore.ts'],bundle:true,format:'iife',globalName:'cast',write:false,
  define:{EMBER_TRACKS:JSON.stringify(music)}})).outputFiles[0].text
const browser=await require(process.env.PLAYWRIGHT??'playwright').chromium.launch({executablePath:process.env.CHROME,
  headless:true,args:['--mute-audio','--disable-background-networking']})
try{
  const p=await browser.newPage(),rate=44100,seconds=55,errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addScriptTag({content:code})
  const res=await p.evaluate(async({rate,seconds,speech})=>{
    const c=new OfflineAudioContext(2,seconds*rate,rate)
    const voices=new Map()
    for(const [key,b] of Object.entries(speech))voices.set(key,await c.decodeAudioData(Uint8Array.from(atob(b),x=>x.charCodeAt(0)).buffer))
    const master=c.createGain(),limiter=c.createDynamicsCompressor()
    master.gain.value=.59;limiter.threshold.value=-15;limiter.ratio.value=6
    master.connect(limiter).connect(c.destination)
    const score=new cast.EmberScore(c,master,voices)
    await score.decoded()
    const s={phase:{index:0,since:0},tick:0,radio:undefined}
    const events=new Map([[.5,'ashOpen'],[5,'ashPack'],[11,'ashCut'],[17.5,'ashTail'],[21.5,'ashFinal'],
      [27.5,'ashLine'],[35,'ashMiss'],[41,'ashAgain'],[51.5,'ashWin']])
    score.tick(s,true,true,false)
    const wait=()=>new Promise(r=>setTimeout(r,5))
    for(let j=0;j<300&&score.playing!==0;j++)await wait()
    const stages=[]
    for(let i=1;i<seconds*4;i++){
      const t=i/4
      c.suspend(t).then(async()=>{
        s.tick=Math.round(t*60)
        if(t===10)s.phase={index:1,since:600-360}
        if(t===21)s.phase={index:2,since:1260}
        if(events.has(t))s.radio={cue:events.get(t),since:s.tick}
        if(t===52)s.winner='boss'
        score.tick(s,true,true,false)
        await Promise.resolve()
        if(t===1||t===12||t===24)stages.push(score.playing)
        await c.resume()
      })
    }
    const data=await c.startRendering()
    const a=data.getChannelData(0),b=data.getChannelData(1),words=new Int16Array(a.length*2)
    let peak=0,rms=0
    for(let i=0;i<a.length;i++){
      peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]));rms+=a[i]**2+b[i]**2
      words[2*i]=Math.round(32767*a[i]);words[2*i+1]=Math.round(32767*b[i])
    }
    window.data=new Uint8Array(words.buffer)
    return {count:voices.size,stages,length:window.data.length,peak,rms:Math.sqrt(rms/words.length)}
  },{rate,seconds,speech})
  console.log(res)
  assert.deepEqual(errors,[])
  assert.deepEqual(res.stages,[0,1,2]);assert.equal(res.count,13)
  assert.ok(res.peak<1&&res.rms>.015)
  const buf=Buffer.alloc(44+res.length)
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8)
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(2,22)
  buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*4,28);buf.writeUInt16LE(4,32);buf.writeUInt16LE(16,34)
  buf.write('data',36);buf.writeUInt32LE(res.length,40)
  for(let i=0;i<res.length;i+=524288){
    const str=await p.evaluate(i=>{
      let raw=''
      for(let j=i;j<i+524288;j+=8192)raw+=String.fromCharCode(...window.data.subarray(j,j+8192))
      return btoa(raw)
    },i)
    Buffer.from(str,'base64').copy(buf,44+i)
  }
  await writeFile(out+'/showcase.wav',buf)
}finally{await browser.close()}

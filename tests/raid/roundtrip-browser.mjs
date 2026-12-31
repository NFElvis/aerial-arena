// Re-record an existing input stream in the browser and play that recording
// offline. Never accept an invalid source or regenerate a result from the
// original seed alone. The raw player inputs and signature must survive.
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {createRequire} from 'node:module'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {basename,join} from 'node:path'
import assert from 'node:assert/strict'
const engine=await buildEngine(),offline=await loadEngine(engine)
const out=process.env.RAID_CHECKED
if(out)await mkdir(out,{recursive:true})
const files=process.argv.slice(2)
const sources=files.length?await Promise.all(files.map(async path=>({
  name:basename(path),tape:JSON.parse(await readFile(path,'utf8'))
}))):JSON.parse((await readFile(process.env.RAID_HTML??'dist/raid-r7/index.html','utf8')).match(/id="reels">([^<]+)/)[1])
  .map(tape=>({tape,name:tape.config.seed+'.raid.json'}))
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking','--no-first-run']})
try{
  const page=await browser.newPage()
  await page.evaluate(async js=>{
    const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}))
    window.game=await import(url)
    URL.revokeObjectURL(url)
  },Buffer.from(engine).toString())
  for(const {name,tape} of sources){
    assert.equal(tape.format,'AA-R7')
    const take=await page.evaluate(t=>{
      const player=new game.Projection(t),capture=new game.Recorder(t.config)
      player.index()
      player.seek(0)
      while(player.next())capture.append(player.state)
      return capture.finish(player.state)
    },tape)
    assert.equal(take.signature,tape.signature)
    assert.deepEqual(take.inputs,tape.inputs)
    assert.ok(take.rounding.length)
    const check=new offline.Projection(take)
    assert.ok(check.index())
    assert.equal(check.state.tick,tape.ticks)
    if(out)await writeFile(join(out,name),JSON.stringify(take),{flag:'wx'})
    console.log(name,take.ticks,take.signature,'浏览器录制与练习引擎一致')
  }
}finally{await browser.close()}

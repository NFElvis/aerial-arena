// Optional browser benchmark. Use fresh, disposable contexts for both
// offline builds. No access to existing user profiles, cups or submissions.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {mkdirSync,mkdtempSync,symlinkSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {createCup} from '../../src/tournament.ts'
import {register} from '../../src/contest.ts'
import {frozenBuild} from '../frozen.mjs'
import {base,referenceTree,leaguePilots,root} from './reference.mjs'
import {sha as hash} from '../invite/draw.mjs'

const {chromium}=createRequire(import.meta.url)('playwright-core')
const draws=JSON.parse(readFileSync(new URL('league.json',import.meta.url)))
const seats=Number(process.argv[2]??16)
if(![8,16].includes(seats))throw Error('用法　node tools/bench/browser.mjs [8 | 16]')
const games=seats*(seats-1)
const {entries,copies}=leaguePilots(seats)
const cards=await Promise.all([...entries,...copies].map(async text=>(await register(text)).card))
const judge=await frozenBuild()
const fixture=createCup(cards,'league','rotation',judge.fingerprint)
// Upstream predates the AA prelude. Use the legacy tournament path on both.
delete fixture.pilotTools
const pairs=new Set()
for(const [i,t]of fixture.rounds.flat().entries()){
  const [a,b,draw]=draws[seats][i]
  assert.ok(a!==b&&cards[a]&&cards[b])
  pairs.add([a,b].sort((x,y)=>x-y).join('/'))
  t.seats=[a,b]
  for(const g of t.games)g.draw=draw
}
assert.equal(pairs.size*2,games)

async function run(browser,file,referee){
  const accelerated=readFileSync(file,'utf8').includes('web-worker-1/')
  const page=await browser.newPage({viewport:{width:1440,height:880}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    window.cupDB=next=>new Promise((resolve,reject)=>{
      const db=indexedDB.open('aa1.tournaments',1)
      db.onerror=()=>reject(db.error)
      db.onsuccess=()=>{
        const tx=db.result.transaction(['event','films'],next?'readwrite':'readonly')
        const event=tx.objectStore('event')
        if(next)event.put(next,'current')
        const request=event.get('current'),films=tx.objectStore('films').getAll()
        tx.oncomplete=()=>{resolve({cup:request.result,films:films.result});db.result.close()}
        tx.onabort=()=>reject(tx.error)
      }
    })
  })
  await page.goto(pathToFileURL(file).href+'?hangar=cup',{timeout:60000})
  await page.waitForSelector('#cupAces button')
  await page.evaluate(cup=>window.cupDB(cup),fixture)
  await page.reload()
  if(copies.length){
    await page.waitForSelector('#cupSupply:not([hidden])')
    await page.setInputFiles('#cupFiles',copies.map((text,i)=>({name:i+'.pilot.js',
      mimeType:'text/javascript',buffer:Buffer.from(text)})))
  }
  await page.waitForSelector('#cupRun:not([hidden]):not([disabled])')
  const start=performance.now()
  await page.evaluate(()=>document.getElementById('cupRun').click())
  await page.waitForFunction(()=>document.getElementById('cupStop').hidden,null,{timeout:1800000})
  const secs=(performance.now()-start)/1000
  // Use the frozen JS replay code outside the timer, in the same browser
  // as the workers. Switching JS engines can change the last bits of Math.
  await page.addScriptTag({content:referee})
  const {cup,hashes}=await page.evaluate(async({judge,accelerated})=>{
    const {cup,films}=await window.cupDB()
    const digest=async record=>{
      const bytes=new TextEncoder().encode(JSON.stringify(record))
      const result=await crypto.subtle.digest('SHA-256',bytes)
      return Array.from(new Uint8Array(result),v=>v.toString(16).padStart(2,'0')).join('')
    }
    const hashes=[]
    for(const blob of films){
      const text=blob.type==='application/gzip'
        ?await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
        :await blob.text()
      const {record,sha256}=JSON.parse(text)
      if(await digest(record)!==sha256)throw Error('录像摘要不符')
      const valid=accelerated?/^web-worker-1\/[a-f0-9]{64}$/.test(record.engine.runner):record.engine.runner===undefined
      if(!valid)throw Error('录像的推演器标记不符')
      if(window.referenceJS.reviewSortie(record,judge,false).corrections!==0)
        throw Error('原版 JS 复核需要校准 '+record.fixture.draw)
      // Source archives are labelled 'unversioned'. Only normalise the
      // build identity after the digest and independent replay both pass.
      delete record.engine.commit
      delete record.engine.runner
      hashes.push(await digest(record))
    }
    return {cup,hashes}
  },{judge,accelerated})
  await page.close()
  assert.deepEqual(errors,[])
  assert.equal(cup.revision,games)
  assert.equal(hashes.length,games)
  const ticks=cup.rounds.flat().flatMap(t=>t.games).reduce((n,g)=>n+g.decision.score.tick,0)
  // Both pages see one fixture including the same event ID and draws.
  console.log(secs.toFixed(3)+' s',ticks+' ticks',hash(JSON.stringify(hashes)),hashes.length+' replays, 0 corrections')
  return {secs,cup,hashes}
}

const cache=join(root,'.cache')
mkdirSync(cache,{recursive:true})
const dir=mkdtempSync(join(cache,'browser-'))
try{
  const tree=referenceTree(dir)
  for(const folder of ['assets','docs'])symlinkSync(join(root,folder),join(tree,folder),'junction')
  for(const cwd of [tree,root])execFileSync(process.execPath,['tools/build.mjs'],{cwd,stdio:'inherit'})
  const referee=(await build({stdin:{resolveDir:tree,contents:"export {reviewSortie} from './src/sortie.ts'"},
    write:false,platform:'browser',target:'es2022',bundle:true,minify:true,format:'iife',globalName:'referenceJS',
    external:['fs','path','crypto','node:*','module']})).outputFiles[0].text
  const browser=await chromium.launch({executablePath:process.env.ARENA_CHROMIUM,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  try{
    console.log(browser.version(),seats+' seats',games+' games',base)
    const before=await run(browser,join(tree,'dist/index.html'),referee)
    const after=await run(browser,join(root,'dist/index.html'),referee)
    assert.deepEqual(after.cup,before.cup)
    assert.deepEqual(after.hashes,before.hashes)
    console.log('identical decisions and films',(before.secs/after.secs).toFixed(2)+'x')
  }finally{await browser.close()}
}finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}

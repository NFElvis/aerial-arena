import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {assigned} from '../../src/challengers.ts'
import {recommendation141} from '../../src/raid/armament141.ts'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const old=process.argv.includes('--r14')
const html=resolve(process.env.RAID_HTML??'dist/arena-r141/index.html')
const shots=resolve(process.env.RAID_SHOTS??'.cache/load141')
await mkdir(shots,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
await p.context().setOffline(true)
p.setDefaultTimeout(25000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
const el=id=>p.locator('#'+id),cell=id=>el('missionLayer').locator('#'+id)
const tap=id=>cell(id).click(),click=id=>el(id).first().click()
const row=i=>cell(i<3?'loadouts':'redLoadouts').locator('.arm-seat').nth(i%3)
const pack=i=>row(i).locator('select').nth(2)
const shot=async name=>p.screenshot({path:shots+'/'+(old?'r14-':'r141-')+name+'.jpg',quality:89})
const phase=async name=>p.waitForFunction(name=>raidTest.flow.phase===name&&!raidTest.flow.dialog,name)
const config=()=>p.evaluate(()=>raidTest.state.config)
const kit=async i=>{const s=await config();return i<3?s.team[i]:s.rivals[i-3]}
const label=i=>pack(i).evaluate(s=>s.selectedOptions[0].textContent)
const menu=async()=>{await click('duelBtn');await cell('pilot').waitFor()}
const close=async save=>{await click(save?'savePrep':'leavePrep');await cell('pilot').waitFor()}
const missile=async i=>{await row(i).locator('button.arm-open').first().click();await click('chooseMissile')}
const part=async(key,direction)=>el('packEditor').locator('.packRow[data-part='+key+'] .'+direction).click()
const code=async()=>{await click('raidRead');const text=await el('armCode').inputValue();await click('filesDone');return text}
const pilot=async(i,id,whole=false,save=true)=>{
  await row(i).locator('.pilot-open').click()
  if(id)await cell('pilotList13').selectOption(id)
  if(whole)await cell('pbAll').check()
  if(id==='voyager')await shot('offer')
  await tap(save?'pbSave':'pbCancel')
  await cell('pilotBench').waitFor({state:'hidden'})
}
const start=async()=>{
  await tap('pilot');await phase('sortie')
  const state=await p.evaluate(()=>{
    raidTest.step(12)
    return {stock:raidTest.state.p.map(a=>a.stock),config:raidTest.state.config,errors:raidTest.issues}
  })
  assert.deepEqual(state.errors,[])
  const c=state.config
  assert.equal(c.rules,process.argv.includes('--r15')?'R15':'R14')
  for(const [j,k] of c.team.entries())assert.equal(state.stock[j+1],k.pack)
  if(c.rivals)for(const [j,k] of c.rivals.entries())assert.equal(state.stock[j?c.team.length+j:0],k.pack)
  return c
}
const leave=async(home=false)=>{
  await p.keyboard.press('p');await tap(home?'lobbyBack':'leave')
  await (home?el('duelBtn'):cell('pilot')).waitFor()
}
const check=async(i,expect)=>{
  assert.equal((await kit(i)).pack,expect)
  assert.equal(await row(i).getAttribute('data-pack'),expect)
  const shown=await label(i)
  if(old)assert.equal(shown,'自配')
  else assert.ok(shown.includes(expect),shown+' vs '+expect)
  console.log({i,expect,shown})
}
const manual=async()=>{
  for(const [i,key,removed,changed] of [[1,'M','MMMSSLB-','MMMSSSLB'],[4,'L','MMMMSSB-','MMMMSSSB']]){
    await missile(i);await part(key,'sub');await close(true);await check(i,removed)
    await missile(i);assert.equal(await code(),removed);await part('S','plus');await close(true)
    await check(i,changed)
    await missile(i);assert.equal(await code(),changed);await part('S','sub');await close(false)
    await check(i,changed)
  }
  await shot('manual')
  const c=await start()
  assert.equal(c.team[1].pack,'MMMSSSLB');assert.equal(c.rivals[1].pack,'MMMMSSSB')
  await p.keyboard.press('p')
  const download=p.waitForEvent('download')
  await tap('partial')
  const file=await (await download).path()
  const tape=JSON.parse(await readFile(file,'utf8'))
  assert.deepEqual(tape.config.team,c.team);assert.deepEqual(tape.config.rivals,c.rivals)
  await tap('leave');await tap('library');await cell('open').setInputFiles(file)
  await phase('film')
  const replay=await config()
  assert.deepEqual(replay.team,c.team);assert.deepEqual(replay.rivals,c.rivals)
  await tap('exit');await cell('pilot').waitFor()
}
const exercise=async()=>{
  const before=await kit(1)
  await pilot(1,'voyager',false,false)
  assert.deepEqual(await kit(1),before)
  // Select a non-default paint before accepting an invitation.
  await row(1).locator('.paint-open').click()
  await p.waitForFunction(()=>document.querySelectorAll('#paintList button').length>5)
  await el('paintList').locator('button').nth(3).click()
  await close(true)
  const color=(await config()).paints[1]
  for(const [i,id] of ['gull','voyager','post','wick','bell','shear'].entries()){
    const jet=(await kit(i)).jet
    await pilot(i,id)
    assert.deepEqual(await kit(i),{...assigned(id),jet})
  }
  assert.equal((await config()).paints[1],color)
  await shot('invites')
  await p.setViewportSize({width:854,height:480});await shot('narrow')
  await p.setViewportSize({width:1440,height:900})
  await pack(1).selectOption({label:'炮战'})
  await pilot(1)
  assert.equal((await kit(1)).pack,'PPMMSSSS')
  await missile(1);await el('packEditor').locator('.packPresets button').nth(2).click()
  await close(true);assert.equal(await label(1),'双发')
  await missile(1);await part('M','partInfo');await close(true)
  assert.equal((await kit(1)).missile,'standard')
  assert.match(await label(1),/双发.*青隼/)
  await missile(4);await click('raidRead');await el('armCode').fill('PPDDSSFF')
  await click('armImport');await click('raidRead');await click('armStore')
  await click('filesDone');await close(false)
  assert.deepEqual(await kit(4),{...assigned('bell'),jet:'volt'})
  await missile(4);await click('raidRead');await click('armRead');await close(true)
  await check(4,'PPDDSSFF')
  const saved=await config()
  await tap('schemes13');await cell('plans13').locator('div button').nth(1).click()
  await pilot(3,'wing14',true)
  for(const i of [3,4,5])assert.deepEqual(await kit(i),{jet:saved.rivals[i-3].jet,...recommendation141('wing14',true)})
  await tap('schemes13');await cell('plans13').locator('div button').first().click()
  const restored=await config()
  for(const k of ['team','rivals','paints','redPaints','roster','redRoster'])assert.deepEqual(restored[k],saved[k])
  await p.reload({waitUntil:'domcontentloaded'});await menu()
  const reloaded=await config()
  for(const k of ['team','rivals','paints','redPaints','roster','redRoster'])assert.deepEqual(reloaded[k],saved[k],k)
  await start();await leave()
  // A custom pilot has no recommended kit. Report the observation through
  // its public radio so this check also covers the sandbox boundary.
  await row(4).locator('.pilot-open').click()
  await cell('pilotBench').locator('[data-mode=custom]').click()
  await cell('pbCode').fill("function pilot(v){return {thrust:.65,radio:{intent:'engage',tag:v.self.pack,data:[+(v.self.gun==='laser'),+(v.self.missile==='swift')]}}}")
  await tap('pbSave');await cell('pilotBench').waitFor({state:'hidden'})
  assert.deepEqual(await kit(4),saved.rivals[1])
  await start()
  const seen=await p.evaluate(()=>raidTest.state.comms[4])
  assert.equal(seen.tag,saved.rivals[1].pack)
  assert.deepEqual(seen.data,[1,1])
  await leave()
  await pilot(4,'guns');assert.equal((await kit(4)).pack,'FF------')
  assert.equal(await label(4),'FF------')
  assert.match(await pack(4).getAttribute('title'),/训练仅主炮/)
  assert.match(await row(4).locator('.pilot-open').innerText(),/游隼.*仅主炮/)
  await shot('training')
  await start();await leave()
  await cell('seat13').selectOption('4')
  assert.equal((await kit(4)).pack,'PPDDSSFF')
  await start();await leave()
  await tap('aces13');await click('aceLaunch');await phase('sortie')
  assert.deepEqual((await config()).rivals,[assigned('gull')])
  await leave(true)
  await click('emberBtn');await cell('pilot').waitFor();await tap('size')
  await pilot(1,'wing14',true)
  const raid=await config()
  for(const k of raid.team)assert.deepEqual(k,{jet:k.jet,...recommendation141('wing14',false)})
  await pilot(2,'evade')
  assert.equal((await kit(2)).pack,'BB------')
  await missile(1);await part('D','sub');await close(false)
  assert.equal((await kit(1)).pack,'PPDDRRBB')
  await shot('raid')
  await start()
}
try{
  await p.goto(pathToFileURL(html).href+'?test&stepped&silent=1&seed=3214106',{waitUntil:'domcontentloaded'})
  await menu();await tap('size');await cell('redTeam').locator('button').last().click()
  await manual()
  if(!old)await exercise()
  assert.deepEqual(errors,[])
  console.log('PASS',html)
}catch(e){
  await shot('failure').catch(()=>{})
  console.error(errors)
  throw e
}finally{await browser.close()}

// Regression for the detailed hangar taking over the formation menu's #prep.
// Run with the same PLAYWRIGHT, CHROME and optional RAID_HTML as r11-browser.mjs.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const file=resolve(process.env.RAID_HTML??'dist/raid-r11/index.html')
const pilot=resolve(process.env.RAID_PILOT??'examples/raid/flight.js')
const source=readFileSync(pilot,'utf8').trim()
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  headless:true,executablePath:process.env.CHROME,
  args:['--mute-audio','--disable-background-networking','--enable-unsafe-swiftshader']
})
async function check(gearFirst){
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(30000)
  const find=selector=>page.locator(selector).first()
  const click=selector=>find(selector).evaluate(b=>b.click())
  const buttons=side=>page.locator('#'+side+' .pilot-open')
  const names=side=>buttons(side).allTextContents()
  const layout=()=>find('#loadouts .arm-seat').evaluate(row=>getComputedStyle(row).gridTemplateColumns.split(' ').length)
  const title=()=>find('#base .raid-prep h1').innerText()
  const custom=['AI · 自编','AI · 自编']
  async function equip(){
    await click('#loadouts .arm-open')
    await click('#chooseMissile')
    await click('#raidRead')
    await page.locator('#armCode').fill('DDDDRRBB')
    await click('#armImport')
    await click('#lobby [data-part="R"] .partInfo')
    await click('#savePrep')
    await page.locator('#lobby').waitFor({state:'hidden'})
    assert.equal(await find('#loadouts .arm-seat').getAttribute('data-pack'),'DDDDRRBB')
  }
  async function install(){
    await click('#loadouts .pilot-open')
    await click('#pilotBench [data-mode=custom]')
    await page.locator('#pbFile').setInputFiles(pilot)
    await page.waitForFunction(s=>document.querySelector('#pbCode').value.trim()===s,source)
    await click('#pbAll')
    await click('#pbSave')
    await page.locator('#pilotBench').waitFor({state:'detached'})
    assert.deepEqual(errors,[],'saving a pilot must finish refreshing the menu')
    assert.deepEqual(await names('loadouts'),custom)
  }
  await page.goto(pathToFileURL(file).href+'?test=1&stepped=1&silent=1&seed=5837179')
  await page.waitForFunction(()=>!!window.raidTest)
  await click('#pair')
  const columns=await layout()
  if(gearFirst){await equip();await install()}else{await install();await equip()}
  assert.equal(await layout(),columns,'formation styles must survive opening detailed prep')
  assert.deepEqual(await names('loadouts'),custom)
  await click('#loadouts .paint-open')
  await click('#leavePrep')
  await page.locator('#lobby').waitFor({state:'hidden'})
  await click('#modeBattle')
  assert.equal(await title(),'编队对战')
  await click('#size')
  await click('#redTeam button:nth-child(3)')
  assert.equal(await buttons('loadouts').count(),3)
  assert.equal(await buttons('redLoadouts').count(),3)
  await click('#redLoadouts .pilot-open')
  await click('#pilotBench [data-mode=custom]')
  await click('#pbAll')
  await click('#pbSave')
  await page.locator('#pilotBench').waitFor({state:'detached'})
  assert.deepEqual(await names('redLoadouts'),[...custom,custom[0]])
  await page.setViewportSize({width:390,height:844})
  assert.equal(await layout(),4,'narrow screens must keep the two-row layout')
  await click('#solo')
  await click('#redTeam button:nth-child(2)')
  assert.deepEqual(await names('loadouts'),[custom[0]])
  assert.deepEqual(await names('redLoadouts'),custom)
  await click('#modeRaid')
  await click('#pair')
  assert.equal(await title(),'最后一课')
  assert.equal(await page.locator('#redGroup').isVisible(),false)
  assert.deepEqual(await names('loadouts'),custom)
  assert.equal(await find('#loadouts .arm-seat').getAttribute('data-pack'),'DDDDRRBB')
  await click('#loadouts .arm-seat:nth-child(2) .pilot-open')
  assert.equal((await page.locator('#pbCode').inputValue()).trim(),source)
  await click('#pbCancel')
  assert.deepEqual(errors,[])
  await page.close()
  console.log(gearFirst?'先整备后编程':'先编程后整备','通过配装、涂装、全队启用、三对三、单对双、返回王牌双机和窄屏检查')
}
try{await check(true);await check(false)}finally{await browser.close()}

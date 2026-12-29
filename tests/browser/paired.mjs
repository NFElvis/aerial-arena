import {windowedPage} from './windowed.mjs'
// Run after tests/director/rehearse.mjs and npm run build. Only the
// disposable four-script fixture is eligible for this muted UI test.
import {join,resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {watchCup} from '../../tools/duet/cup-view.mjs'
import {read} from '../../tools/invite/io.mjs'
const root=fileURLToPath(new URL('../../',import.meta.url))
const base=resolve(process.argv[2]??'.')
assert.match(relative(join(root,'.cache','duet'),base),/^director-[a-z0-9]+$/i)
const dir=join(base,'host'),state=read(join(dir,'private/event.json'))
assert.equal(state.name,'rehearsal')
const index=read(join(dir,'reports/compare/index.json'))
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const viewer=await watchCup(dir,state)
const errors=[]
try{
 const page=await windowedPage(browser,{viewport:{width:1440,height:790}})
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 page.on('console',line=>{if(line.type()==='error')console.error(line.text().slice(0,220))})
 await page.goto(viewer.origin+'/?silent=1')
 await page.waitForSelector('#games tr')
 await page.click('#spoiler')
 assert.match(await page.innerText('#rank'),/武器击毁/)
 await page.click('[data-round="compare"]')
 await page.waitForSelector('#games tr button:text("对比 A")')
 await page.click('#spoiler')
 assert.match(await page.innerText('#rank'),/对终版/)
 await page.screenshot({path:join(base,'standings.png')})
 assert.equal((await fetch(viewer.origin+'/compare/pair/3/C')).status,404)
 const [first,second]=[index.rows[2],index.rows[6]]
 assert.equal(first.draw,second.draw)
 await page.goto(viewer.origin+'/compare/pair/3/A?silent=1',{waitUntil:'domcontentloaded',timeout:60000})
 await page.waitForFunction(()=>document.querySelector('#scene0')?.dataset.frame==='0'||document.body.innerText.includes('无法校验'),null,{timeout:60000})
 console.log((await page.innerText('body')).slice(-440))
 assert.equal(await page.getAttribute('#scene0','data-frame'),'0')
 assert.equal(await page.getAttribute('#scene1','data-frame'),'0')
 assert.equal(await page.getAttribute('#alternate','href'),'/compare/pair/1/A?silent=1')
 assert(await page.isDisabled('#channel'))
 const check=async (frame)=>{
   await page.waitForFunction(([a,b])=>document.querySelector('#scene0').dataset.frame===String(a)&&
     document.querySelector('#scene1').dataset.frame===String(b),[Math.min(frame,first.tick),Math.min(frame,second.tick)])
 }
 const seek=n=>page.locator('#playhead').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input'))},n)
 await seek(130);await check(130)
 await page.click('#nextPair');await check(131)
 await page.click('#prevPair');await check(130)
 await page.screenshot({path:join(base,'pair.png')})
 await page.click('#playPair')
 await page.waitForFunction(()=>Number(document.querySelector('#scene0').dataset.frame)>130)
 await page.click('#playPair')
 await page.selectOption('#lens','0')
 await page.click('#subject')
 await page.keyboard.press('h')
 await page.waitForSelector('#aaCompare.plain')
 await page.keyboard.press('h')
 await seek(Math.max(first.tick,second.tick)-2);await check(Math.max(first.tick,second.tick)-2)
 assert(await page.isVisible('#hold0'))
 assert(await page.isHidden('#hold1'))
 await page.setViewportSize({width:844,height:390})
 await page.screenshot({path:join(base,'small.png')})
 assert(await page.evaluate(()=>document.querySelector('#aaCompare').scrollWidth<=innerWidth))
 await page.setViewportSize({width:1280,height:720})
 const standard=new URL('../../dist/index.html',import.meta.url)
 standard.search='silent=1'
 await page.goto(standard.href,{waitUntil:'domcontentloaded',timeout:60000})
 await page.waitForSelector('#gameVersion')
 assert.match(await page.innerText('#gameVersion'),/0\.35\.4/)
 assert.deepEqual(errors,[])
 console.log('独立演练 · 观众席、双路同帧、定格、逐帧、切机、画面隐藏、桌面与横屏、标准大厅通过')
}finally{await browser.close();await viewer.close()}

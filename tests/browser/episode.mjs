// Local director page only. No server, account or live model is needed.
import {pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const dir=resolve(process.argv[2])
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-background-networking','--mute-audio']})
try{
  for(const width of [1366,390]){
    const page=await browser.newPage({viewport:{width,height:880},offline:true})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.setDefaultTimeout(8000)
    await page.goto(pathToFileURL(join(dir,'导演台.html')).href)
    const nav=page.locator('nav button')
    assert.equal(await nav.count(),11)
    const visible=page.locator('main section:visible')
    assert.equal(await visible.count(),1)
    assert.doesNotMatch(await visible.innerText(),/最佳教练/)
    assert.equal(await page.locator('img').evaluateAll(xs=>xs.every(x=>x.complete&&x.naturalWidth)),true)
    if(process.env.EPISODE_SHOTS)await page.screenshot({path:join(process.env.EPISODE_SHOTS,'intro-'+width+'.png')})
    for(let i=0;i<11;i++){
      await nav.nth(i).click()
      assert.equal(await visible.count(),1)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow '+width+' '+i)
      if(i===3){
        await visible.locator('summary').first().click()
        assert.equal(await visible.locator('.quote:visible').count(),5)
      }
      if(i===5)assert.equal(await visible.locator('details').count(),6)
      if(i===6){
        assert.equal(await visible.locator('#answer').isVisible(),false)
        await visible.locator('.play').click()
        await page.waitForFunction(()=>Number(document.querySelector('section:not([hidden]) input').value)>0)
        await visible.locator('.play').click()
        await visible.locator('[data-vote]').first().click()
        assert.equal(await visible.locator('#answer').isVisible(),true)
      }
      if(i===7)assert.equal(await visible.locator('summary').count(),7)
      if(i===8)assert.equal(await visible.locator('.dots i').count(),1152)
      if(i===9){
        assert.equal(await visible.locator('canvas').count(),4)
        assert.match(await visible.locator('output').first().innerText(),/蓝 66　红 76/)
        if(process.env.EPISODE_SHOTS)await page.screenshot({path:join(process.env.EPISODE_SHOTS,'tracks-'+width+'.png')})
        await visible.locator('[data-tick="3638"]').click()
        assert.match(await visible.locator('output').first().innerText(),/蓝 9　红 0/)
      }
      if(i===10){
        await visible.locator('summary').first().click()
        assert.match(await visible.innerText(),/全场第一/)
      }
    }
    await page.locator('#next').click()
    assert.equal(await nav.first().getAttribute('aria-current'),'step')
    assert.deepEqual(errors,[])
    await page.close()
    console.log(width,'px · 11 scenes OK')
  }
}finally{await browser.close()}

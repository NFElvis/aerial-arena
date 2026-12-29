import {pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const dir=resolve(process.argv[2])
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-background-networking','--mute-audio']})
try{
  for(const width of [1366,390]){
    const page=await browser.newPage({viewport:{width,height:920},offline:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(20000)
    const url=pathToFileURL(join(dir,'战术室.html')).href
    await page.goto(url+'#Astra-1-2')
    const live=page.locator('main section:visible')
    assert.equal(await live.count(),1)
    assert.match(await live.innerText(),/下626/)
    await live.locator('details summary').first().click()
    assert.match(await live.innerText(),/18.217/)
    await live.locator('details summary').first().click()
    await page.evaluate(()=>window.scrollTo(0,0))
    if(process.env.EPISODE_SHOTS)await page.screenshot({path:join(process.env.EPISODE_SHOTS,'study-'+width+'.png')})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.locator('.order[href="#Astra-1-4"]').click()
    await live.locator('.play').click()
    await page.waitForFunction(()=>Number(document.querySelector('section:not([hidden]) input').value)>600)
    await live.locator('.play').click()
    assert.equal(await live.locator('canvas').count(),2)
    await page.selectOption('select[name="lane"]','Opus')
    await page.selectOption('select[name="role"]','学生')
    assert.match(await live.innerText(),/加练/)
    await page.selectOption('select[name="lane"]','Self')
    await page.selectOption('select[name="role"]','教练')
    assert.ok(await page.locator('.empty').isVisible())
    await page.selectOption('select[name="lane"]','')
    await page.selectOption('select[name="role"]','')
    const n=await page.locator('.order').count()
    for(let i=0;i<n;i++){
      const link=page.locator('.order').nth(i)
      await link.click()
      const id=await link.getAttribute('href')
      await page.locator(id+':visible').waitFor()
      assert.equal(await live.count(),1)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id)
    }
    if(existsSync(join(dir,'导演台.html'))){
      const files=await page.locator('a[download]').evaluateAll(list=>list.map(x=>x.getAttribute('href')))
      assert.ok(files.length>=10&&files.every(f=>existsSync(join(dir,f))))
      await page.goto(pathToFileURL(join(dir,'导演台.html')).href)
      await page.locator('nav button').nth(1).click()
      const dest=await page.locator('main section:visible a[href*="#Astra-1-2"]').first().getAttribute('href')
      assert.equal(dest,'战术室.html#Astra-1-2')
      assert.match(await live.innerText(),/另计 5 分钟选稿/)
    }
    assert.deepEqual(errors,[])
    await page.close()
    console.log(width,'px',n,'requests OK')
  }
}finally{await browser.close()}

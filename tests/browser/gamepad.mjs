import {windowedPage} from './windowed.mjs'
// Optional real browser test after npm run build, with npm start running.
// Install Playwright separately. Never open the normal audio entry point.
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--mute-audio','--enable-unsafe-swiftshader']})
try{
  const page=await windowedPage(browser,{viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    const pad={index:0,connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
    localStorage.setItem('aa1.quality','0')
    window.frame=()=>new Promise(requestAnimationFrame)
  })
  async function open(query=''){
    await page.goto('http://127.0.0.1:'+(process.env.PORT??4179)+'/?silent=1'+query)
    await page.waitForFunction(()=>document.getElementById('mapChoices').children.length===6&&document.getElementById('loading').hidden)
    await page.evaluate(async()=>{await frame();await frame()})
  }
  async function press(...keys){
    await page.evaluate(async keys=>{
      const pad=navigator.getGamepads()[0]
      for(const key of keys){
        if(key==='stick')pad.axes[1]=.9
        else pad.buttons[key].pressed=true
        await frame()
        pad.axes[1]=0
        if(key!=='stick')pad.buttons[key].pressed=false
        await frame()
      }
    },keys)
  }
  async function focused(selector){
    const id=await page.evaluate(s=>{
      const a=document.activeElement
      return a.matches(s)&&getComputedStyle(a).outlineStyle==='solid'?true:a.outerHTML.slice(0,100)
    },selector)
    assert.equal(id,true,selector+' expected, got '+id)
  }
  const A=0,B=1,X=2,Y=3,LB=4,RB=5,start=9,up=12,down=13,left=14,right=15
  await open()
  await press(right,A,down,down)
  await focused('input[value=pad]')
  await press(A,down,A)
  await focused('#bindGroups [aria-pressed=true]')
  assert.equal(await page.textContent('#bindGroups [aria-pressed=true]'),'手柄')
  const bindings=await page.textContent('#bindList')
  for(const key of ['X 或 →','双岚联动开关','收放机动襟翼↓','主武器装填↑','LB + RB','短按 Y','长按 Y','L3 + R3','Start'])assert.ok(bindings.includes(key))
  assert.equal(await page.isVisible('#saveKeys'),false)
  await press(down)
  await focused('#bindList div:first-child')
  await press(up)
  await focused('#bindGroups [aria-pressed=true]')
  await press(RB)
  assert.equal(await page.isVisible('#saveKeys'),true)
  await press(LB,B,down,down,right,A)
  await focused('input[value=pad-expert]:checked')
  await press(RB,down,down,left)
  assert.equal(await page.inputValue('#quality'),'2')
  const withCup=await page.isVisible('#skyCupBtn')
  await press(LB,B,'stick')
  if(withCup){
    await focused('#skyCupBtn')
    await press(A)
    await page.waitForSelector('#skyList button')
    await press(B)
    await focused('#skyCupBtn')
    await press(down)
  }
  await focused('#freeBtn')
  await press(down,down,A)
  await focused('#chooseJet')
  await press(down,down,A,RB,down,down,A,RB)
  await focused('#chooseMissile')
  await press(down,A)
  await focused('.packPresets button:first-child')
  assert.equal(await page.textContent('.packSummary strong'),'0 / 8')
  assert.equal(await page.locator('.packMeter button:enabled').count(),0)
  await press(right,right,right,right,right,right)
  await focused('.packPresets button')
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'炮战')
  await press(A,up,right,right,A)
  await focused('.packMeter [title="右2 雨燕"][aria-pressed=true]')
  assert.equal(await page.textContent('#prepTitle'),'雨燕')
  assert.match(await page.textContent('.packTip'),/首选 青隼/)
  await press(left,left,A)
  await focused('.packMeter [title="右4 双岚"]')
  assert.match(await page.textContent('#packShortcut'),/← +双岚联动/)
  await press(down,down)
  await focused('.packPages button[aria-pressed=true]')
  await press(down)
  await focused('[aria-label="查看 · 双岚"]')
  await press(up,left,A,down,right)
  await focused('[aria-label="减少青隼"]')
  // Keep one 青隼 and 双岚. Replace the other five slots with N, DD and RR.
  await press(A,down,A,A,A,A)
  await focused('[aria-label="查看 · 雨燕"]')
  assert.equal(await page.textContent('.packSummary strong'),'3 / 8')
  await press(down,down,right)
  for(const name of ['碎云','叠羽','岩鹰']){
    await focused('[aria-label="增加'+name+'"]')
    await press(A)
    if(name!=='岩鹰')await press(down)
  }
  await focused('[aria-label="设为首选 · 岩鹰"]')
  assert.equal(await page.textContent('.packSummary strong'),'8 / 8')
  assert.equal(await page.locator('.packMeter [title$="岩鹰占位"]').count(),1)
  await press(A)
  assert.match(await page.textContent('.packTip'),/首选 岩鹰/)
  await press(LB,RB,up,up)
  await focused('#savePrep')
  await press(A,down,A,down,A)
  await focused('#mapSelectBtn')
  const setup=await page.evaluate(()=>JSON.parse(localStorage.getItem('aa1.setup31')))
  assert.deepEqual([setup.blue.jet,setup.blue.gun,setup.blue.pack,setup.blue.missile,setup.map],['wisp','stream','PPDDRRMN','comet','canyon'])
  await press(up,up,up,up)
  if(withCup){
    await focused('#skyCupBtn')
    await press(up)
  }
  await focused('#duelBtn')
  await press(A)
  await focused('#launchDuel')
  await press(up)
  await focused('#acesBtn')
  await press(A)
  assert(await page.isVisible('#aceBay'))
  await press(B)
  await focused('#acesBtn')
  await press(down)
  await focused('#launchDuel')
  await press(A)
  await page.waitForFunction(()=>!document.getElementById('play').hidden&&document.getElementById('loading').hidden)
  await page.evaluate(async()=>{await frame();await frame()})
  const launchHint=await page.textContent('#notice')
  assert.match(launchHint,/↑ 装填 · ↓ 襟翼/)
  assert.match(launchHint,/同按 L3 \+ R3 释放诱饵/)
  assert.doesNotMatch(launchHint,/↓\s*诱饵/)
  assert.ok(await page.locator('#notice.padLaunch').count())
  // Software rendering may take longer than a tap. Control only the game's
  // sampling clock for these gestures, keeping the real animation loop.
  const messages=await page.evaluate(async gestures=>{
    let now=performance.now()
    const pad=navigator.getGamepads()[0],messages=[]
    Object.defineProperty(performance,'now',{configurable:true,value:()=>now})
    try{
      for(const [ms,...keys] of gestures){
        for(const key of keys)pad.buttons[key].pressed=true
        now+=40;await frame()
        now+=ms;await frame()
        for(const key of keys)pad.buttons[key].pressed=false
        now+=40;await frame()
        messages.push(document.getElementById('notice').textContent)
      }
      return messages
    }finally{delete performance.now}
  },[[40,X],[40,X],[40,X],[40,X],[40,right],[40,left],[40,left],[40,Y],[40,LB,RB],[250,Y]])
  assert.deepEqual(messages,['挂载 · 青隼','挂载 · 碎云','挂载 · 叠羽','挂载 · 岩鹰','挂载 · 青隼',
    '双岚联动 · 关','双岚联动 · 开','当前只有一个目标',
    '回正中 · 松开继续专家操控','回正中 · 松开继续专家操控'])
  assert.equal(await page.locator('#notice.padLaunch').count(),0)
  await press(start,down)
  await focused('#restartMatch')
  await press(B,start)
  await focused('#resume')
  await press(start)
  // End this actual player sortie with a dive, before the fixed replay fixture.
  await page.evaluate(async()=>{
    await frame()
    navigator.getGamepads()[0].axes[1]=-1
  })
  await page.waitForSelector('#finale:not([hidden]),#finish:not([hidden])',{timeout:180000})
  await page.evaluate(async()=>{
    navigator.getGamepads()[0].axes[1]=0
    await frame()
  })
  if(await page.isVisible('#finale'))await press(A)
  await page.waitForSelector('#finish')
  await press(B)
  await page.waitForSelector('#lobby',{state:'visible'})
  console.log('大厅、手柄键位、整备、选图、对战、暂停、终场和报告返回通过')
  await open('&hangar=jets&jet=volt&pack=MMMMSSLB&curve=1')
  await page.waitForSelector('#envelope[open]')
  await press(down)
  assert.equal(await page.inputValue('#curveSpeed'),await page.textContent('#steadyPeak'))
  const slow=Number(await page.inputValue('#curveSpeed'))
  await press(right)
  assert.equal(Number(await page.inputValue('#curveSpeed')),slow+20)
  await press(RB,up)
  assert.equal(await page.inputValue('#curveSpeed'),await page.textContent('#instantPeak'))
  assert.equal(await page.getAttribute('#envelope [data-alt="3000"]','aria-pressed'),'true')
  await press(LB,B)
  assert.equal(await page.isVisible('#envelope'),false)
  assert.equal(await page.isVisible('#prep'),true)
  console.log('机动曲线手柄选速、选高度、退出通过')
  await open('&watch=duel&report=1&map=pillars&jet=orca&red_jet=volt&blue=hunter&red=hunter&seed=10')
  await page.waitForSelector('.conditionGraph')
  await press(right)
  await focused('.conditionGraph')
  assert.equal(await page.getAttribute('.conditionGraph','aria-valuenow'),'60')
  await press(A)
  await page.waitForSelector('#bar')
  await press(B,down)
  await focused('.flightMoment')
  await press(B)
  await page.evaluate(()=>{
    const gamepad=navigator.getGamepads()[0]
    gamepad.mapping=''
    window.dispatchEvent(Object.assign(new Event('gamepadconnected'),{gamepad}))
  })
  assert.match(await page.textContent('#notice'),/布局不是标准/)
  await page.click('#settingsButton')
  assert.match(await page.textContent('#padStatus'),/布局不是标准/)
  assert.deepEqual(errors,[])
  console.log('赛后曲线、回放、返回及非标准布局提示通过')
}finally{await browser.close()}

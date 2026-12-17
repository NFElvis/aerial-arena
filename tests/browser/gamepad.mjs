// Optional real browser test after npm run build, with npm start running.
// Install Playwright separately. Never open the normal audio entry point.
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--mute-audio','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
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
  const A=0,B=1,LB=4,RB=5,start=9,up=12,down=13,left=14,right=15
  await open()
  await press(right,A,down,down)
  await focused('input[value=pad]')
  await press(A,RB,down,down,left)
  assert.equal(await page.inputValue('#quality'),'2')
  await press(LB,B,'stick',down,down,A)
  await focused('#chooseJet')
  await press(down,down,A,RB,down,down,A,RB,down,right,A,down,right,A)
  await focused('.packRow .sub')
  assert.equal(await page.textContent('.packSummary strong'),'7 / 8')
  await press(right,A)
  await focused('.packRow .partInfo')
  await press(up,up,up,up)
  await focused('#savePrep')
  await press(A,down,A,down,A)
  await focused('#mapSelectBtn')
  const setup=await page.evaluate(()=>JSON.parse(localStorage.getItem('aa1.setup31')))
  assert.deepEqual([setup.blue.jet,setup.blue.gun,setup.blue.pack,setup.map],['wisp','stream','PPMMSSSS','canyon'])
  await press(up,up,up,A)
  await focused('#launchDuel')
  await press(A)
  await page.waitForFunction(()=>!document.getElementById('play').hidden&&document.getElementById('loading').hidden)
  await page.evaluate(async()=>{await frame();await frame()})
  for(const [key,name] of [[right,'雨燕'],[left,'双岚']]){
    await press(key)
    assert.match(await page.textContent('#notice'),new RegExp(name))
  }
  await press(start,down)
  await focused('#restartMatch')
  await press(B,start)
  await focused('#resume')
  await press(up,A)
  await page.waitForSelector('#lobby',{state:'visible'})
  console.log('大厅、设置、整备、选图、对战、暂停通过')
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

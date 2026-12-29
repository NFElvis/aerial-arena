import {windowedPage} from './windowed.mjs'
// Optional Chromium checks after npm run build. Point PLAYWRIGHT at the
// installed module and CHROME at the browser when neither uses the default.
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const page=await windowedPage(browser,{viewport:{width:844,height:390},isMobile:true,hasTouch:true})
const errors=[]
page.on('pageerror',error=>errors.push(error.message))
const tick=(n=2)=>page.evaluate(n=>new Promise(done=>{
  function next(){if(--n)requestAnimationFrame(next);else done()}
  requestAnimationFrame(next)
}),n)
const key=id=>page.locator('#'+id)
const value=id=>key(id).textContent()
const state=async(id,v)=>page.locator('#'+id+'[data-state="'+v+'"]').waitFor({timeout:9000})
const duel='fly=duel&map=coast&seed=2&gun=classic&pack=PPDDRRMN'
async function open(mode,query=duel){
  const link=new URL('../../dist/index.html',import.meta.url)
  link.search='silent=1&'+query+'&controlTest='+mode
  await page.goto(link.href,{waitUntil:'domcontentloaded'})
  await key('loading').waitFor({state:'hidden'})
  await tick(3)
}
async function checkLayout(width,height){
  await page.setViewportSize({width,height})
  await tick()
  const problems=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll('#pad,#touchPower,#touch button,#play .tools button')]
      .filter(node=>node.getClientRects().length)
    return nodes.flatMap((el,i)=>{
      const r=el.getBoundingClientRect()
      if(r.left<0||r.top<0||r.bottom>innerHeight+.5||r.right>innerWidth+.5||
        !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return [el.id]
      return nodes.slice(i+1).flatMap(other=>{
        const s=other.getBoundingClientRect()
        return s.left<r.right-.5&&r.left<s.right-.5&&s.top<r.bottom-.5&&r.top<s.bottom-.5?[el.id+'/'+other.id]:[]
      })
    })
  })
  assert.deepEqual(problems,[],width+' × '+height+' '+problems.join(', '))
}
try{
  await page.addInitScript(()=>{
    localStorage.setItem('aa1.quality','0')
    const mode=new URLSearchParams(location.search).get('controlTest')
    localStorage.setItem('aa1.controlMode',mode)
    if(mode!=='pad')return
    const controller={index:0,mapping:'standard',connected:true,axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[controller]})
  })
  await open('mouse-expert')
  for(const id of ['tflaps','treload','touchTrim','tswap','tgroup'])assert.ok(await key(id).isVisible(),id)
  for(const [w,h] of [[480,285],[568,320],[667,375],[740,310],[932,430],[1024,768],[844,390]])await checkLayout(w,h)
  const session=await page.context().newCDPSession(page)
  const finger=async(id,n,offset=0)=>{
    const r=await key(id).boundingBox()
    return {x:r.x+r.width/2+offset,y:r.y+r.height/2,id:n}
  }
  const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  const [stick,fire,flaps]=await Promise.all([finger('pad',1,22),finger('tf',2),finger('tflaps',3)])
  await touch('touchStart',stick)
  await touch('touchStart',stick,fire)
  await touch('touchStart',stick,fire,flaps)
  await tick(3)
  assert.equal(await key('tflaps').getAttribute('aria-pressed'),'true')
  assert.notEqual(await value('roundsRead'),'90')
  assert.match(await key('stickKnob').getAttribute('style'),/translate/)
  await touch('touchEnd')
  await key('treload').tap()
  await state('treload','busy')
  await state('treload','full')
  assert.equal(await value('roundsRead'),'90')
  await key('tflaps').tap()
  await state('tflaps','idle')
  await key('tswap').tap()
  await state('tswap','idle')
  await key('td').tap()
  await state('td','busy')
  await page.setViewportSize({width:390,height:844})
  await key('landscapeGate').waitFor()
  await page.setViewportSize({width:568,height:320})
  await key('resume').waitFor()
  assert.ok(await page.locator('#paused .quit').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  await key('resume').tap()
  await checkLayout(844,390)
  await open('mouse','fly=free')
  for(const id of ['tm','td','touchTrim','tgroup'])assert.ok(await key(id).isHidden(),id)
  await key('tflaps').tap()
  await state('tflaps','on')
  await open('pad')
  const hold=async(index,pressed)=>{
    await page.evaluate(([i,pressed])=>navigator.getGamepads()[0].buttons[i].pressed=pressed,[index,pressed])
    await tick(3)
  }
  await hold(13,true)
  await state('tflaps','on')
  await hold(13,false)
  await hold(0,true)
  await hold(0,false)
  assert.ok(Number(await value('roundsRead'))<90)
  await hold(12,true)
  await state('treload','busy')
  await hold(12,false)
  await state('treload','full')
  await hold(13,true)
  await hold(13,false)
  await state('tflaps','idle')
  await open('mouse','watch=duel&seed=2')
  assert.ok(await key('touch').isHidden())
  assert.deepEqual(errors,[])
  console.log('横屏触控、三指并用、旋转恢复、自由飞行、标准手柄及观战检查通过')
}finally{
  await browser.close()
}

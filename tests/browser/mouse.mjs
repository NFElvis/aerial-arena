import {windowedPage} from './windowed.mjs'
// Optional integration check. Use a fresh, muted browser profile after
// npm run build. Inspect the actual projected canvas marks, not game state.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const errors=[]
const page=await windowedPage(browser,{viewport:{width:1280,height:720}})
page.on('pageerror',e=>errors.push(e.message))
const out=process.env.MOUSE_CHECK_DIR
if(out)mkdirSync(out,{recursive:true})
const tick=(n=2)=>page.evaluate(n=>new Promise(ok=>{
  const frame=()=>--n?requestAnimationFrame(frame):ok()
  requestAnimationFrame(frame)
}),n)
const move=(x,y)=>page.evaluate(([movementX,movementY])=>{
  document.querySelector('#hud').dispatchEvent(new MouseEvent('mousemove',{
    movementX,movementY,clientX:innerWidth/2,clientY:innerHeight/2,bubbles:true
  }))
},[x,y])
async function snapshot(name){
  const data=await page.evaluate(()=>window.painted)
  console.log(name,JSON.stringify(data))
  if(out)await page.screenshot({path:join(out,name+'.jpg'),quality:94})
  return data
}
async function open(query){
  const file=new URL('../../dist/index.html',import.meta.url)
  file.search='silent=1&quality=0&'+query
  await page.goto(file.href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden)
  await tick(3)
}
try{
  await page.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype
    const {clearRect,stroke,arc,fillText}=proto
    proto.clearRect=function(...args){
      if(this.canvas.id==='hud')window.painted={}
      return clearRect.apply(this,args)
    }
    proto.stroke=function(...args){
      if(this.canvas.id==='hud'&&this.strokeStyle==='#ffd17d')window.painted.lead=true
      return stroke.apply(this,args)
    }
    proto.arc=function(x,y,r,...args){
      if(this.canvas.id==='hud'){
        const name=r===1.45?'nose':r===28?'gauge':r===3.6?'stick':''
        if(name){
          const p=this.getTransform().transformPoint({x,y})
          window.painted[name]=[Math.round(p.x),Math.round(p.y)]
        }
      }
      return arc.call(this,x,y,r,...args)
    }
    proto.fillText=function(text,...args){
      if(this.canvas.id==='hud'){
        if(/^\d{2,3}°$/.test(text)&&!text.startsWith('0'))window.painted.degrees=parseInt(text)
        if(text==='松键转向白圈')window.painted.pending=true
      }
      return fillText.call(this,text,...args)
    }
  })
  await open('settings=control')
  assert.equal(await page.isChecked('#maneuverLook'),true)
  assert.equal(await page.isChecked('#springStick'),false)
  await snapshot('defaults')
  for(const key of ['w','s']){
    await open('fly=free&map=coast&jet=falcon')
    await move(1,0);await tick()
    const base=await page.evaluate(()=>window.painted.nose)
    await page.keyboard.down(key);await move(1,0);await tick(5)
    const steady=await page.evaluate(()=>window.painted)
    assert.ok(base&&steady.nose&&Math.abs(base[1]-steady.nose[1])<6&&!steady.pending,key)
    await move(70,0);await tick()
    const glance=await snapshot('glance-'+key)
    assert.ok(glance.nose&&glance.nose[0]<550&&!glance.pending,key)
    await page.keyboard.up(key);await tick()
    assert.ok(!(await snapshot('release-'+key)).pending)
  }
  await open('settings=control')
  await page.uncheck('#maneuverLook')
  await page.reload({waitUntil:'domcontentloaded'})
  await page.waitForSelector('#maneuverLook')
  assert.equal(await page.isChecked('#maneuverLook'),false)
  // A standard replay fixture starts both jets level with a short approach.
  await open('watch=duel&bump=head&frame=38&cue=1&view=chase')
  await page.waitForSelector('#take')
  const replay=await snapshot('replay')
  assert.ok(replay.nose&&replay.lead)
  await page.click('#take')
  await page.waitForSelector('#take',{state:'hidden'})
  await page.waitForFunction(()=>document.getElementById('loading').hidden)
  await tick(2);await move(0,1);await tick()
  const handover=await snapshot('takeover')
  assert.ok(handover.nose&&handover.lead)
  await page.keyboard.down('s');await page.keyboard.down('a')
  await move(3,0);await tick()
  const roll=await snapshot('roll')
  assert.ok(roll.nose&&roll.lead&&!roll.pending)
  await move(68,0);await tick()
  const queued=await snapshot('queued')
  assert.ok(queued.nose&&queued.pending)
  await page.keyboard.up('a');await page.keyboard.up('s')
  await tick()
  assert.ok(!(await snapshot('release')).pending)
  await open('fly=free&map=coast&jet=falcon')
  await move(1,0);await tick()
  await move(1540,0);await tick()
  const edge=await snapshot('turn')
  assert.ok(edge.nose&&edge.degrees>120&&edge.degrees<=156)
  await page.keyboard.press('x');await move(46,-28);await tick()
  const held=await snapshot('held')
  assert.ok(held.stick[0]>held.gauge[0]&&held.stick[1]<held.gauge[1])
  await tick(12)
  assert.deepEqual((await snapshot('steady')).stick,held.stick)
  await page.mouse.down({button:'middle'});await page.mouse.up({button:'middle'})
  await tick()
  const reset=await snapshot('neutral')
  assert.deepEqual(reset.stick,reset.gauge)
  await page.keyboard.press('1');await tick()
  const seat=await snapshot('cockpit')
  assert.ok(seat.gauge[0]<1280*.25)
  await page.keyboard.press('1');await page.keyboard.press('x')
  await page.keyboard.down('c');await move(51,0);await tick()
  const glance=await snapshot('glance')
  assert.ok(glance.nose&&glance.nose[0]<560)
  await move(550,0);await tick()
  assert.equal((await snapshot('behind')).nose,undefined)
  await page.keyboard.up('c')
  await open('settings=control')
  for(const id of ['maneuverLook','springStick']){
    const el=page.locator('#'+id)
    assert.equal(await el.isChecked(),false)
    await el.check()
  }
  await snapshot('settings')
  await page.reload({waitUntil:'domcontentloaded'})
  for(const id of ['maneuverLook','springStick'])assert.ok(await page.locator('#'+id).isChecked())
  assert.deepEqual(errors,[])
  console.log('mouse flight checks passed')
}finally{await browser.close()}

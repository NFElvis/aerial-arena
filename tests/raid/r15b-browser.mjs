import {session} from './r131-session.mjs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
await session(async({p,cmd,tap,phase,free,root,shot,step,state})=>{
  await free()
  await cmd('entry15b').waitFor()
  assert.equal(await cmd('duration13').inputValue(),'150')
  await cmd('entry15b').selectOption('pincer')
  await cmd('redEntry15b').selectOption('trail')
  for(const [red,name] of [[false,'ridge15b'],[true,'hook15b']]){
    const rows=cmd(red?'redLoadouts':'loadouts').locator('.seat')
    await rows.first().locator('.pilot-open').click()
    await cmd('pilotList13').selectOption(name)
    await cmd('pbAll').check()
    await tap('pbSave');await cmd('pilotBench').waitFor({state:'hidden'})
  }
  for(const [width,height] of [[1440,900],[854,480],[390,844]]){
    await p.setViewportSize({width,height})
    await shot('teams-'+width)
    if(width===390)for(const group of ['loadouts','redLoadouts']){
      const pilot=await cmd(group).locator('.pilot-open').first().boundingBox()
      assert.ok(pilot.x>width*.58&&pilot.width>60)
    }
    for(const name of ['entry15b','redEntry15b']){
      const r=await cmd(name).boundingBox()
      assert.ok(r?.x>=0&&r.x+r.width<=width,name+' '+width)
    }
  }
  await p.setViewportSize({width:1440,height:900})
  await tap('pilot');await phase('sortie')
  await step(180)
  await p.keyboard.press('4');await step(12)
  await p.keyboard.press('5');await step(18)
  await p.keyboard.press('t');await step(90)
  assert.equal((await state()).config.entry,'pincer')
  assert.deepEqual(await p.evaluate(()=>raidTest.issues),[])
  await shot('cockpit')
  await p.keyboard.press('p');await tap('leave')
  await cmd('pilot').waitFor()
  await tap('auto');await phase('sortie')
  const {config:c}=await state()
  assert.equal(c.rules,'R15B');assert.equal(c.limit,9000)
  assert.equal(c.entry,'pincer');assert.equal(c.redEntry,'trail')
  assert.equal(c.team.length,2);assert.equal(c.rivals.length,2)
  for(const a of c.team)assert.equal(a.pack,'PPDDSSFF')
  for(const a of c.rivals)assert.equal(a.pack,'MMMMSSLB')
  await step(840)
  await shot('tactical')
  await step(9000)
  assert.deepEqual(await p.evaluate(()=>raidTest.issues),[])
  await cmd('show13Skip').waitFor();await tap('show13Skip')
  await tap('board15');await shot('report')
  const report=await root.locator('.board15').innerText()
  assert.match(report,/越岭/)
  await root.locator('.board15 [data-slot="0"]').click()
  assert.match(await root.locator('.board15').innerText(),/回钩/)
  await tap('leave')
  await tap('library');await tap('filter3')
  await shot('reels')
  const fresh=root.locator('.archive13').filter({hasText:'R15B'})
  assert.equal(await fresh.count(),5)
  for(let j=0;j<5;j++){
    await fresh.nth(j).getByRole('button',{name:'复盘',exact:true}).click()
    await cmd('board15').waitFor();assert.equal((await state()).config.rules,'R15B')
    await tap('done');await tap('exit')
    if(!await cmd('filter3').isVisible())await tap('library')
    await tap('filter3')
  }
  const ctx=await p.context().browser().newContext({viewport:{width:1350,height:880},offline:true})
  const tab=await ctx.newPage(),errors=[]
  tab.on('pageerror',e=>errors.push(e.message))
  await tab.goto(pathToFileURL(resolve(process.env.RAID_PLOT??'dist/双机战术复盘.html')).href)
  for(const button of await tab.locator('nav button').all()){
    await button.click()
    await tab.locator('.line.important').first().click()
    await tab.locator('#back').click()
    await tab.locator('#play').click()
    await tab.waitForTimeout(300)
  }
  await tab.screenshot({path:(process.env.RAID_SHOTS??'.cache')+'/map.jpg'})
  assert.deepEqual(errors,[])
  await ctx.close()
})

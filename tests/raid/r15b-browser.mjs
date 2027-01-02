import {session} from './r131-session.mjs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const c15=process.argv.includes('--r15c'),version=c15?'R15C':'R15B'
const plan=c15?'mask':'pincer',redPlan=c15?'right':'trail'
if(c15){
 process.env.RAID_HTML??='dist/arena-r15c/index.html'
 process.env.RAID_PLOT??='dist/战术分化复盘.html'
}
await session(async({p,cmd,tap,phase,free,root,shot,step,state})=>{
  await free()
  await cmd('entry15b').waitFor()
  assert.equal(await cmd('duration13').inputValue(),'150')
  await cmd('entry15b').selectOption(plan)
  await cmd('redEntry15b').selectOption(redPlan)
  for(const [red,name] of [[false,c15?'pass15c':'ridge15b'],[true,'hook15b']]){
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
  assert.equal((await state()).config.entry,plan)
  assert.deepEqual(await p.evaluate(()=>raidTest.issues),[])
  await shot('cockpit')
  await p.keyboard.press('p');await tap('leave')
  await cmd('pilot').waitFor()
  await tap('auto');await phase('sortie')
  const {config:c}=await state()
  assert.equal(c.rules,version);assert.equal(c.limit,9000)
  assert.equal(c.entry,plan);assert.equal(c.redEntry,redPlan)
  assert.equal(c.team.length,2);assert.equal(c.rivals.length,2)
  for(const a of c.team)assert.equal(a.pack,c15?'PPRRRRSL':'PPDDSSFF')
  for(const a of c.rivals)assert.equal(a.pack,'MMMMSSLB')
  await step(840)
  await shot('tactical')
  await step(9000)
  assert.deepEqual(await p.evaluate(()=>raidTest.issues),[])
  await cmd('show13Skip').waitFor();await tap('show13Skip')
  await tap('board15');await shot('report')
  const report=await root.locator('.board15').innerText()
  assert.match(report,c15?/掠阵/:/越岭/)
  await root.locator('.board15 [data-slot="0"]').click()
  assert.match(await root.locator('.board15').innerText(),/回钩/)
  await tap('leave')
  await tap('library');await tap('filter3')
  await shot('reels')
  const fresh=root.locator('.archive13').filter({hasText:version})
  assert.equal(await fresh.count(),c15?6:5)
  let checkedCut=false
  for(let j=0;j<(c15?6:5);j++){
    await fresh.nth(j).getByRole('button',{name:'复盘',exact:true}).click()
    await cmd('board15').waitFor();assert.equal((await state()).config.rules,version)
    if(c15)await tap('board15')
    if(c15)for(const slot of [1,2,0,3]){
      await root.locator('.board15 [data-slot="'+slot+'"]').click()
      const cards=root.locator('.board15 .cuts15c button')
      if(await cards.count()){
        checkedCut=true
        if(j===0){
          await shot('moments')
          const at=Number(await cards.first().getAttribute('data-jump'))
          await cards.first().click();await phase('film');await step(5)
          const watch=await state()
          assert.equal(watch.flow.cam.focus,slot)
          assert(Math.abs(watch.tick-(Math.max(at-300,0)+5))<=2)
          await tap('analysis13');await tap('board15')
        }
        break
      }
    }
    if(c15)await tap('board15')
    await tap('done');await tap('exit')
    if(!await cmd('filter3').isVisible())await tap('library')
    await tap('filter3')
  }
  if(c15)assert.ok(checkedCut,'查看本局态势事件')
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

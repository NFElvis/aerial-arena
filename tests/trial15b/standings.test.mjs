import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {renderStandings,standingsData} from '../../tools/trial15b/standings.mjs'
import {schedule} from '../../tools/trial15b/judge.mjs'

const seats=[...'ABCD']
function fixture(){
  const models=['gemini-4-neon','gpt-6.2-sol','gpt-6.3-astra','deepseek-flash']
  const lineup={rules:'AA-R15B',players:Object.fromEntries(seats.map((id,i)=>[id,{model:models[i]}]))}
  const plan={entry:'cruise',pilots:['pilot.js','pilot.js'],kits:['falcon:classic:MMMMSSLB','wisp:stream:PPDDSSFF:twin']}
  const team={default:plan,maps:{fjord:{...plan,entry:'cover'}},sources:{'pilot.js':'NEVER_EMBED_SOURCE'}}
  const tag=createHash('sha256').update(JSON.stringify(team)+'\n').digest('hex')
  const sealed=Object.fromEntries(seats.map(id=>[id,{team,tag,notes:'NEVER_EMBED_NOTES'}]))
  const rows=schedule([1001,1002,1003,1004,1005,1006]).map(g=>{
    const {id,blue,red,map}=g,dir=String(id).padStart(3,'0')+'-'+blue+red+'-'+map
    const faults=[{side:blue,seat:2,tick:69,message:'pilot 无效 </script><script>throw 1000</script>'}]
    if(id===1)return {...g,winner:red,score:[0,1],faults}
    if(id===2)return {...g,winner:null,score:[0,0],faults:[...faults,{side:red,seat:0,tick:69,message:'违规'}]}
    const winner=id%7===0?null:id%3===0?blue:red
    return {...g,winner,score:winner?[+(winner===blue),+(winner===red)]:[.5,.5],
      tactics:{firstDamageTick:820,firstOutTick:1538,lastDamageTick:2500,firstHeadOn:id%3===0,comeback:id===3,
        crossfire:id%5===0?38:0,cover:id%7===0?19:0,headOn:id%3===0?79:0,dive:id%4===0?55:0,damage:200,missileDamage:140},
      run:{seconds:47.4,reason:'演练战果',planes:[0,1,2,3].map(i=>({id:i,jet:i===3||i===2?'wisp':'falcon',life:50,damage:70,outAt:null,byWeapon:{swift:20,classic:50},side:i===1||i===2?'blue':'red'}))},
      replay:{path:'games/'+dir+'/full.raid.json',sha256:createHash('sha256').update('{"simulated":true}').digest('hex')}}
  })
  function table(others){
    const result=seats.map(team=>{
      const record={team,games:0,points:0,wins:0,losses:0,draws:0,faults:0}
      for(const g of rows){
        if(g.blue!==team&&g.red!==team)continue
        if(!others.includes(team===g.blue?g.red:g.blue))continue
        const score=g.score[+(g.red===team)]
        record.games++;record.points+=score
        record[score===1?'wins':score?'draws':'losses']++
        if(g.faults?.some(f=>f.side===team))record.faults++
      }
      return record
    })
    return result.map(t=>({...t,rank:1+result.filter(o=>o.points>t.points).length}))
  }
  const report={mode:'rehearsal',games:252,rows,standings:table(seats),benchmarks:table([...'EFG'])}
  return [report,lineup,sealed]
}

function write(){
  const [report,lineup,sealed]=fixture(),root=mkdtempSync(join(tmpdir(),'AA 赛后战报 '))
  const save=(file,data)=>writeFileSync(join(root,file),JSON.stringify(data))
  save('lineup.json',lineup)
  mkdirSync(join(root,'results'))
  save('results/results.json',report)
  for(const id of seats){
    mkdirSync(join(root,'seats',id,'control'),{recursive:true})
    save('seats/'+id+'/control/sealed.json',sealed[id])
  }
  const file=renderStandings(root)
  return {root,file}
}

test('独立战报按主榜、陪测、对照分组，区分同帧双负、单方判负与平局，显示逐图配装',()=>{
  const data=standingsData(...fixture())
  assert.deepEqual(['main','benchmark','reference'].map(scope=>data.rows.filter(g=>g.scope===scope).length),[72,144,36])
  assert.equal(data.rows[0].faults[0].plane,2)
  assert.equal(data.rows[1].faults.length,2)
  assert.equal(data.rows[6].winner,null)
  assert.equal(data.rows[6].faults,undefined)
  assert.equal(data.players.A.maps.fjord.entry,'高低掩护')
  assert.equal(data.players.D.maps.city.kits[1].first,'叠羽')
  assert.equal(data.rows[2].first,13.67)
  assert.deepEqual(data.rows[2].planes[0].weapons,[['雨燕',20],['猎隼',50]])
  assert.equal(data.main.reduce((a,b)=>a+b.points,0),71)
  assert.equal(data.benchmark.reduce((a,b)=>a+b.games,0),144)
})
test('战报校验封卷、逐局、榜单和录像相对路径，拒绝错误数据',()=>{
  for(const alter of [
    ([r])=>{r.standings[1].points++},
    ([r])=>{r.rows[55].seed++},
    ([,lineup])=>{lineup.openingCommitment='f'.repeat(64)},
    ([r])=>{r.rows[57].replay.path='../not-a-replay'},
    ([r])=>{r.rows[117].score[0]=99},
    ([,,s])=>{s.A.tag='0'.repeat(64)},
    ([r])=>{r.rows.pop()}
  ]){
    const args=fixture();alter(args);assert.throws(()=>standingsData(...args))
  }
})
test('生成战报只新增本场战报.html，排除手记和代码，判罚文本作为数据处理',()=>{
  const {root,file}=write()
  assert.deepEqual(readdirSync(root).sort(),['lineup.json','results','seats','本场战报.html'])
  const html=readFileSync(file,'utf8')
  assert.doesNotMatch(html,/NEVER_EMBED|<script>throw 1000/)
  assert.match(html,/开发复盘\.html/)
  assert.match(html,/\\u003cscript\\u003ethrow 1000/)
  assert.equal(renderStandings(root),file)
  assert.equal(readFileSync(file,'utf8'),html)
})

test('离线战报的交叉筛选、换边、判罚、下载路径、局内事件和窄屏',{skip:!process.env.PLAYWRIGHT||!process.env.CHROME},async()=>{
  const {file,root}=write()
  const game=join(root,'results','games','003-AB-canyon')
  mkdirSync(game,{recursive:true})
  writeFileSync(join(game,'full.raid.json'),'{"simulated":true}')
  const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT).chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking']})
  try{
    const p=await browser.newPage({viewport:{width:1440,height:970}})
    await p.context().setOffline(true)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',req=>{if(req.url().startsWith('http'))errors.push(req.url())})
    await p.goto(pathToFileURL(file).href)
    p.setDefaultTimeout(3000)
    assert.equal(await p.locator('#demo').isVisible(),true)
    assert.equal(await p.locator('#list tbody tr').count(),252)
    assert.equal(await p.locator('#film .fault').count(),1)
    if(process.env.STANDINGS_SHOT)await p.screenshot({path:process.env.STANDINGS_SHOT,fullPage:true})
    await p.locator('#matrix button').first().click()
    assert.equal(await p.locator('#list tbody tr').count(),12)
    await p.getByRole('button',{name:'霜脊峡湾',exact:true}).click()
    assert.match(await p.locator('#plans').innerText(),/高低掩护/)
    await p.locator('#plans button').first().click()
    assert.equal(await p.locator('#list tbody tr').count(),6)
    await p.locator('#numbers button').first().click()
    assert.equal(await p.locator('#list tbody tr').count(),1)
    assert.match(await p.locator('#film').innerText(),/13.67 s/)
    assert.equal(await p.locator('#film a').getAttribute('href'),'results/games/003-AB-canyon/full.raid.json')
    await p.setInputFiles('#files',join(root,'results','games'))
    const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'下载录像',exact:true}).click()])
    assert.equal(download.suggestedFilename(),'003-AB-canyon.raid.json')
    assert.equal(readFileSync(await download.path(),'utf8'),'{"simulated":true}')
    writeFileSync(join(game,'full.raid.json'),'{"simulated":false}')
    await p.setInputFiles('#files',join(root,'results','games'))
    await p.getByRole('button',{name:'下载录像',exact:true}).click()
    await p.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('已取消下载'))
    await p.locator('#film').getByRole('button',{name:/换边/}).click()
    assert.equal(await p.locator('#list tbody tr').count(),2)
    assert.match(await p.locator('#film').innerText(),/#004/)
    await p.click('#reset')
    await p.selectOption('#feature','penalty')
    assert.equal(await p.locator('#list tbody tr').count(),2)
    await p.click('#row2')
    assert.equal(await p.locator('#film .fault').count(),2)
    assert.match(await p.locator('#film').innerText(),/双方判负/)
    assert.equal(await p.locator('#film a').getAttribute('href'),'results/games/002-BA-coast/result.json')
    await p.setViewportSize({width:390,height:844})
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})

// Rehearsal only. These fixtures intentionally use local pilots in isolated
// test seats. Neither the fixtures nor organiser credentials go in the kit.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdirSync,writeFileSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {unzipSync} from 'fflate'
import {host} from '../../tools/invite/server.mjs'
import {sha} from '../../tools/invite/draw.mjs'
import {fileName} from '../../tools/invite/verify.mjs'
import {read} from '../../tools/invite/io.mjs'
import {builtinPilot} from '../../tools/builtin-pilot.mjs'
import {hashFile} from '../../tools/invite/archive.mjs'

const run=promisify(execFile)
export async function node(cwd,args,code=0){
  try{
    const {stdout}=await run(process.execPath,args,{cwd,windowsHide:true,maxBuffer:4_000_000})
    assert.equal(code,0,'预期拒绝 '+args[1])
    return stdout
  }catch(e){
    if(e.code===code&&code!==0)return e.stderr+' '+e.stdout
    throw Error('选手端 '+args[1]+' 失败 '+String(e.stderr??e.message).slice(0,440))
  }
}
export async function request(app,op,args={},id,admin=!id,seat=id){
  const state=app.meet.state
  const key=seat?state.players[seat].token:state.admin
  return fetch(app.origin+(admin?'/manage':'/play'),{method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({op,args,id})})
}
export async function manage(app,op,args={}){
  const data=await (await request(app,op,args)).json()
  if(!data.ok)throw Error('管理员 '+op+' '+data.error)
  return data
}
function distribute(dir,id,seat){
  const files=unzipSync(readFileSync(join(dir,'deliver',id+'.zip')))
  assert.deepEqual(Object.keys(files).sort(),['NOTICE.txt','READY.md','arena.cjs','seat.json'])
  for(const [key,bytes]of Object.entries(files)){
    const file=join(seat,key)
    mkdirSync(dirname(file),{recursive:true});writeFileSync(file,bytes)
  }
}
async function runMatches(app,phase,total){
  await manage(app,'run',{phase})
  while(app.meet.job)await delay(150)
  assert.equal(app.meet.issue,'',phase+' '+app.meet.issue)
  const report=app.meet.state.reports[phase]
  assert.equal(report.games,total)
  const {url}=await manage(app,'ticket',{phase,kind:'index'})
  const index=await (await fetch(app.origin+url)).json()
  assert.equal((await fetch(app.origin+url)).status,400)
  assert.equal(index.rows.length,total)
  assert.equal(index.commit,app.meet.state.commitments[phase])
  if(phase==='first'){
    const {url}=await manage(app,'ticket',{phase,kind:'film',no:1})
    const film=await fetch(app.origin+url+'&silent=1')
    assert.equal(film.status,200)
    const text=await film.text()
    assert.ok(text.includes('id="inviteFilm"'))
    assert.ok(!text.includes(app.meet.state.admin))
  }
  return index
}
export async function exercise(dir,{name='mock',full=false,jobs=4,log=()=>{},bundle}={}){
  const mode=full?'demo':'quick',count=full?4:2
  const options={dir,name,count,mode,jobs,log,bundle}
  let app=await host(options)
  const seat=id=>join(dir,'private','fixtures',id)
  const play=(id,args,code)=>node(seat(id),['arena.cjs',...args.split(' ')],code)
  const sources=['gull','post','wick','bell'].map(builtinPilot)
  const savePilot=(id,src)=>writeFileSync(join(seat(id),'entrant.pilot.js'),src)
  const finalSources=[builtinPilot('wick'),sources[1],builtinPilot('post'),sources[3]]
  const ids=app.meet.state.config.seats
  let audit
  try{
    assert.equal(app.meet.state.stage,'ready')
    assert.equal((await request(app,'status',{},'A',true)).status,400)
    assert.equal((await request(app,'status',{},'B',false,'A')).status,400)
    assert.equal((await request(app,'ticket',{phase:'final',kind:'index'})).status,400)
    const boot=await (await fetch(app.origin+'/')).text()
    assert.ok(!boot.includes(app.meet.state.admin))
    await Promise.all(ids.map(async id=>{
      distribute(dir,id,seat(id))
      assert.match(await play(id,'env'),/环境正常/)
      await play(id,'begin',1)
      assert.equal(app.meet.status(id).began,null)
    }))
    log('isolated seats ready')
    await manage(app,'release')
    await Promise.all(ids.map(async(id,i)=>{
      await play(id,'begin')
      assert.equal(read(join(seat(id),'manifest.json')).kitHash,app.meet.state.kitHash)
      if(i===0){
        await play(id,'check')
        await play(id,'predict')
        await play(id,'practice --vs=v1-B',1)
        await play(id,'practice --vs=track --tapes --trace')
        await play(id,'practice --vs=self --other=examples/template.pilot.js')
        await play(id,'practice --vs=cross')
        assert.equal(app.meet.status(id).used,6)
      }
      const deadline=app.meet.status(id).deadline
      savePilot(id,sources[i])
      await play(id,'begin')
      assert.equal(app.meet.status(id).deadline,deadline)
      await play(id,'submit')
      if(i===0){
        savePilot(id,'broken')
        await play(id,'submit',2)
        savePilot(id,sources[i])
      }
      const hash=app.meet.status(id).receipt.hash
      assert.equal(hash,sha(sources[i]))
      await play(id,'seal '+hash)
      await play(id,'submit',1)
    }))
    log('initial submissions locked')
    const preflight=await runMatches(app,'first',full?288:4)
    const firstDir=join(dir,'reports','first')
    assert.equal(app.meet.state.stage,'intermission')
    await play('A','begin',1)
    const firstId=app.meet.state.session
    await app.close()
    app=await host(options)
    assert.equal(firstId,app.meet.state.session)
    await manage(app,'release')
    await Promise.all(ids.map(async(id,i)=>{
      await play(id,'begin')
      const mid=join(seat(id),'halftime')
      const rival=i===0?'B':'A'
      assert.equal(sha(readFileSync(join(mid,'index.json'))),sha(readFileSync(join(firstDir,'index.json'))))
      assert.equal(readdirSync(join(mid,'replays')).length,preflight.rows.length)
      assert.equal(existsSync(join(mid,'private')),false)
      assert.equal(readdirSync(mid,{recursive:true}).some(k=>k.endsWith('.pilot.js')),false)
      if(i===0){
        await play(id,'review halftime/index.json --pilot=B')
        await play(id,'review halftime/'+fileName(1)+' --at=1')
        await play(id,'fork halftime/'+fileName(1)+' --at=1.5 --side=red --steps=20')
        assert.equal(readdirSync(join(seat(id),'plans')).length,1)
        await play(id,'practice --vs=v1-A',1)
        await play(id,'practice --vs=v2-B',2)
      }
      const flags='practice --vs=v1-'+rival+' --map=pillars --seed=59 --trace --tapes'
      await play(id,flags)
      if(i===0){
        await play(id,flags)
        const last=readdirSync(join(seat(id),'practice')).filter(k=>k.startsWith('final-')).sort()
        assert.equal(last.length,2)
        assert.equal(await hashFile(join(seat(id),'practice',last[0],'report.json')),
          await hashFile(join(seat(id),'practice',last[1],'report.json')))
      }
      if(i%2===0){
        savePilot(id,finalSources[i])
        await play(id,'submit')
      }
      await play(id,'seal '+sha(finalSources[i]))
      assert.equal(!!app.meet.status(id).receipt.carry,i%2===1)
    }))
    log('mutual training completed, final programs locked')
    const standalone=(phase,folder)=>node(folder,['verify.cjs',app.meet.state.commitments[phase]]).then(output=>{
      assert.match(output,/已复核/);log('verified '+phase);return true
    })
    const checks=[]
    const check=(phase,folder)=>checks.push(standalone(phase,folder).then(()=>null,e=>e))
    check('first',join(seat('A'),'halftime'))
    const final=await runMatches(app,'final',full?1152:4)
    if(full){
      const results=final.scores.board.filter(r=>r.id==='B'||r.id==='C')
      const totals=results.map(({id,...score})=>score)
      assert.deepEqual(totals[0],totals[1],'两份相同程序必须同分同名次')
      log('identical entries tied '+results[0].points+' / '+results[1].points)
    }
    check('final',join(dir,'reports','final'))
    const compare=await runMatches(app,'compare',full?1152:16)
    check('compare',join(dir,'reports','compare'))
    const failed=(await Promise.all(checks)).find(Boolean)
    if(failed)throw failed
    audit={name,mode,count,first:preflight.rows.length,final:final.rows.length,compare:compare.rows.length,
      total:preflight.rows.length+final.rows.length+compare.rows.length,board:final.scores.board}
    assert.equal(app.meet.state.stage,'complete')
    assert.equal((await request(app,'run',{phase:'final'})).status,400)
    assert.equal((await request(app,'practice',{vs:'v1-A'},'B')).status,400)
    const sent=await manage(app,'ticket',{kind:'zip',phase:'first'})
    const bytes=Buffer.from(await (await fetch(app.origin+sent.url)).arrayBuffer())
    assert.equal(sha(bytes),app.meet.state.reports.first.packetHash)
  }finally{await app.close()}
  return audit
}

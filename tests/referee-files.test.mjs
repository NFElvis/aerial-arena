import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdtemp,writeFile,readdir,rm,mkdir} from 'node:fs/promises'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {join} from 'node:path'
import {format} from '../src/pilotFile.ts'
import {edition,rulesId} from '../src/contestRules.ts'
import {coachServer} from '../tools/coach-server.mjs'
import {once} from 'node:events'
import {holdouts,qualify,verifyQualifier} from '../tools/qualify.mjs'
import {coaches} from '../tools/pilot-lab.mjs'
import {roster} from '../src/challengers.ts'
const exec=promisify(execFile)
const meta={id:'case-a',callsign:'选手甲',author:'测评',jet:'falcon',gun:'heavy',pack:'MMSSLLFB',first:'horizon',engine:edition,rules:rulesId}
const a=format(meta,'function pilot(v){return v.time<3?{}:{fire:1}}')
const b=format({...meta,id:'case-b',callsign:'选手乙'},'function pilot(v){return {thrust:Math.random()}}')
async function area(t){
 await mkdir('.cache',{recursive:true})
 const dir=await mkdtemp('.cache/trial-test-')
 t.after(()=>rm(dir,{recursive:true,force:true}))
 return dir
}
test('命令行接入实际裁判，两图四局中途出错只判该席负，落盘后可查原赛及程序',async t=>{
 const dir=await area(t)
 const p=join(dir,'a.pilot.js'),q=join(dir,'b.pilot.js')
 await Promise.all([writeFile(p,a),writeFile(q,b)])
 const out=join(dir,'series'),verify='--verify='+out
 const command=async (path,...args)=>JSON.parse((await exec(process.execPath,[path,...args])).stdout)
 const run=await command('tools/duel.mjs',p,q,'2','--official','--maps=coast,city','--out='+out)
 assert.equal(run.scored,4)
 assert.equal(run.players[0].losses,4);assert.equal(run.players[0].penalties,4)
 assert.equal(run.players[1].points,12);assert.equal(run.pending,0)
 assert.equal((await command('tools/referee.mjs',verify)).verified,4)
 const log=JSON.parse(await readFile(join(out,'summary.json'),'utf8'))
 assert.deepEqual(log.rows.map(v=>v.decision.score.winner),[1,0,1,0])
 const path=join(out,log.rows[0].file)
 assert.ok((await command('tools/referee.mjs','--verify='+path,p,q)).rejudged)
 await writeFile(p,b)
 await assert.rejects(command('tools/referee.mjs','--verify='+path,p,q),/指纹/)
 assert.equal((await command('tools/referee.mjs','--verify='+path)).verified,1)
 await assert.rejects(command('tools/referee.mjs',p,q,'--out='+out),/目录须为空/)
 const path0=join(out,'fixtures.json'),start=await readFile(path0,'utf8')
 await writeFile(path0,start.replace('case-a','case-z'))
 await assert.rejects(command('tools/referee.mjs',verify),/原始赛程/)
 await writeFile(path0,start)
 log.totals.players[0].points=9
 await writeFile(join(out,'summary.json'),JSON.stringify(log))
 await assert.rejects(command('tools/referee.mjs',verify),/积分/)
})
test('独立包只给选手说明和客户端，现役陪练与固定靶都能换位，受保护的对手不会暴露',async t=>{
 const dir=await area(t)
 await exec(process.execPath,['tools/make-pilot-kit.mjs',dir])
 assert.deepEqual((await readdir(dir)).sort(),['PROMPT.txt','README.md','arena.cjs'])
 const client=await readFile(join(dir,'arena.cjs'),'utf8')
 assert.ok(!/function pilot\(|examples\/|\.\.\//.test(client))
 const app=coachServer(0)
 t.after(()=>{app.closeAllConnections();app.close()})
 await once(app,'listening')
 assert.equal(app.address().address,'127.0.0.1')
 const base='http://127.0.0.1:'+app.address().port
 const headers={'x-arena':rulesId,'content-type':'application/json'}
 const info=await (await fetch(base+'/info',{headers})).json()
 assert.deepEqual(info.coaches,['gull','wick','post'])
 assert.ok(!info.selfFields.includes('style'))
 const request=(vs,h=headers)=>fetch(base+'/practice',{method:'POST',headers:h,
   body:JSON.stringify({file:a,other:b,vs,trace:true,pairs:1,map:'coast',seed:12})})
 for(const vs of [...info.coaches,'track','weave','self']){
   const res=await request(vs)
   assert.equal(res.status,200)
   const result=await res.json()
   assert.equal(result.stats.games,2)
   assert.equal(result.stats.penalties,2)
   assert.equal(result.kit.missile,'horizon')
   assert.deepEqual(result.rows.map(r=>r.seat),[0,1])
   assert.ok(result.rows.every(r=>r.seconds===3&&r.trace.length))
   assert.ok(!/function pilot|source|control|\/examples/.test(JSON.stringify(result)))
 }
 assert.equal((await request('echo')).status,400)
 assert.equal((await request('gull',{...headers,origin:'https://example.org'})).status,403)
 assert.equal((await fetch(base+'/pilot.js',{headers})).status,404)
})
test('主办方只对战五名未公开陪练，六图换座可复核，遗漏或改写汇总应报错',async t=>{
 const dir=await area(t)
 assert.equal(holdouts.length,5)
 assert.deepEqual([...coaches,...holdouts].sort(),[...roster].sort())
 const pilot=join(dir,'待评测.pilot.js')
 await writeFile(pilot,a)
 const r=await qualify(pilot,{key:'1'.repeat(32),out:dir,log:()=>{}})
 assert.equal(r.complete,60)
 assert.equal(r.pending,0)
 assert.equal(r.overall.penalties,60)
 assert.equal(r.overall.losses,60)
 assert.equal(r.overall.points,0)
 await writeFile(pilot,b)
 assert.deepEqual(await verifyQualifier(r.dir),r)
 const report=join(r.dir,'战报.txt')
 assert.ok(!(await readFile(report,'utf8')).includes('function pilot'))
 await writeFile(report,'a')
 await assert.rejects(verifyQualifier(r.dir),/汇总/)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {compare} from '../../tools/trial15b/compare.mjs'

const trainer=process.env.TRIAL_ENGINE??resolve('dist/raid-practice-r15b/tools/raid/train.mjs')
const sha=s=>createHash('sha256').update(s).digest('hex')
const write=(p,o)=>writeFileSync(p,JSON.stringify(o)+'\n')
const read=p=>JSON.parse(readFileSync(p,'utf8'))
function setup(){
  const root=mkdtempSync(join(tmpdir(),'双机 演练 '))
  const history=join(root,'seats/A/control/history')
  mkdirSync(history,{recursive:true})
  const fake=(behavior,entry)=>({
    default:{entry,kits:['falcon:classic:MMMMSSLB','wisp:stream:PPDDSSFF:twin'],pilots:['p.js','p.js']},
    maps:{},sources:{'p.js':'function pilot(v){return '+behavior+'}'}
  })
  const snapshots=[fake('{up:-1,thrust:1,manual:true}','cruise'),fake('{up:.05,thrust:.1}','trail')]
  const [before,after]=snapshots.map((team,i)=>{
    const tag=sha(JSON.stringify(team)+'\n')
    write(join(history,tag+'.json'),{tag,team,at:1000+i,finish:!!i})
    return tag
  })
  write(join(root,'benchmarks.json'),{E:fake('{up:-1,thrust:-1}','cover')})
  return {root,history,before,after}
}

test('赛前关闭，路径、历史摘要、重复或歧义前缀不合规均拒绝',async()=>{
  const {root,history,before,after}=setup()
  const args=['A',before,after,'E']
  await assert.rejects(compare(root,...args),/尚未产生正式赛果/)
  write(join(root,'DEMO'),{})
  await assert.rejects(compare(root,'..',before,after,'E'),/参赛席/)
  await assert.rejects(compare(root,'A',before,after,'../'),/陪测席/)
  await assert.rejects(compare(root,'A','../trial',after,'E'),/十六进制/)
  await assert.rejects(compare(root,...args,2147483643),/开局/)
  await assert.rejects(compare(root,'A',after,before,'E'),/先后排列/)
  await assert.rejects(compare(root,'A',after,after,'E'),/不同的版本/)
  write(join(history,before.slice(0,12)+'0'.repeat(52)+'.json'),{})
  await assert.rejects(compare(root,'A',before.slice(0,12),after,'E'),/不唯一/)
  const file=join(history,before+'.json'),old=read(file)
  old.team.default.entry='cover';write(file,old)
  await assert.rejects(compare(root,...args),/摘要不匹配/)
  assert.ok(!existsSync(join(root,'analysis')))
})

test('赛后指纹错误拒绝导入，绝不执行非裁判代码',async()=>{
 const {root,before,after}=setup()
 mkdirSync(join(root,'results'))
 write(join(root,'results','results.json'),{games:252})
 mkdirSync(join(root,'referee'))
 writeFileSync(join(root,'referee/train.mjs'),'throw Error("forbidden")')
 writeFileSync(join(root,'referee/engine.mjs'),'throw Error("forbidden")')
 await assert.rejects(compare(root,'A',before,after,'E'),/独立练习包/)
 assert.ok(!existsSync(join(root,'analysis')))
})

test('命令行双机六图同条件复飞，24 份录像逐一校验，主办目录只新增 analysis',async()=>{
  const {root,before,after,history}=setup()
  mkdirSync(join(root,'referee'))
  write(join(root,'DEMO'),{})
  for(const file of ['train.mjs','engine.mjs'])copyFileSync(join(dirname(trainer),file),join(root,'referee',file))
  const orig=readdirSync(root)
  const {stdout}=await promisify(execFile)(process.execPath,['tools/trial15b/compare.mjs',root,'A',before.slice(0,10),after.slice(0,12),'E','9551'],{windowsHide:true})
  console.log(stdout)
  assert.deepEqual(readdirSync(root).filter(f=>f!=='analysis'),orig)
  assert.equal(readdirSync(history).length,2)
  const dirs=readdirSync(join(root,'analysis'));assert.equal(dirs.length,1)
  const dir=join(root,'analysis',dirs[0]),r=read(join(dir,'report.json'))
  assert.equal(r.demo,true);assert.equal(r.summary.early.games,12);assert.equal(r.summary.late.games,12)
  assert.equal(r.improved+r.worse+r.equal,12)
  assert.equal(r.pairs.length,12)
  assert.equal(readdirSync(dir).filter(n=>n.endsWith('.raid.json')).length,24)
  for(const [i,p] of r.pairs.entries()){
    assert.equal(p.seed,9551+(i>>1))
    assert.equal(p.side,i%2?'red':'blue')
    assert.equal(p.delta,p.late.score-p.early.score)
    for(const v of ['early','late']){
      const row=p[v],bytes=readFileSync(join(dir,row.file)),t=JSON.parse(bytes),c=t.config
      assert.equal(sha(bytes),row.sha256)
      assert.equal(t.signature,row.signature);assert.equal(t.format,'AA-R15B')
      assert.equal(c.limit,9000);assert.equal(c.map,p.map);assert.equal(c.seed,p.seed)
      assert.equal(p.side==='blue'?c.entry:c.redEntry,v==='early'?'cruise':'trail')
      assert.equal(p.side==='red'?c.entry:c.redEntry,'cover')
      assert.equal(c.team.length,2);assert.equal(c.rivals.length,2)
    }
  }
  const text=readFileSync(join(dir,'report.md'),'utf8')
  assert.match(text,/独立复飞/)
  assert.equal(r.pairs.filter(p=>p.delta===1).length,r.rescued)
  if(r.rescued>0)assert.match(text,/胜负逆转的剪辑索引/)
})

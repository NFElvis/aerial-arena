// Make a fresh, self-contained folder. Never include development transcripts,
// experimental submissions, private footage or a player's edited team files.
import {mkdirSync,copyFileSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {buildEngine} from '../train.mjs'
import assert from 'node:assert/strict'
const practice=process.argv.includes('--r15c1')
const [out,pack=practice?'dist/raid-practice-r15c1':'dist/R15C-kit',summary='.cache/study/report15c']=process.argv.slice(2).filter(x=>x!=='--r15c1')
if(!out)throw Error('需要新交付目录')
const base=resolve(out),game=practice?'dist/arena-r15c1/index.html':'dist/arena-r15c/index.html'
const engine=await buildEngine()
assert.ok(Buffer.from(engine).equals(readFileSync(join(pack,'tools/raid/engine.mjs'))))
const page=readFileSync(game,'utf8')
if(practice){
 assert.match(page,/R15C\.1 实战练习/)
 assert.doesNotMatch(page,/<(?:script|button) [^>]*id="(?:take|feature|reels)"/)
 assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(pack,'tools/raid/opponents.json')))).sort(),['pass','regular','ridge'])
}else{
 assert.match(page,/R15C 战术分化/)
 assert.equal(JSON.parse(readFileSync(join(summary,'R15C.json'))).current.all.n,288)
}
const kitFiles=['aa.mjs','terrain.mjs','target.js','entry.js','team.json','catalog.json','LICENSES.txt','给 AI 的驾驶指南.txt','先读我.md','引擎版本.txt','航线沙盘.html','tools/raid/train.mjs','tools/raid/engine.mjs','tools/raid/opponents.json']
for(const name of ['entry.js','target.js','aa.mjs'])assert.ok(readFileSync(join(pack,name)).equals(readFileSync('tools/raid/c15/'+name)))
const demo=JSON.parse(readFileSync(join(pack,'team.json')))
assert.deepEqual(demo.default.pilots,['entry.js','entry.js'])
const tapeDir='dist/raid-examples-r15c'
const films=practice?[]:readdirSync(tapeDir).filter(f=>f.endsWith('.raid.json')&&JSON.parse(readFileSync(join(tapeDir,f))).format==='AA-R15C')
assert.equal(films.length,practice?0:6)
mkdirSync(base)
for(const d of ['选手练习包','选手练习包/tools','选手练习包/tools/raid',...(practice?[]:['战斗录像','制作人验收'])])mkdirSync(join(base,d))
const list=[]
function put(from,name){
 const p=join(base,name)
 copyFileSync(from,p)
 list.push([name,createHash('sha256').update(readFileSync(p)).digest('hex')])
}
put(game,'苍穹竞技场.html')
if(!practice)put('dist/战术分化复盘.html','战术分化复盘.html')
for(const f of films)put(join(tapeDir,f),'战斗录像/'+f)
for(const f of kitFiles)put(join(pack,f),'选手练习包/'+f)
if(!practice){
  for(const f of ['R15C.json','换边对照.csv','分图选路.csv'])put(join(summary,f),'制作人验收/'+f)
  put('docs/raid/R15C.md','制作人验收/制作人复盘.md')
  put('docs/raid/R15C-PLAN.md','制作人验收/R15C-PLAN.md')
  put('docs/raid/TACTICS-RESULTS.md','制作人验收/TACTICS-RESULTS.md')
  put('tools/raid/c15/PLAY.txt','先看这里.txt')
  writeFileSync(join(base,'制作人验收/文件校验.json'),JSON.stringify(Object.fromEntries(list),null,2))
}
for(const [name,hash] of list)assert.equal(createHash('sha256').update(readFileSync(join(base,name))).digest('hex'),hash)
console.log(base,list.length,'files checked')

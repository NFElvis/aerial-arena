// Read-only check of the folder that will actually be moved or played.
// Run on a fresh delivery, before the user customises the editable files.
import {readFileSync,readdirSync,statSync,existsSync} from 'node:fs'
import {resolve,join,relative} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [folder,packagePath]=process.argv.slice(2)
if(!folder||!packagePath)throw Error('请指定成品目录和本轮干净练习包路径')
const out=resolve(folder),kit=join(out,'编队练习'),report=join(out,'实战复盘')
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const json=f=>JSON.parse(readFileSync(f,'utf8'))
const files=folder=>readdirSync(folder,{recursive:true}).filter(f=>statSync(join(folder,f)).isFile())
const same=(a,b)=>assert.equal(hash(a),hash(b),relative(out,a))
const app=join(out,'最后一课.html')
same(app,'dist/raid-r11/index.html')
const page=readFileSync(app,'utf8')
const reels=JSON.parse(page.split('id="reels">')[1].split('</script>')[0])
assert.equal(reels.length,8)
assert.deepEqual(reels.map(r=>r.format),['AA-R11','AA-R11','AA-R11','AA-R8','AA-R9','AA-R11','AA-R11','AA-R11'])
assert.equal(reels[7].config.rivals.length,3)
assert.equal(reels[7].config.team.length,3)
assert.equal(reels[5].config.seed,2401)
assert.equal(reels[6].config.seed,483932)
assert.ok(page.includes('相对炮口速度 1140')||page.includes('1140'))
assert.ok(!existsSync(join(kit,'练习记录')))
const designed=files(packagePath).filter(f=>!f.startsWith('练习记录')).sort()
assert.deepEqual(files(kit).sort(),designed)
for(const f of designed)same(join(kit,f),join(packagePath,f))
for(const name of ['红队','蓝队'])same(join(kit,'选手',name+'.js'),'examples/raid/flight.js')
const checksum=hash(join(kit,'tools/raid/engine.mjs'))
const program=hash('examples/raid/flight.js')
const data=json(join(report,'数据/summary.json'))
assert.equal(data.formation.length,15)
for(const {name,code,games} of data.formation){
  assert.equal(code,program);assert.equal(games,6)
  assert.equal(json(join(report,'数据','formation-'+name+'.json')).engineSha256,checksum)
}
for(const name of ['pair','heavy','laser','normal','adjusted','team','teamLaser']){
 const batch=json(join(report,'数据','hold11-'+name+'.json'))
 assert.equal(batch.engineSha256,checksum)
 for(const p of batch.pilots)assert.equal(p.sha256,hash(join(report,'程序',p.name)))
}
for(const f of ['实战复盘.html','画面/预警.jpg','画面/反咬.jpg','画面/六机.jpg'])assert.ok(statSync(join(report,f)).size>8000)
assert.ok(!files(out).some(f=>/\.(zip|tmp|log|env)$/i.test(f)))
const detail={files:files(out).length,bytes:files(out).reduce((n,f)=>n+statSync(join(out,f)).size,0),
 game:hash(app),kitFiles:designed.length,engine:checksum,reels:reels.length,recordings:files(join(report,'录像')).length,program}
console.log(JSON.stringify(detail))

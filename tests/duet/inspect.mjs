// Read-only preflight for a freshly issued Windows competition. No services,
// writes, seat activation or printing of private material.
import {readFileSync as read,existsSync,readdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
import {checkText,unwrap,pathFor} from '../../tools/duet/seal.mjs'
import {frozen} from '../../tools/frozen.mjs'
import {drills} from '../../tools/duet/roster.mjs'
import {sha} from '../../tools/invite/draw.mjs'
import {contentHash} from '../../tools/invite/bundle.mjs'
import {policy,limits,mode,totals,kitVersion} from '../../tools/duet/cup-policy.mjs'
import {sheetFor,makePrompts,readyCheck,recall} from '../../tools/duet/prompts.mjs'

const [event,folder]=process.argv.slice(2)
assert(folder&&/^[a-zA-Z0-9_-]+$/.test(event),'请提供赛号和工作区')
const root=fileURLToPath(new URL('../../',import.meta.url))
const host=resolve(folder),file=(base,name)=>join(base,...name.split('/'))
const info=JSON.parse(read(join(root,'versions','duets',event,'private/event.json'),'utf8'))
const ids=info.config.seats,count=ids.length
const issued=info.kitVersion??'06'
assert.equal(issued,kitVersion)
const prompts=makePrompts(count,issued),promptSheet=sheetFor(count,issued)
assert.deepEqual(info.config,policy(count))
assert.equal(info.format,'aa-cup-6')
const commitment=JSON.parse(read(join(host,'主办台','赛前承诺.txt'),'utf8'))
assert.deepEqual(commitment.edition,frozen)
assert.equal(info.judge.fingerprint,frozen.fingerprint)
assert.deepEqual(info.config.weights,{first:30,final:70})
assert(read(join(host,'主办台','公平约定.txt'),'utf8').includes('不暂停计时'))
assert.equal(info.judge.toolHash,sha(read(join(root,'versions','duets',event,'private/pilot-worker.cjs'))))
assert.equal(info.verifierHash,sha(read(join(root,'versions','duets',event,'private/verify.cjs'))))
assert.match(read(join(host,'主办台','一键办赛.cmd'),'utf8'),/cup-host\.mjs/)
assert.deepEqual(commitment.limits,limits)
assert.equal(read(join(host,'主办台','叫回提示词.txt'),'utf8').trim(),recall.trim())
assert.equal(commitment.kitVersion,info.kitVersion)
if(info.kitVersion)assert.match(read(join(host,'主办台','准备自动调度.cmd'),'utf8'),/cli\.mjs" panel /)
assert.equal(info.name,event)
assert.match(promptSheet,/第二轮 40 分钟，满 30 分钟后可封卷（最后 10 分钟）/)
assert.equal(limits.final.minutes,40)
assert.equal(limits.final.finishAfterMinutes,30)
assert.equal(info.stage,'first')
assert.equal(info.audit.length,0)
assert.deepEqual(info.locked,{})
assert.deepEqual(info.reports,{})
const instructions=read(join(host,'先看这里.html'),'utf8')
assert.match(instructions,/改版 40 分钟/)
assert.equal(read(join(host,'给参赛模型的提示词.txt'),'utf8').replaceAll('\r','').trim(),promptSheet.trim())
const checksums=read(join(host,'分发/核对版本.txt'),'utf8')
const active=read(process.execPath)
const hashes=[]
let schoolHash
for(const id of ids){
 const prefix='AA-Seat-'+id,dir=join(host,prefix)
 const archive=read(join(host,'分发',prefix+'.zip'))
 assert(checksums.includes(sha(archive)))
 const files=unzipSync(archive)
 for(const [p,bytes]of Object.entries(files)){
   assert(p.startsWith(prefix+'/')&&!p.includes('..')&&!p.includes(':')&&!p.includes('\\'))
   assert(Buffer.from(bytes).equals(read(file(host,p))),p)
 }
 for(const name of ['开始比赛.cmd','发令卡.html','使用方法.txt','Work/aa.cmd','Work/README.md','Work/arena.cjs',
   'Judge/node.exe','Judge/Node-LICENSE.txt','Judge/station.cjs','Judge/materials.bin','进阶/通用工具/接入.txt'])assert(files[prefix+'/'+name],name)
 for(const name of ['Judge/station.dat','Work/relay/live','Work/node.exe','Work/entrant.pilot.js','Work/halftime','Work/practice',
   '进阶/通用工具/连接示例.json','进阶/OpenCode/opencode.json'])assert(!existsSync(join(dir,name)),name)
 assert(!readdirSync(join(dir,'Return')).some(n=>n.endsWith('.aaresult')))
 assert(!readdirSync(join(dir,'Inbox')).some(n=>n.endsWith('.aamid')))
 const config=JSON.parse(read(join(dir,'Judge/station.json'),'utf8'))
 const signed=checkText(read(join(dir,'Judge/certificate.dat'),'utf8'),info.signer.pub)
 assert.equal(config.id,id)
 for(const obj of [config,signed,JSON.parse(read(join(dir,'Work/seat.json'),'utf8'))]){
   assert.equal(obj.kitVersion,info.kitVersion)
   assert.equal(obj.mode,mode)
   assert.deepEqual(obj.roster,ids)
   assert.equal(obj.personal,totals(count).personal)
   assert.deepEqual(obj.limits,limits)
 }
 assert.equal(signed.pub,info.seats[id].pub)
 assert.equal(signed.template,config.template)
 assert.equal(config.kitHash,info.kitHash)
 assert.equal(config.session,info.session)
 assert.deepEqual(config.commitments,info.commitments)
 assert.deepEqual(config.judge,info.judge)
 assert(read(join(dir,'Judge/node.exe')).equals(active))
 for(const [p,digest]of Object.entries(signed.files))assert.equal(sha(read(file(dir,p))),digest)
 const bundle=read(join(dir,'Judge/materials.bin'))
 assert.equal(sha(bundle),config.materials)
 hashes.push(sha(bundle))
 const materials=unzipSync(bundle)
 const json=k=>JSON.parse(Buffer.from(materials[k]).toString('utf8'))
 const bytes=k=>Buffer.from(materials[k]).toString('utf8')
 const manifest=json('manifest.json')
 delete materials['manifest.json']
 assert.equal(manifest.kitVersion,info.kitVersion)
 for(const [k,v] of Object.entries(frozen))assert.equal(manifest[k],v)
 assert.equal(manifest.kitHash,info.kitHash)
 assert.equal(manifest.format,'file-cup-6')
 assert.equal(manifest.materialsRevision,6)
 if(issued===kitVersion){
   assert.deepEqual(manifest.drills,drills)
   const roster=unwrap(read(join(dir,'Judge/coaches.dat')),pathFor(info.session,id,'coaches'),config.access,info.signer.pub)
   assert.deepEqual(Object.keys(roster).sort(),[...drills].sort())
   const hash=sha(JSON.stringify(roster))
   schoolHash??=hash
   assert.equal(hash,schoolHash,'各席名单或陪练程序不一致')
   for(const key of drills){
     assert(bytes('START.md').includes(key))
     assert(!Object.values(materials).some(b=>Buffer.from(b).includes(roster[key])))
   }
   assert.doesNotMatch(bytes('START.md'),/--vs=(track|weave|cross|extend)\b/)
 }
 assert.equal(manifest.toolHash,info.judge.toolHash)
 assert.equal(sha(read(join(dir,'Judge/pilot-worker.cjs'))),manifest.toolHash)
 assert.equal(json('data/aircraft.json').volt.roll,1.37)
 assert.equal(json('data/weapons.json').main.heavy.beat,45)
 assert.equal(json('data/weapons.json').main.heavy.nominalDamage,14)
 assert.match(bytes('examples/template.pilot.js'),/engine: 0\.35\.5/)
 assert.match(bytes('examples/template.pilot.js'),/rules: arena-1v1-r7/)
 assert.match(bytes('RULES.md'),/有人命中就加时 30 秒，无人命中就平局，各得 1 分/)
 assert.match(bytes('RULES.md'),/双方全程无损.*0 分/)
 assert.doesNotMatch(bytes('RULES.md'),/该方机况领先/)
 assert.match(bytes('RULES.md'),/一条裁判练习队列/)
 assert.equal(json('data/tools.json').division,'A')
 assert.equal(json('data/response.json').rows.length,15)
 assert(!bytes('RULES.md').includes('公开全场首轮回放'))
 for(const k of ['PHYSICS.md','reference/core.ts','reference/aero.ts','reference/rigidBody.ts','data/tools.json'])assert(materials[k])
 assert.equal(manifest.mode,mode)
 assert.deepEqual(manifest.limits,limits)
 for(const text of [bytes('START.md'),bytes('RULES.md'),read(join(dir,'Work/README.md'),'utf8')]){
   assert.match(text,/50 分钟/);assert.match(text,/40 分钟，满 30 分钟/);assert.match(text,/canFinish/)
   assert.doesNotMatch(text,/满 27 分钟|最后 180 秒|\{(?:first|final)\./)
 }
 assert.equal(contentHash({...materials,'arena.cjs':read(join(dir,'Work/arena.cjs'))}),info.kitHash)
 for(const [p,code]of Object.entries(materials)){
   assert.equal(sha(code),manifest.files[p])
   assert(!/coach|opponent|^private|\.exe$|\.map$|fixture.*\.js$/i.test(p),p)
   if(p.endsWith('.md'))assert(!/900 局|450 局|90 分钟|必须.*Codex|必须.*OpenCode/.test(bytes(p)),p)
 }
 assert.equal(sha(bytes('examples/template.pilot.js').replace('id: pilot.local','id: pilot.local.'+id)),config.template)
 assert.equal(json('data/trials.json').bench.length,75)
 assert.equal(Object.keys(json('data/maps.json').maps).length,6)
 assert.equal(json('examples/demo.sortie.json').record.format,'aerial-sortie-1')
 for(const fn of ['RULES.md','FLIGHT.md','CONTROLS.md','EXPERIMENTS.md','START.md','viewer.html','physics.cjs'])assert(materials[fn])
 for(const fn of ['START.md','FLIGHT.md','CONTROLS.md','EXPERIMENTS.md'])assert(bytes(fn).includes('selftest'))
 assert(!Object.values(json('data/aircraft.json')).some(a=>'note' in a))
 assert(!json('data/weapons.json').board.some(a=>'note' in a))
 assert(!Object.values(json('data/weapons.json').main).some(a=>'description' in a))
 for(const key of ['使用方法.txt','进阶/通用工具/接入.txt','进阶/OpenCode/AGENTS.md']){
   const text=read(file(dir,key),'utf8')
   assert.match(text,/满 30 分钟/)
   assert.doesNotMatch(text,/满 27 分钟|\{(?:first|final)\./)
 }
 const card=read(join(dir,'发令卡.html'),'utf8')
 for(const p of [...prompts.map(p=>p.body),readyCheck,recall])assert(instructions.includes(p)&&card.includes(p))
 console.log(id,'档案检查通过，文件',Object.keys(files).length,'材料',Object.keys(materials).length,'压缩包 MiB',(archive.length/1048576).toFixed(1))
}
assert.equal(new Set(hashes).size,1)
assert.equal(new Set(ids.map(k=>info.seats[k].pub)).size,count)
console.log(count+' 席独立，共用材料完全一致，均未开钟。',info.kitHash)

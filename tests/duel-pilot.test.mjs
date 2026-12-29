import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {promisify} from 'node:util'
import {format,parse} from '../src/pilotFile.ts'

const run=promisify(execFile)
const a={id:'demo.a',callsign:'白鹞',author:'demo',jet:'raven',gun:'classic',pack:'MMSSFF--',engine:'0.31.1'}
const b={...a,id:'demo.b',callsign:'海燕',jet:'volt',gun:'laser',pack:'PPSSLLBB'}

// Each program checks the actual observation on both seats. Only A descends.
function program({jet,gun,pack},descend){
  return `function pilot({loadout}){
    if(loadout.jet!=='${jet}'||loadout.primary!=='${gun}'||loadout.pack!=='${pack}')
      throw Error('装备没有跟随选手')
    return ${descend?'{up:-1,lowAssist:false}':'{}'}
  }`
}

test('duel 两局换边时装备与计分跟随选手，旧程序仍用命令行配置',async t=>{
  await mkdir('.cache',{recursive:true})
  const dir=await mkdtemp('.cache/pilots-')
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const left=dir+'/a.pilot.js',right=dir+'/b.pilot.js'
  const duel=async(...args)=>JSON.parse((await run(process.execPath,['tools/duel.mjs',left,right,'2',...args])).stdout)
  const first=format(a,program(a,true)),second=format(b,program(b,false))
  await writeFile(left,first)
  await writeFile(right,second)
  const files=await duel('--jet=wisp','--gun=heavy')
  assert.deepEqual(files.wins,[0,2])
  assert.equal(files.fleet,'E8')
  const e7=await duel('--fleet=E7')
  assert.equal(e7.fleet,'E7')
  assert.deepEqual(e7.wins,files.wins)
  const e6=await duel('--fleet=E6')
  assert.equal(e6.fleet,'E6')
  assert.deepEqual(e6.wins,files.wins)
  const e5=await duel('--fleet=E5')
  assert.equal(e5.fleet,'E5')
  assert.deepEqual(e5.wins,files.wins)
  const e4=await duel('--fleet=E4')
  assert.equal(e4.fleet,'E4')
  assert.deepEqual(e4.wins,files.wins)
  const entry=await duel('--fleet=E3')
  assert.equal(entry.fleet,'E3')
  assert.deepEqual(entry.wins,files.wins)
  const previous=await duel('--fleet=E2')
  assert.equal(previous.fleet,'E2')
  assert.deepEqual(previous.wins,files.wins)
  const earlier=await duel('--fleet=E1')
  assert.equal(earlier.fleet,'E1')
  assert.deepEqual(earlier.wins,files.wins)
  const original=await duel('--fleet=C1')
  assert.equal(original.fleet,'C1')
  assert.deepEqual(original.wins,files.wins)
  assert.equal(files.setup.red.missile,'swift')
  assert.deepEqual(files.pilots,[{identity:'id:demo.a',sha256:(await parse(first)).sha256},
    {identity:'id:demo.b',sha256:(await parse(second)).sha256}])

  await writeFile(right,program(b,false))
  const mixed=await duel('--jet=volt','--gun=laser','--pack=PPSSLLBB')
  assert.deepEqual(mixed.setup,files.setup)
  assert.equal(mixed.pilots[1],null)
  await writeFile(left,program(a,true))
  const legacy=await duel('--jet=raven','--pack=MMSSFF--','--red_jet=volt','--red_gun=laser','--red_pack=PPSSLLBB')
  const {pilots,...expected}=files
  assert.deepEqual(legacy,expected)

  await writeFile(left,'throw Error("不应先运行另一方")')
  await writeFile(right,second.replace('jet: volt','jet: unknown'))
  await assert.rejects(duel(),/b\.pilot\.js .*jet/)
})

// Check original, independent recordings without modifying their files.
import {readFileSync,statSync,readdirSync} from 'node:fs'
import {join,basename} from 'node:path'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine} from './train.mjs'
const e=await loadEngine(await buildEngine())
const files=process.argv.slice(2).flatMap(f=>statSync(f).isDirectory()?readdirSync(f).filter(n=>n.endsWith('.raid.json')).map(n=>join(f,n)):[f])
if(!files.length)throw Error('请指定录像文件或所在目录')
let steps=0
for(const file of files){
 const tape=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
 try{
  const film=new e.Projection(tape)
  assert.ok(film.index())
  const last=film.state
  const extract=s=>[s.tick,s.winner,s.reason,s.p.map(p=>[p.x,p.y,p.z,p.life,p.shots,p.rockets]),s.damage,s.friendly]
  const end=extract(last)
  assert.equal(last.tick,tape.ticks)
  for(const f of [.72,.08,.5,0,1])film.seek(Math.floor(tape.ticks*f))
  assert.deepEqual(extract(film.state),end)
  steps+=last.tick
  console.log(basename(file),tape.format,tape.ticks,tape.signature,last.winner??'片段')
 }catch(err){console.error('复核失败',basename(file),String(err.message).slice(0,260));process.exitCode=1}
}
console.log('共',files.length,'份原录像，复核',steps,'步。')

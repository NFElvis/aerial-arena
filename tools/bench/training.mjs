// Time whole, ordered trajectories in the public SDK. This benchmark
// never submits a program or uses a private draw. Pass a known checkout of
// the original sources to also measure its generated physics.cjs.
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir,cpus} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {arenaIds} from '../../src/catalog.ts'
import {artifacts} from '../duet/pack.mjs'
import {capacity} from '../invite/parallel.mjs'
import {sha} from '../invite/draw.mjs'

const args=process.argv.slice(2)
if(args.some(arg=>!/^--(baseline|extra)=.+/.test(arg)))
  throw Error('用法　node tools/bench/training.mjs [--baseline=原版源码目录] [--extra=其他版本的physics.cjs]')
const baseline=args.find(arg=>arg.startsWith('--baseline='))?.slice(11)
const extra=args.filter(arg=>arg.startsWith('--extra=')).map(arg=>resolve(arg.slice(8)))
const require=createRequire(import.meta.url)
const temp=mkdtempSync(join(tmpdir(),'trials-'))
async function load(build,name){
  const file=join(temp,name+'.cjs')
  const kit=await build()
  writeFileSync(file,kit.info['physics.cjs'])
  return require(file)
}

function trials(round){
  return Array.from({length:768},(_,i)=>{
    const seed=41+i+round*768,map=arenaIds[seed%arenaIds.length]
    return {options:{map,seed},plan:[{steps:120,blue:{right:.49*Math.sin(seed),up:.21,thrust:.5},
      red:{pointer:{right:Math.cos(seed),up:.06},thrust:.55}}]}
  })
}
const serial=lab=>jobs=>jobs.map(({options,plan})=>lab.branch(lab.start(options),plan))
const median=a=>a.slice(1).sort((x,y)=>x-y)[1]
const total=a=>a.reduce((x,y)=>x+y,0)

const pools=[]
try{
  console.log(process.version,process.platform,cpus()[0].model,capacity(),'workers, 6 maps, 768 trajectories per batch')
  const methods=[]
  if(baseline){
    const {artifacts:build}=await import(pathToFileURL(resolve(baseline,'tools/duet/pack.mjs')))
    methods.push(['baseline',serial(await load(build,'baseline'))])
  }
  for(const [i,lab]of [await load(artifacts,'current'),...extra.map(file=>require(file))].entries()){
    const label=(i?'extra-'+i:'current')+'-'+(lab.backend??'js')
    methods.push([label,serial(lab)])
    if(i&&typeof lab.createPool!=='function')continue
    const pool=lab.createPool()
    pools.push(pool)
    methods.push([label+'-pool',pool.run])
  }
  const times=methods.map(()=>[])
  for(const round of [0,1,2,3]){
    const input=trials(round)
    let expected
    for(const [j,[name,run]]of methods.entries()){
      const start=performance.now()
      const results=await run(input)
      const duration=performance.now()-start
      const ticks=results.reduce((n,r)=>n+r.state.tick,0)
      const digest=sha(JSON.stringify(results))
      assert.ok(ticks>0)
      expected??=digest
      assert.equal(digest,expected)
      times[j].push(duration)
      console.log(round?'warm '+round:'cold',name,duration.toFixed(1)+' ms',ticks+' ticks',digest.slice(0,16))
    }
  }
  for(const [i,[name]]of methods.entries()){
    const t=times[i],b=times[0]
    console.log(name,'cold',(b[0]/t[0]).toFixed(2)+'x','warm median',median(t).toFixed(1)+' ms',
      (median(b)/median(t)).toFixed(2)+'x','total',(total(b)/total(t)).toFixed(2)+'x')
  }
}finally{
  await Promise.all(pools.map(pool=>pool.close()))
  rmSync(temp,{recursive:true,force:true,maxRetries:3})
}

// Run from the repository root with Node 24. No rendering or sound.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {availableParallelism} from 'node:os'
import {parseArgs} from 'node:util'
import {jetIds} from '../src/fleet.ts'
import {defaultPack,parsePack,primaryIds} from '../src/payload.ts'
import {aces,aceRef,schedule,sources,tiers} from './probes/matches.mjs'
import {run} from './probes/run.mjs'

const string={type:'string'},flag={type:'boolean'}
const {values:q}=parseArgs({options:{
  rounds:string,workers:string,offset:string,jet:string,gun:string,pack:string,
  aces:string,save:string,read:string,watch:flag,direct:flag,help:flag
}})
if(q.help){
  console.log(`node tools/probes.mjs [--rounds=20] [--offset=200] [--workers=12]
  每轮六图换边，每图一个新开局。--jet=falcon --gun=classic --pack=MMMMSSLB 两边同配
  --aces=<本地提交或分支> 默认锁定 astra/aces 的 4e46466。files 读取 examples/aces，none 跳过王牌
  --direct 仅加测胆小鬼、平流层居民直接对五名王牌
  --save=文件.json 保存逐局统计与分类特征，--read=文件.json 复算表格
  --watch 仅启动本机静音观战服务，详见 docs/reports/probes.md`)
}else if(q.watch){
  const {watch}=await import('./probes/watch.mjs')
  watch(sources('none'))
}else{
  const data=q.read?JSON.parse(readFileSync(q.read,'utf8')):await race()
  const {report}=await import('./probes/report.mjs')
  report(data)
}

function integer(v,min,max){
  const n=Number(v)
  if(!Number.isInteger(n)||n<min||n>max)throw Error('参数超出范围 '+v)
  return n
}
function defaultAces(){
  if(spawnSync('git',['cat-file','-e',aceRef],{stdio:'ignore'}).status===0)return aceRef
  if(aces.every(id=>existsSync('examples/aces/'+id+'.pilot.js')))return 'files'
  console.error('缺少王牌提交和本地文件，本次仅比较三档内置与八个探针。')
  return 'none'
}
async function race(){
  const rounds=integer(q.rounds??20,1,1000),offset=integer(q.offset??200,0,1000000)
  const workers=integer(q.workers??Math.min(12,availableParallelism()),1,64)
  const kit={jet:q.jet??'falcon',gun:q.gun??'classic',pack:parsePack(q.pack??defaultPack)}
  if(!kit.pack||!jetIds.includes(kit.jet)||!primaryIds.includes(kit.gun))throw Error('无效的机型或整备')
  const ref=q.aces??defaultAces()
  if(!ref||ref.startsWith('-'))throw Error('无效的王牌来源')
  if(q.direct&&ref==='none')throw Error('直接对战需要五名王牌')
  const scripts=sources(ref),ids=q.direct?['coward','ceiling']:[...tiers,...Object.keys(scripts)]
  const jobs=schedule(rounds,ids,offset,q.direct?aces:tiers)
  console.error(jobs.length+' 局，'+workers+' 个工作线程，王牌来源 '+ref)
  const rows=await run(jobs,scripts,kit,workers)
  const data={rounds,offset,ids,ref,kit,rows,direct:q.direct}
  if(q.save)writeFileSync(q.save,JSON.stringify(data)+'\n')
  return data
}

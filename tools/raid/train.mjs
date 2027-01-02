// R1 local practice. Run "node tools/raid/train.mjs --help" in the game root.
import {parseArgs} from 'node:util'
import {availableParallelism} from 'node:os'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve,dirname,basename} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {isEntry,tactical} from '../../src/raid/rules.ts'
import {HZ,BRAIN,LIMIT} from '../../src/contestRules.ts'
import {arenaIds,arenas} from '../../src/catalog.ts'
import {fleet,jetIds} from '../../src/fleet.ts'
import {glyph,isSpecial,parsePack,primaryIds,packed} from '../../src/payload.ts'

const root=fileURLToPath(new URL('../../',import.meta.url))
const round=x=>+x.toFixed(3)
const digest=text=>createHash('sha256').update(text).digest('hex')
const help=`R1 编队练习 · Node.js 24
node tools/raid/train.mjs --games 100 --workers 6 --seed 2401 --out .cache/r1.json
node tools/raid/train.mjs --games 5 --pilot1 examples/raid/leader.js --pilot2 examples/raid/wing.js --replay 2401 --save .cache/2401.raid.json
--games  1 至 10000，默认 12 局。--seed 为第一局编号，逐局加一。
--workers  并行数 1 至 16，默认最多 6。--team 为挑战方机数，默认 2，支持 1 至 3。
--map  R13 至 R15C 自由对战可选 coast（云岬，默认）、canyon、fjord、city、caldera、pillars，R15B、R15C 默认 150 秒，旧版默认 240 秒，最长 360 秒。
--red 1..3  R11 起支持普通编队对战。--team 为蓝队，--red 为红队。--redKit1、--redPilot1 等指定红方各机。\n--boss  spar 普通逆翎、ace 王牌（默认）、elite 强化王牌。
--rules  R1 历史规则（源码默认），R2 日蚀行动，R3 黑日决战，R4 最后一课，R5 迎头决战，R6 余烬，R7 余烬迎击，R8 逆转，R9 破局，R10 协同纪元，R11 破阵，R12 回锋，R13 全域空战，R14 并肩作战，R15 空战兵棋，R15B 双机战术。R15C 战术分化。
  R14 至 R15C 指定 --red 进入自由对战，省略时默认挑战云岬余烬，时限 1 至 240 秒，默认 240 秒。
--entry / --redEntry  R15B 起普通战多机一侧的进场队形，cruise 并列进场（默认）、cover 高低掩护、pincer 两翼展开、trail 前后梯次。R15C 另有 left 左侧分进、right 右侧分进、mask 依地展开。
--kit1 falcon:classic:MMMMSSLB  指定第 1 席机型、主炮和挂载，也可用 --kit2、--kit3。
  可在挂载后加首选导弹，例如 --kit1 falcon:classic:MMSSLLBB:horizon，指定已挂载的长空。
--all 文件.js  R11 起一份程序启用整个蓝队，--redAll 文件.js 启用红队。单席参数优先。\n--pilot1 文件.js  指定长机程序，僚机用 --pilot2、--pilot3。省略的席位使用内置驾驶。
--out 数据.json  保存汇总和逐局明细。--save 录像.raid.json  保存指定开局的回放。
--replay  开局编号，须在本批内，默认保存首局。--seconds  R8 至 R12 最长及默认时限 240 秒，R1–R7 最长 180 秒、默认 150 秒。
详见 docs/raid/选手练习.md。仅用于练习，不计正式赛果。`

function number(name,s,min,max){
  const n=Number(s)
  if(!/^\d+$/.test(String(s))||!Number.isSafeInteger(n)||n<min||n>max)
    throw Error('--'+name+' 请使用 '+min+' 至 '+max+' 的整数')
  return n
}
const defaults=['falcon:classic:MMMMSSLB','volt:stream:MMMMSSLB','wisp:heavy:MMMMSSLB']
function kit(spec){
  const [jet,gun,board,first,...extra]=spec.split(':')
  const pack=parsePack(board)
  if(extra.length||!jetIds.includes(jet)||!primaryIds.includes(gun)||!pack)
    throw Error('无效配装 '+spec+'，示例 falcon:classic:MMMMSSLB')
  if(first!==undefined&&(!isSpecial(first)||!pack.includes(glyph[first])))
    throw Error('首选导弹必须已挂载，示例 falcon:classic:MMSSLLBB:horizon')
  return packed({jet,gun,missile:first??'standard'},pack)
}
export async function settings(args){
  const strings=['games','workers','seed','team','seconds','boss','out','save','replay','rules','map',
    'kit1','kit2','kit3','pilot1','pilot2','pilot3','all','redAll','red','redKit1','redKit2','redKit3','redPilot1','redPilot2','redPilot3','entry','redEntry']
  const options=Object.fromEntries(strings.map(k=>[k,{type:'string'}]))
  const {values:v}=parseArgs({args,options})
  const games=number('games',v.games??12,1,10000)
  const workers=Math.min(games,number('workers',v.workers??Math.max(1,Math.min(6,availableParallelism()-2)),1,16))
  const seed=number('seed',v.seed??2401,1,2147483648-games)
  const count=number('team',v.team??2,1,3)
  const red=v.red===undefined?0:number('red',v.red,1,3)
  const boss=v.boss??(red?'spar':'ace')
  const rules=v.rules??'R1'
  if(!['R1','R2','R3','R4','R5','R6','R7','R8','R9','R10','R11','R12','R13','R14','R15','R15B','R15C'].includes(rules))throw Error('--rules 仅支持 R1 至 R15C')
  if(!['ace','elite','spar'].includes(boss))throw Error('--boss 仅支持 spar、ace 和 elite')
  const maps=(rules==='R13'||rules==='R14'||rules==='R15'||tactical(rules))&&red>0
  const formation=['R11','R12','R13','R14','R15','R15B','R15C'].includes(rules)
  if(rules==='R13'&&!red)throw Error('R13 自由对战须指定 --red 1..3，挑战余烬请选择 --rules R12')
  if((rules==='R14'||rules==='R15'||tactical(rules))&&!red){
    if(v.map!==undefined&&v.map!=='coast')throw Error(rules+' 无红队时 --map 只可使用 coast（云岬）')
  }else if(v.map!==undefined&&(!maps||!arenaIds.includes(v.map)))throw Error('--map 需 R13 至 R15C 普通对战，战区可选 '+arenaIds.join('、'))
  if(red&&(!formation||boss!=='spar'))throw Error('普通编队战请使用 --rules R11 至 R15C --red 1..3，不设王牌难度')
  const rivals=Array.from({length:red},(_,i)=>kit(v['redKit'+(i+1)]??defaults[i]))
  const extended=rules==='R8'||rules==='R9'||rules==='R10'||formation
  for(const [field,n] of [['entry',count],['redEntry',red]])
    if(v[field]!==undefined&&(!tactical(rules)||!red||n<2||!isEntry(v[field],rules==='R15C')))throw Error('--'+field+' 仅用于 R15B 起的普通战多机编队，请核对版本和队形')
  const limit=number('seconds',v.seconds??(tactical(rules)&&red?150:extended?240:LIMIT/HZ),1,maps?360:extended?240:180)*HZ
  const team=Array.from({length:count},(_,i)=>kit(v['kit'+(i+1)]??defaults[i]))
  if(v.replay!==undefined&&!v.save)throw Error('--replay 需一同指定 --save 录像.raid.json')
  const replay=v.save?number('replay',v.replay??seed,seed,seed+games-1):null
  for(const key of ['out','save'])if(v[key]!==undefined&&!/\.json$/i.test(v[key]))throw Error('--'+key+' 的文件名请以 .json 结尾')
  if(v.save&&v.out&&resolve(v.save).toLowerCase()===resolve(v.out).toLowerCase())throw Error('逐局数据和录像请分开保存')
  if((v.all||v.redAll)&&!formation)throw Error('整队配置需要 R11 至 R15C')
  if(v.redAll&&!red)throw Error('--redAll 需要 --red 1..3')
  const pilots=[],sources=new Map()
  for(const opponent of [false,true])for(let seat=1;seat<=3;seat++){
    const file=v[(opponent?'redPilot':'pilot')+seat]??(seat<=(opponent?red:count)?(opponent?v.redAll:v.all):undefined)
    const id=opponent?(seat===1?0:count+seat-1):seat
    if(seat>(opponent?red:count)&&(file!==undefined||v[(opponent?'redKit':'kit')+seat]!==undefined))throw Error('未启用第 '+seat+' 席，请核对 '+(opponent?'--red':'--team'))
    if(file===undefined)continue
    if(!/\.js$/i.test(file))throw Error('请提供 .js 选手程序')
    const source=sources.get(file)??await readFile(file,'utf8')
    sources.set(file,source)
    if(!source.trim()||source.length>32768)throw Error('第 '+id+' 席程序长度须为 1 至 32768 个字符')
    pilots.push({id,source,name:basename(file),sha256:digest(source)})
  }
  return {config:{seed,team,boss,limit,...(v.entry?{entry:v.entry}:{}),...(v.redEntry?{redEntry:v.redEntry}:{}),...(maps?{map:v.map??'coast'}:{}),...(red?{rivals}:{}),...(rules!=='R1'?{rules}:{})},pilots,replay,games,workers,out:v.out,save:v.save}
}

// Build once. All threads use the same in-memory engine snapshot even if a
// pilot edits the source tree while the batch is running.
export async function buildEngine(){
  const [{build},{raidPhysics}]=await Promise.all([import('esbuild'),import('./physics-plugin.mjs')])
  const r=await build({absWorkingDir:root,stdin:{loader:'ts',resolveDir:root,
    contents:"export {createRaid,senseRaid,stepRaid} from './src/raid/sim.ts'; export {Recorder,Projection} from './src/raid/tape.ts'; export {rookiePilot} from './src/raid/rookiePilot.ts'"},
    plugins:[raidPhysics],bundle:true,write:false,format:'esm',target:'es2022',minify:true})
  return r.outputFiles[0].contents
}
export async function loadEngine(bytes){
  return import('data:text/javascript;base64,'+Buffer.from(bytes).toString('base64'))
}

export async function play(engine,config,pilots,save=false){
  const s=engine.createRaid(config), recorder=save?new engine.Recorder(config):null
  const seats=[],overrides=pilots.length?new Array(s.p.length):undefined
  const eventCounts={},weapons=s.p.map(()=>({})),parts=s.p.map(()=>({})),outAt=s.p.map(()=>null)
  let first=null
  try{
    if(pilots.length){
      const {openPilot}=await import('./pilot.mjs')
      for(const {id,source} of pilots){
        try{seats.push({id,vm:await openPilot(source,config.seed,id,config.rules)})}
        catch(e){throw Error('第 '+id+' 席初始化失败，'+e.message)}
      }
    }
    while(s.winner===null){
      if(s.tick>=config.limit)throw Error('已超过对局时限，未结算')
      if(overrides&&s.tick%BRAIN===0){
        for(const {id,vm} of seats){
          try{overrides[id]=s.p[id].life>0?vm.tick(engine.senseRaid(s,id)):undefined}
          catch(e){throw Error('第 '+id+' 席 '+s.tick+' 帧，'+e.message)}
        }
      }
      engine.stepRaid(s,overrides)
      if(recorder)recorder.append(s)
      for(const event of s.events){
        eventCounts[event.type]=(eventCounts[event.type]??0)+1
        if(event.type==='hit'){
          first??=s.tick
          if(config.rivals?s.sides[event.actor]!==s.sides[event.target]:event.actor===0||event.target===0){
            // Use only actual damage to the opposing side. Friendly fire and
            // any overkill are excluded from weapon and component totals.
            const w=weapons[event.actor],p=parts[event.actor]
            const key=event.weapon??'other',part=event.detail??'other'
            w[key]=(w[key]??0)+(event.value??0)
            p[part]=(p[part]??0)+(event.value??0)
          }
        }
      }
      for(let j=0;j<s.p.length;j++)if(s.p[j].life<=0&&outAt[j]===null)outAt[j]=s.tick
    }
    for(const p of s.p)if(!Number.isFinite(p.x+p.y+p.z+p.speed+p.life))throw Error('机体状态异常')
    const row={seed:config.seed,winner:s.winner,reason:s.reason,ticks:s.tick,seconds:round(s.tick/HZ),
      firstHitTick:first,alive:s.p.slice(1,config.team.length+1).filter(p=>p.life>0).length,...(config.rivals?{redAlive:s.p.filter((p,i)=>!s.sides[i]&&p.life>0).length}:{}),events:eventCounts,
      planes:s.p.map((p,id)=>({id,...(config.rivals?{side:s.sides[id]?'blue':'red'}:{}),jet:p.jet,life:round(p.life),outAt:outAt[id],
        damage:round(s.damage[id]),friendly:round(s.friendly[id]),shots:p.shots,hits:p.hits,rocketHits:p.rocketHits,
        byWeapon:weapons[id],byPart:parts[id],usage:seats.find(a=>a.id===id)?.vm.usage}))}
    const tape=recorder?.finish(s)
    if(tape){
      const film=new engine.Projection(tape)
      if(!film.index()||film.state.winner!==row.winner)throw Error('导出录像未通过回放校验')
    }
    return {row,tape}
  }finally{for(const {vm} of seats)vm.dispose()}
}

export function summarize(rows,config){
  const count=fn=>rows.filter(fn).length
  const wins=count(x=>x.winner==='team')
  const sum=fn=>rows.reduce((v,x)=>v+fn(x),0)
  const n=rows.length,ts=rows.map(x=>x.ticks).sort((a,b)=>a-b)
  return {games:n,wins,losses:count(x=>x.winner==='boss'),draws:count(x=>x.winner==='draw'),
    teamWinPct:round(wins*100/n),teamIntact:count(x=>x.winner==='team'&&x.alive===config.team.length),
    atLimit:count(x=>x.ticks===config.limit),under20:count(x=>x.ticks<20*HZ),
    medianSeconds:round((ts[(n-1)>>1]+ts[n>>1])/(2*HZ)),averageSeconds:round(sum(x=>x.ticks)/(n*HZ)),
    friendlyFireGames:count(x=>x.planes.slice(config.rivals?0:1).some(p=>p.friendly>0)),
    planes:rows[0].planes.map(({id,jet})=>({id,jet,survived:count(x=>x.planes[id].life>0),
      meanDamage:round(sum(x=>x.planes[id].damage)/n),meanFriendly:round(sum(x=>x.planes[id].friendly)/n),
      meanLife:round(sum(x=>x.planes[id].life)/n),shots:sum(x=>x.planes[id].shots),hits:sum(x=>x.planes[id].hits)}))}
}

export async function batch(options,progress,engineSnapshot){
  const {config,pilots,replay,games,workers}=options
  const start=performance.now(),bundle=engineSnapshot??await buildEngine(),compiled=performance.now()
  const rows=Array(games),gameMs=Array(games),pool=[]
  let next=0,done=0,tape
  try{
    await Promise.all(Array.from({length:workers},()=>new Promise((resolve,reject)=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:{bundle,config,pilots,replay},execArgv:[]})
      pool.push(worker)
      let complete=false
      function send(){
        if(next<games)worker.postMessage(config.seed+next++)
        else{complete=true;worker.postMessage(null)}
      }
      worker.on('message',data=>{
        if(data.error){reject(Error('开局 '+data.seed+'，'+data.error));return}
        if(data.row.hostRetry)console.warn('开局 '+data.row.seed+'，'+data.row.hostRetry+'，已从本局起点重试一次并完成')
        rows[data.row.seed-config.seed]=data.row
        gameMs[data.row.seed-config.seed]=data.gameMs
        if(data.tape)tape=data.tape
        done++
        if(progress)progress(done,games)
        send()
      })
      worker.once('error',reject)
      worker.once('exit',code=>complete&&code===0?resolve():reject(Error('练习线程意外退出 '+code)))
      send()
    })))
  }finally{await Promise.all(pool.map(w=>w.terminate()))}
  if(done!==games||replay!==null&&!tape)throw Error('练习场次或录像记录不完整')
  const report={format:'AA-R1-practice',engineSha256:digest(bundle),node:process.version,
    config,workers,pilots:pilots.map(({id,name,sha256})=>({id,name,sha256})),summary:summarize(rows,config),rows}
  const elapsed=(performance.now()-start)/1000
  report.timing={buildSeconds:round((compiled-start)/1000),elapsedSeconds:round(elapsed),gameMs,
    gamesPerMinute:round(games*60/elapsed),timesRealtime:round(rows.reduce((t,x)=>t+x.ticks,0)/(HZ*elapsed))}
  return {report,tape}
}

async function saveJSON(path,obj){
  await mkdir(dirname(path),{recursive:true})
  await writeFile(path,JSON.stringify(obj)+'\n')
  console.log('已保存',path)
}
async function main(){
  const args=process.argv.slice(2)
  if(args.includes('--help'))return console.log(help)
  const opts=await settings(args)
  console.log((opts.config.rules??'R1')+' · '+(opts.config.map?arenas[opts.config.map].name:opts.config.boss)+' · '+opts.config.team.length+' 对 '+(opts.config.rivals?.length??1)+' · '+opts.games+' 局 · '+opts.workers+' 线程')
  const {report,tape}=await batch(opts,(i,n)=>{if(n>=10&&(i%10===0||i===n))console.log('完成 '+i+' / '+n)})
  const {summary:s,timing:t}=report
  console.log('编队胜 '+s.wins+' / '+s.games+'，落败 '+s.losses+'，平局 '+s.draws+'，全员生还获胜 '+s.teamIntact)
  console.log('时长中位数 '+s.medianSeconds+' 秒，打到时限 '+s.atLimit+' 局，发生友伤 '+s.friendlyFireGames+' 局')
  console.table(s.planes.map(p=>({
    席位:opts.config.rivals?(p.id&&p.id<=opts.config.team.length?'蓝 '+p.id:'红 '+(p.id?p.id-opts.config.team.length+1:1)):['目标','长机','僚机一','僚机二'][p.id],
    机体:p.id||opts.config.boss==='spar'?fleet[p.jet].name:['R6','R7','R8','R9','R10','R11','R12','R14','R15','R15B','R15C'].includes(opts.config.rules)?'余烬':'折锋',
    生还局数:p.survived,场均对敌伤害:p.meanDamage,场均友伤:p.meanFriendly,平均剩余机况:p.meanLife
  })))
  console.log('含引擎构建 '+t.elapsedSeconds+' 秒，每分钟 '+t.gamesPerMinute+' 局，累计模拟速度为实时的 '+t.timesRealtime+' 倍')
  console.log('每局在线程内用时平均 '+round(t.gameMs.reduce((a,b)=>a+b,0)/t.gameMs.length)+' 毫秒，最慢 '+Math.max(...t.gameMs)+' 毫秒')
  if(opts.out)await saveJSON(opts.out,report)
  if(opts.save)await saveJSON(opts.save,tape)
}

// Practice runs can lose an entire timeslice to another application.
// Only retry an explicit host timeout, once, in fresh VMs at the same seed.
// The per-decision, cumulative and memory budgets remain unchanged.
export async function practiceRound(config,run){
  try{return await run()}catch(e){
    if(!['R8','R9','R10','R11','R12','R13','R14','R15','R15B','R15C'].includes(config.rules)||!/^第 [0-5] 席(?: [0-9]+ 帧|初始化失败)，主机超时$/.test(e.message))throw e
    const result=await run()
    result.row.hostRetry=e.message
    return result
  }
}

if(!isMainThread&&workerData?.bundle){
  const {bundle,config,pilots,replay}=workerData
  const engine=await loadEngine(bundle)
  parentPort.on('message',async seed=>{
    if(seed===null)return parentPort.close()
    try{
      const start=performance.now()
      const data=await practiceRound(config,()=>play(engine,{...config,seed},pilots,seed===replay))
      parentPort.postMessage({...data,gameMs:round(performance.now()-start)})
    }
    catch(e){parentPort.postMessage({seed,error:String(e.message).slice(0,300)})}
  })
}else if(isMainThread&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main().catch(e=>{console.error('练习中止，'+String(e.message).slice(0,400));process.exitCode=1})
}

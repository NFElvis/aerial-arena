import {existsSync,readdirSync,unlinkSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {Worker} from 'node:worker_threads'
import {createInterface} from 'node:readline'
import {sha} from '../invite/draw.mjs'
import {phaseName,envelope,sample,notice,limits,mode,names,kitVersion} from './cup-policy.mjs'
import {checkText} from './seal.mjs'
import {readJSON,need,exact,inRoot,rootOnly} from './files.mjs'
import {persist as atom} from './persist.mjs'
import {Station} from './station.mjs'
import {applyGrant} from './service-window.mjs'
import {prepare} from './opencode.mjs'

const localHost=typeof __dirname==='undefined'
const judgeDir=localHost?rootOnly(join(process.cwd(),'Judge')):__dirname
const dir=rootOnly(join(judgeDir,'..')),log=console.log
const cfg=readJSON(join(judgeDir,'station.json'))
const seal=checkText(exact(join(judgeDir,'certificate.dat'),42000).toString('utf8'),cfg.organizer)
need(seal.kitVersion===kitVersion&&cfg.kitVersion===kitVersion,'选手包版本不匹配')
need(seal.id===cfg.id&&seal.session===cfg.session&&seal.kitHash===cfg.kitHash&&
  seal.pub===cfg.keys.pub&&seal.materials===cfg.materials&&seal.template===cfg.template,'席位资料与主办台签名不符')
need(seal.mode===mode&&cfg.mode===mode&&JSON.stringify(seal.limits)===JSON.stringify(limits)&&
  JSON.stringify(cfg.limits)===JSON.stringify(limits),'本席的交卷时段与裁判版本不符')
need(JSON.stringify(cfg.roster)===JSON.stringify(names(cfg.roster.length))&&cfg.roster.includes(cfg.id)&&
  JSON.stringify(cfg.roster)===JSON.stringify(seal.roster)&&cfg.personal===seal.personal,
  '席位名单或赛程不符')
for(const [name,digest]of Object.entries(seal.files))need(sha(exact(inRoot(dir,name),120000000))===digest,'裁判文件发生变化 '+name)
const bridge=rootOnly(inRoot(dir,'Work/relay'))
const heartbeat=join(bridge,'live')
function live(){
  if(rootOnly(inRoot(dir,'Work/relay'))!==bridge)throw Error('接收目录发生变化')
  atom(join(bridge,'live'),String(Date.now()))
}
let worker
function run(op,payload){
  return new Promise((resolve,reject)=>{
    const w=worker??=new Worker(join(judgeDir,'pilot-worker.cjs'),{workerData:{coaches},
      resourceLimits:{maxOldGenerationSizeMb:384,stackSizeMb:5}})
    const end=()=>{
      clearTimeout(timeout);w.off('message',response);w.off('exit',failed);w.off('error',failed)
    }
    const failed=()=>{end();worker=undefined;void w.terminate();reject(Error('裁判计算中断。若正在交卷，请重新打开本席裁判恢复核验。'))}
    const timeout=setTimeout(failed,60000)
    function response(v){
      if(v.beat){timeout.refresh();return}
      end()
      if(v.error)reject(Error(v.error));else resolve(v.data)
    }
    w.on('message',response);w.once('exit',failed);w.once('error',failed)
    w.postMessage({op,payload})
  })
}
const station=new Station({dir,config:cfg,run})
if(localHost){
  need(process.argv[2]==='--service-grant'&&process.argv[3],'本机补时须由主办台签发')
  applyGrant(station,exact(process.argv[3],180000).toString('utf8'))
}
const coaches=station.read('coaches',exact(join(judgeDir,'coaches.dat'),800000))
const duration=seconds=>Math.floor(seconds/60)+' 分 '+(seconds%60)+' 秒'
const show=()=>{
  const s=station.status()
  if(cfg.qualified&&s.phase==='first'){
    log('首轮已验收 · 下半场未计时 · 请使用新中场包和第二轮发令卡')
    return
  }
  const timer=s.closed?'已锁定':s.seconds===null?'等待选手，未计时':!s.seconds?'已截止，正在核验':
    '还剩 '+duration(s.seconds)+' · '+(s.canFinish?'可以封卷':'开发中，距可封卷 '+duration(s.finishInSeconds))
  const version=s.receipt?'合格版本 #'+s.receipt.version+(s.receipt.carry?'（沿用首版）':''):
    s.checking?'正在检查保存的文件':s.phase==='final'?'无新版本，到点沿用首版':'尚未保存合格版本'
  const line=phaseName(s.phase)+' · '+timer+' · 已练 '+s.used+' 局，不限总数 · '+version
  log(line)
  if(s.rejected&&!s.closed)log('最近保存的文件未通过检查，保留之前的有效版本。请让选手运行 check。')
  if(s.closed){
    if(s.receipt){
      log('已生成 Return\\'+sample(s.id,s.phase)+'。本机参赛不用搬文件，异地参赛请只传这个文件给主办人。')
      if(s.phase==='first')log('暂停模型，等中场文件到达 Inbox，再把改版提示词交给原会话。')
    }
    else log('本轮无合格交卷，未生成赛果。')
  }
}
let busy=false,lastStatus='',stamp=0
async function dispatch(key){
  const file=join(bridge,key+'.req'),reply=join(bridge,key+'.ack')
  let result
  try{
    const data=exact(file,580000)
    unlinkSync(file)
    const job=JSON.parse(data.toString('utf8'))
    result={ok:true,...await station.process(job)}
    if(['begin','submit','finish','seal','env'].includes(job.op)){
      const op={begin:'开始计时或重领',submit:result.data?.valid?'已保存合格版本':'本次保存未通过',
        finish:result.data?.earlyFinish?'提前交卷，仅保存，未封卷。请让选手继续开发':result.data?.valid?'已锁定交卷':'交卷未通过，请查状态',
        seal:'已锁定交卷',env:'环境已连接'}[job.op]
      log(new Date().toLocaleTimeString()+'　'+cfg.id+' 席 · '+op)
      show()
    }
  }catch(e){
    const message=e.code?'本席文件读取失败，请检查目录与磁盘。':String(e.message??'命令错误').slice(0,200)
    result={ok:false,message}
  }
  if(inRoot(dir,'Work/relay')!==bridge)throw Error('接收目录不符')
  atom(reply,gzipSync(JSON.stringify(result),{level:1}))
}
function pulse(){
  try{
    if(Date.now()-stamp>=900){live();stamp=Date.now()}
    station.capture()
    if(station.busy)return
    station.tick()
    const s=station.status(),label=[s.phase,s.closed?'end':s.seconds===null?'waiting':Math.ceil(s.seconds/60),s.receipt?.version,!!s.rejected].join('-')
    if(lastStatus!==label){show();lastStatus=label}
  }catch(e){log('请检查本席目录。'+e.message)}
}
async function poll(){
  if(busy)return
  busy=true
  try{
    await station.settle()
    if(inRoot(dir,'Work/relay')!==bridge)throw Error('接收目录不符')
    const files=readdirSync(bridge)
    const keys=files.filter(n=>/^[0-9a-f]{28}\.req$/.test(n)).sort((a,b)=>statSync(join(bridge,a)).mtimeMs-statSync(join(bridge,b)).mtimeMs)
    if(keys.length)await dispatch(keys[0].slice(0,-4))
  }catch(e){if(e.code!=='ENOENT')log('请检查本席目录。'+e.message)}
  finally{busy=false}
}
async function main(){
  if(existsSync(heartbeat)&&Date.now()-statSync(heartbeat).mtimeMs<3500)throw Error('本席裁判已经开启。刚关闭时请等 4 秒再重开。')
  prepare(dir)
  live()
  await station.resume()
  if(station.current.closed)station.export()
  log('\n苍穹竞技场　'+cfg.id+' 席 / 共 '+cfg.roster.length+' 席　·　裁判已就绪　·　请保留本窗口\n')
  log('1. 用你自己的编程工具只打开下面这个文件夹')
  log(join(dir,'Work')+'\n')
  log('2. 打开「发令卡.html」，复制对应的一段话给模型。这里不用输入数字。')
  log('3. '+(cfg.qualified?'本席只参加下半场。':notice('first')+'。')+'中场收到 '+envelope(cfg.id)+' 后，'+notice('final')+'。')
  log('保存合格版本不会停表。只有显示“已锁定”才算本轮结束。')
  log('S + 回车　查看状态与重新导出　　Q + 回车　退出（不会暂停计时）\n')
  const reader=createInterface({input:process.stdin,output:process.stdout,terminal:false})
  reader.on('line',line=>{
    try{
      const choice=line.trim().toUpperCase()
      if(choice==='1'||choice==='2'){
        need(!station.busy,'请等待当前核验或练习结束')
        station.enable(choice==='1'?'first':'final')
      }else if(choice==='Q'){
        if(station.busy){log('正在计算，请稍后再退出。');return}
        station.capture()
        try{unlinkSync(heartbeat)}catch{}
        process.exit(0)
      }else if(station.busy){log('正在计算，请稍后查看。');return}
      else if(choice==='S'&&station.current.closed)station.export()
      show()
    }catch(e){log('操作未完成。'+e.message)}
  })
  pulse()
  setInterval(pulse,500)
  await poll()
  setInterval(poll,85)
}
main().catch(e=>{console.error('无法启动。'+e.message);process.exitCode=1})

import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync} from 'node:fs'
import {need,inRoot} from '../duet/files.mjs'
import {basicEnv,root} from './process.mjs'
import {episode,options} from './episode.mjs'
import {openHost} from './link/host.mjs'
import {privateIP,write,read} from './link/protocol.mjs'
import {titles} from './episode-arena.mjs'
import {persist} from '../duet/persist.mjs'

export function parseLink(argv){
  const [action,id,...flags]=argv
  const demo=action==='simulate'
  need(demo||action==='host','请指定 simulate 或 host')
  const host=demo?'127.0.0.1':flags.shift()
  need(privateIP(host),'请指定这台电脑的局域网地址')
  const args=demo?[id,'--offline',...flags]:[id,...flags]
  const cfg=options(args)
  need(!cfg.report&&(!demo||!cfg.live),'双机模拟只可使用脚本')
  return {...cfg,demo,host,args}
}
const runner=join(root,'tools/director/link/coach.mjs')
function localWorker(file,dir,crash,log){
  const child=spawn(process.execPath,[runner,file,'--offline',...(crash?['--crash-once']:[])],
    {cwd:dir,windowsHide:true,env:basicEnv({ARENA_DEMO_STORE:join(dir,'demo-B')}),stdio:['ignore','pipe','pipe']})
  child.stdout.setEncoding('utf8').on('data',s=>log(s.trim()))
  child.stderr.setEncoding('utf8').on('data',s=>log(s.trim()))
  return child
}
export async function linkCommand(argv){
  const cfg=parseLink(argv)
  const parent=join(root,'.cache/director/links'),lessons=join(root,'versions/lessons')
  mkdirSync(parent,{recursive:true});mkdirSync(lessons,{recursive:true})
  const dir=inRoot(parent,cfg.id),out=inRoot(lessons,cfg.id)
  need(!existsSync(out)||cfg.resume,'已存在同名课号，请续跑或另选期号')
  if(cfg.resume)need(existsSync(join(dir,'pair.json'))&&existsSync(out),'没有可恢复的双机课号')
  if(existsSync(join(dir,'mode.json'))){
    const mode=read(join(dir,'mode.json'))
    need(mode.live===cfg.live&&mode.demo===cfg.demo,'不可混用双机模拟、远程排练与正式课堂')
  }
  const panel=join(dir,'现场.html')
  const lanes={Astra:'等待',Opus:'等待',Self:'等待'}
  let status='准备',phase='等待配对',b,closing=false,ok=false,crashed=false
  function show(){
    const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="5"><title>双机课堂</title>'+
      '<style>body{color:#eef5fe;background:#0d1c2a;max-width:860px;margin:8vh auto;font:18px/1.8 system-ui;padding:22px}h1{color:#ffd37a}p{background:#162e44;padding:20px;border-radius:12px}strong{color:#8ad7ff}</style>'+
      '<h1>谁更会教？ · '+cfg.id+'</h1><strong>'+(cfg.live?'正式课堂':'纯脚本排练')+'　/　'+escape(status)+'</strong><h2>'+escape(phase)+'</h2>'+
      Object.entries(lanes).map(([id,s])=>'<p><strong>'+titles[id]+'</strong>　'+escape(s)+'</p>').join('')+'每 5 秒刷新。本页只显示进度。</html>'
    persist(panel,html)
  }
  const link=await openHost({dir,host:cfg.host,live:cfg.live,waitMs:cfg.demo?60000:1800000,
    onStatus:s=>{status=s;show();console.log('教练连接 · '+s)}})
  write(join(dir,'mode.json'),{demo:cfg.demo,live:cfg.live})
  link.stage=s=>{phase=({exam:'七人毕业赛',mid:'期中测验',masters:'挑战师父',duel:'徒弟擂台'})[s]??s;show()}
  link.activity=(lane,kind,m,n)=>{
    lanes[lane]='第 '+m.round+' 阶段 · '+({code:'学生独立改稿',student:'学生发言',teacher:'老师发言'})[kind]+' · 第 '+n+' 次请求'
    show()
  }
  console.log('现场状态',panel)
  function start(crash){
    b=localWorker(link.file,dir,crash,s=>console.log('本机进程 B · '+s))
    b.once('exit',code=>{
      if(closing)return
      if(code===75&&crash){
        crashed=true
        console.log('已模拟断线，重新启动独立教练端进程')
        start(false)
      }
    })
  }
  try{
    if(cfg.demo)start(!cfg.resume)
    else console.log('仅把本期配对文件交给指定的教练电脑',link.file)
    let timer
    try{
      await Promise.race([link.ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('等待配对超时')),cfg.demo?30000:1800000)})])
    }finally{clearTimeout(timer)}
    const result=await episode(cfg.args,link)
    const {answers,connections,reissued}=link.report
    const distinct=new Set(answers.map(x=>x.id)).size
    const recovered=answers.filter(x=>x.cached).length
    if(cfg.demo&&!cfg.resume)need(crashed&&connections>=2&&reissued>=1&&recovered>=1,'没有验证到断线补发')
    need(distinct===answers.length&&answers.length>0,'远程教练回执不一致')
    const proof={id:cfg.id,mode:cfg.demo?'本机双进程模拟':cfg.live?'正式双机':'远程脚本',models:cfg.live?'已启用':'未调用',
      connections,reissued,recovered,distinct,scenes:answers.map(x=>[x.round,x.scene,x.model]),
      stages:result.events.filter(e=>e.type==='pick').length,practice:result.practiceCount,films:result.films.length}
    write(join(out,'双机核验.json'),proof)
    console.log('远程教练共 '+distinct+' 次独立回答，缓存补发 '+recovered+' 次')
    ok=true
    link.stage('已核验，录制完成')
  }finally{
    closing=true
    await link.close(ok)
    if(b?.exitCode===null)b.kill()
  }
}

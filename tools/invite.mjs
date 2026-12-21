import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {existsSync,readdirSync} from 'node:fs'
import {host} from './invite/server.mjs'
import {watch} from './invite/watch.mjs'
import {offlineFilm} from './invite/films.mjs'
import {buildBundle} from './invite/bundle.mjs'
import {zip,safeLabel,put,privateFile,read} from './invite/io.mjs'
import {sha} from './invite/draw.mjs'
import {verify} from './invite/verify.mjs'
import {phases} from './invite/schedule.mjs'

const root=fileURLToPath(new URL('../versions/invitations/',import.meta.url))
async function run(){
  const [, ,op,...argv]=process.argv
  if(!op||op==='help'){
    console.log('邀请赛 · 0.35.3\nnode tools/invite.mjs pack\nnode tools/invite.mjs host cup01 --seats=4 --jobs=4\nnode tools/invite.mjs host cup01\nnode tools/invite.mjs demo\nnode tools/invite.mjs watch cup01 --port=4291\nnode tools/invite.mjs film cup01 final 1 0\nnode tools/invite.mjs verify cup01 first|final|compare\n排练请用不同的赛事编号，另加 --mode=quick 或 --mode=demo。')
    return
  }
  if(op==='pack'){
    if(argv.length)throw Error('pack 无需额外参数')
    const b=await buildBundle()
    const out=join(root,'preview','player-preview.zip')
    const info='仅供赛前验收，不含席位或主办人凭据。解压后运行 node arena.cjs predict 或 node examples/plan.cjs。正式选手只领自己的启动包。\n'
    const bytes=zip({...b.files,...b.boots,'PREVIEW.txt':info,'entrant.pilot.js':b.files['examples/template.pilot.js']})
    put(out,bytes)
    console.log(info,out,'\n选手工具版本',b.kitHash,'\n预览包校验值',sha(bytes))
    return
  }
  if(op==='demo'){
    if(argv.length)throw Error('demo 无需额外参数')
    let demo,size=0,stamp=-1
    for(const name of existsSync(root)?readdirSync(root):[]){
      const folder=join(root,name),state=privateFile(folder,'event.json')
      if(!existsSync(state))continue
      const {stage,config,reports,audit}=read(state)
      if(stage==='complete'&&reports.compare&&['quick','demo'].includes(config.mode)){
        const time=audit.findLast(e=>e.action==='published')?.time??0
        if(reports.final.games>size||reports.final.games===size&&time>stamp){
          demo=folder;size=reports.final.games;stamp=time
        }
      }
    }
    if(!demo){
      console.log('首次演练使用本机两个测试程序走完收卷、互练、换边和复核，约需一至两分钟。')
      const {exercise}=await import('../tests/invite/harness.mjs')
      const name='demo-'+Date.now()
      demo=join(root,name)
      await exercise(demo,{name,log:console.log})
    }
    const viewer=await watch({dir:demo,port:4291}).catch(e=>{
      if(e.code!=='EADDRINUSE'&&e.code!=='EACCES')throw e
      return watch({dir:demo})
    })
    console.log('仅供本机观看，关闭窗口会停止网页服务。用浏览器打开 '+viewer.origin+'/')
    return
  }
  const name=safeLabel(argv.shift()),dir=join(root,name)
  const statePath=privateFile(dir,'event.json')
  const old=existsSync(statePath)?read(statePath):null
  if(op==='film'){
    if(!old||argv.length<2||argv.length>3)throw Error('用法 node tools/invite.mjs film cup01 final 1 0')
    const path=await offlineFilm(dir,old,argv[0],Number(argv[1]),Number(argv[2]??0))
    console.log('仅供主办人本机查看。双击打开，网页包含内置陪练，不要发给选手。\n'+path)
    return
  }
  if(op==='verify'){
    if(!old||argv.length!==1||!phases.includes(argv[0])||!old.reports[argv[0]])throw Error('未找到已发布的赛程')
    console.log(await verify(join(dir,'reports',argv[0]),old.commitments[argv[0]]))
    return
  }
  if(op==='watch'){
    if(argv.length>1||argv.length&&!/^--port=\d{1,5}$/.test(argv[0]))throw Error('观众席只接受 --port=数字')
    const port=argv[0]?Number(argv[0].slice(7)):0
    const viewer=await watch({dir,port})
    console.log('邀请赛 · 本机观众席　'+viewer.origin+'/')
    return
  }
  if(op!=='host')throw Error('请先运行 node tools/invite.mjs help')
  const options={}
  for(const arg of argv){
    const m=/^--(seats|port|mode|jobs)=([a-z0-9]+)$/.exec(arg)
    if(!m||Object.hasOwn(options,m[1]))throw Error('参数不正确 '+arg)
    options[m[1]]=m[1]==='mode'?m[2]:Number(m[2])
  }
  const mode=options.mode??old?.config.mode??'official'
  const count=options.seats??old?.config.seats.length??(mode==='quick'?2:4)
  const service=await host({dir,name,mode,count,port:options.port,jobs:options.jobs,log:console.log}).catch(e=>{
    if(old&&e.code==='EADDRINUSE'){
      throw Error('本场原端口已占用。如果原来的赛务服务仍在运行，回到原窗口继续。不要把凭据交给其他服务。')
    }
    throw e
  })
  const {state}=service.meet
  console.log('\n苍穹竞技场 · '+(mode==='official'?'正式邀请赛':'本机排练')+' · '+name+' · '+count+' 席')
  console.log('主办人双击',privateFile(dir,'打开赛务台.html'))
  console.log('每位参赛者只领自己的 ZIP 文件，位于',join(dir,'deliver'))
  console.log('请勿分发 private 目录。保持本窗口运行。重新打开同一场不会重置截止时间。')
  console.log('服务端口',service.port,'当前阶段',state.stage,'\n选手工具版本',state.kitHash)
  for(const key of phases)console.log('赛前承诺',key,state.commitments[key])
  if(!existsSync(fileURLToPath(new URL('../dist/index.html',import.meta.url))))console.log('请在播放录像前运行 npm run build。')
}
run().catch(e=>{console.error('未完成。'+e.message);process.exitCode=1})

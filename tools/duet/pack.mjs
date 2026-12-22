// Build independent, offline Windows stations without changing the frozen
// game, the existing four-seat host or its tool revision.
import {readFileSync,existsSync,mkdirSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {acceleration} from '../engine/plugin.mjs'
import {portable as portableKernel} from '../engine/artifact.mjs'
import {buildBundle,contentHash} from '../invite/bundle.mjs'
import {school} from './school.mjs'
import {drills,target} from './roster.mjs'
import {frozenBuild,frozen} from '../frozen.mjs'
import {nonce,phases,commitment} from '../invite/schedule.mjs'
import {sha} from '../invite/draw.mjs'
import {policy,limits,mode,notice,totals,kitVersion} from './cup-policy.mjs'
import {pair,secret,signText,wrap,pathFor} from './seal.mjs'
import {zip} from '../invite/io.mjs'
import {train} from '../invite/practice.mjs'
import {hostPlan} from './concurrency.mjs'
import {persist as put} from './persist.mjs'
import {need} from './files.mjs'
import {launchPage} from './scores.mjs'
import {printGuide,seatGuide} from './guide.mjs'
import {flightMaterials} from './materials.mjs'
import {openTools} from './open/build.mjs'
import {openMaterials} from './open/materials.mjs'
import {readFirst,accepted} from './qualification.mjs'
import {decodeEntry} from './cup-host.mjs'

const here=dirname(fileURLToPath(import.meta.url))
const root=resolve(here,'../..')
const text=path=>readFileSync(resolve(here,path),'utf8').replaceAll('\r\n','\n')
const timedText=path=>text(path).replace(/\{(first|final)\.(minutes|finishAfterMinutes|windowSeconds)\}/g,(_,phase,key)=>{
  const rule=limits[phase]
  return String(key==='windowSeconds'?(rule.minutes-rule.finishAfterMinutes)*60:rule[key])
})
const doc=data=>JSON.stringify(data,null,2)+'\n'
export const cmd=text=>text.replaceAll('\r\n','\n').replaceAll('\n','\r\n')
const launch=(contents)=>cmd('@echo off\nsetlocal\nchcp 65001 >nul\npushd "%~dp0" || exit /b 1\nset "NODE_OPTIONS="\nset "NODE_PATH="\n'+contents+'\npopd\npause\n')
export const workspace=id=>'AA-Seat-'+id

// On a fresh checkout the organiser has no machine-local .cache directory.
// Reuse the audited license only for this exact runtime patch level.
export function nodeLicense(file){
  const known=process.version==='v24.22.2'
  const path=file?resolve(file):known?join(here,'Node-v24.22.2-LICENSE.txt'):join(root,'.cache/duet/node-license.txt')
  need(existsSync(path),'需要当前 Node '+process.version+' 对应的 LICENSE 原文。请把许可文件路径作为第三个参数。')
  const raw=readFileSync(path,'utf8').replaceAll('\r\n','\n')
  need(raw.length>100000&&raw.startsWith('Node.js is licensed for use as follows:'),'请提供 Node '+process.version+' 的完整许可文本')
  if(known)need(sha(raw)==='5888dbb9a1d2b18f2c3e6c5f6af1b39de658372b402a0577b002777f14c62ace','Node 24.22.2 许可文件不匹配')
  return raw
}

export async function buildTool(file,input,kernel){
  // The lab may fall back to JS. A sealed judge must use precisely the
  // runtime chosen when it was built, including on the organiser machine.
  if(file==='practice-worker.mjs'&&kernel)input=`import {backend} from '../engine/runtime.mjs'
    if(backend!=='wasm')throw Error('无法启动封存的 Wasm 推演内核')
    export * from './practice-worker.mjs'`
  const config=input?{stdin:{contents:input,resolveDir:here,sourcefile:file+'.cjs',loader:'js'}}:{entryPoints:[resolve(here,file)]}
  const r=await build({absWorkingDir:root,...config,target:'node24',bundle:true,write:false,platform:'node',format:'cjs',
    minify:true,metafile:true,treeShaking:true,external:['./physics.cjs'],plugins:[...(file==='practice-worker.mjs'?[openTools]:[]),...(kernel?[acceleration(kernel)]:[]),{name:'offline',setup(p){
      p.onResolve({filter:/builtin-pilot\.mjs$/},()=>({path:'coach',namespace:'duet'}))
      p.onLoad({filter:/.*/,namespace:'duet'},()=>({contents:'export function builtinPilot(id){return globalThis.__aaOpponents[id]}'}))
      p.onResolve({filter:/^\.\/schedule\.mjs$/},a=>a.importer.endsWith('verify.mjs')?
        {path:join(here,'cup-policy.mjs')}:undefined)
      p.onResolve({filter:/\/(fleetPilot|combatPilot|valleyPilot|fastTrack|pilotProfile)\.ts$/},
        a=>({path:resolve(a.resolveDir,a.path),sideEffects:false}))
    }}],define:{'import.meta.filename':'__filename'}})
  const bytes=Buffer.from(r.outputFiles[0].contents)
  const used=Object.entries(Object.values(r.metafile.outputs)[0].inputs).filter(([,v])=>v.bytesInOutput).map(([name])=>name)
  const skipped=used.filter(k=>/examples\/|duet\/(?:school\.mjs|drills\.json)|src\/(?:fleetPilot|combatPilot|pilotProfile|fastTrack|valleyPilot|challengers)\.ts|tools\/builtin-pilot/.test(k))
  if(skipped.length)throw Error('意外携带了内置对手 '+file+' '+skipped.join(', '))
  if(file==='lab'&&(used.some(f=>/src\/brain|quickjs|invite\/(?:practice|worker|round|server|host|bundle)/i.test(f))
    ||bytes.includes('@aerial-pilot')))throw Error('试飞工具存在非公开模块')
  return bytes
}
export async function artifacts(count=2,kernel=portableKernel()){
  need(!kernel?.native,'文件赛只使用可移植内核')
  const original=text('../invite/client.cjs')
  const body=original.slice(original.indexOf('function unpack('),original.indexOf('async function main('))
  need(body.includes('function unpack(')&&body.includes('function predict('),'选手工具接口已变化')
  const client=[text('client-header.cjs'),body.replaceAll('node arena.cjs','./node.exe arena.cjs'),
    text('client-driving.cjs'),text('client-commands.cjs')].join('\n')
  const [generic,cli,station,worker,broker,calc,audit,judge,lab]=await Promise.all([
    buildBundle(kernel),buildTool('client',client),buildTool('controller.mjs'),buildTool('practice-worker.mjs',null,kernel),
    buildTool('broker.mjs'),buildTool('calc.mjs'),buildTool('../invite/verify-cli.mjs'),frozenBuild(),
    buildTool('lab',"export * from '../invite/physics.mjs';export {tools,requests} from './open/predict.mjs'"+
      (kernel?";export {backend} from '../engine/runtime.mjs'":''),kernel)])
  const files={...generic.files,'physics.cjs':lab}
  delete files['manifest.json']
  files['START.md']=timedText('kit/START.md')
  files['EXPERIMENTS.md']=text('kit/EXPERIMENTS.md')
  files['viewer.html']=text('kit/viewer.html')
  files['RULES.md']=files['RULES.md'].replace(/^本场使用 .*$/m,
    '本场使用 0.35.5，规则 arena-1v1-r7，选手包 '+kitVersion+'。'+notice('first')+'。'+notice('final')+'。'+
    '第一次成功领取各轮材料开始计时。搬运文件不计时，两轮独立，重启不暂停。时间内实战练习不限总局数。\n\n'+
    '以裁判 status 的 seconds 和 canFinish 为准。开发期必须持续有效工作。submit 可存稿。'+
    '过早使用 finish 仅核验并保存合格版本，seal 会被拒绝，两者均不排队。打开封卷时段后重新提交才会主动锁定。'+
    '开窗前申请、开窗后才完成核验，仍按申请时刻处理。到点停止开发，裁判自动封存最后收到的合格稿。'+
    '不能改动工具、裁判或计时，不能按身份或隐藏开局编号硬编码，不可跨席访问。')
  need(!/90 分钟|900 局|450 局/.test(files['RULES.md']),'首轮规则尚未更新')
  flightMaterials(files,text('kit/CONTROLS.md'))
  openMaterials(files,sha(worker))
  const size=totals(count)
  files['START.md']=files['START.md'].replaceAll('{personal}',String(size.personal)).replaceAll('{total}',String(size.final)).replaceAll('{compare}',String(size.compare))
  files['RULES.md']=files['RULES.md'].replace('首轮每航线一组开局，终版每航线四组。','上下半场每航线各四组新开局，每对选手每半场 192 局。')
  need(files['RULES.md'].includes('每半场 192 局'),'请核对文件赛赛程说明')
  files['RULES.md']+='\n## 文件赛名单与范围\n\n本场 '+count+' 席。每人首轮 '+size.personal+' 局，终版 '+size.finalPerSeat+' 局。两轮分别计算得分率（积分除以 3 倍局数）。综合分满分 100，首轮占 30%，终版占 70%。未舍入的综合分相同，依次看两轮合计违规更少、胜局更多、净机况更高，仍相同并列。改版对照不计分。中场公开首轮榜，逐局详情、事件、回放只发给实际参赛的两席。不得向其他选手传递资料。中场后可在本席挑战其他合格首版。每席只允许一条裁判练习队列，累计局数不限。自动席在主办机使用统一处理器限额。断线、限流和重启继续计时，不允许更换模型或另开会话补时。\n'
  const released={...judge,runtime:'Node '+process.version+' / '+process.platform+' / '+process.arch,toolHash:sha(worker)}
  // The file-format example uses a passive template and a non-firing target.
  const coachFiles=school()
  const demo=await train({args:{file:files['examples/template.pilot.js'],vs:target,map:'coast',seed:2768,pairs:1,tapes:true},judge:released},undefined,coachFiles)
  need(demo.valid&&!demo.stats.penalties,'公开练习录像生成失败')
  files['examples/demo.sortie.json']=demo.recordings[0]
  for(const source of Object.values(coachFiles))
    need(!files['examples/demo.sortie.json'].includes(source)&&!files['examples/demo.sortie.json'].includes(sha(source)),'公开录像包含选手源文件信息')
  const kitHash=contentHash({...files,'arena.cjs':cli})
  files['manifest.json']=doc({format:mode,materialsRevision:6,kitVersion,drills,mode,limits,...frozen,kitHash,toolHash:released.toolHash,
    files:Object.fromEntries(Object.entries(files).map(([k,b])=>[k,sha(b)])),client:sha(cli)})
  const material=zip(files)
  const extra=['@jitl/quickjs-singlefile-cjs-release-sync','quickjs-emscripten-core','@jitl/quickjs-ffi-types']
    .map(name=>name+'\n'+text('../../node_modules/'+name+'/LICENSE')).join('\n\n')
  const portable={'Judge/station.cjs':station,'Judge/pilot-worker.cjs':worker,'进阶/Console/broker.cjs':broker,'进阶/Console/calc.cjs':calc,
    '进阶/通用工具/接入.txt':'\ufeff'+cmd(timedText('kit/connector.txt')),
    '进阶/Console/arena.cjs':cli,'进阶/Console/physics.cjs':files['physics.cjs'],'Work/arena.cjs':cli,'Work/README.md':timedText('kit/READY.md'),
    'Work/package.json':doc({private:true,type:'commonjs'}),'Work/preflight.cjs':text('kit/preflight.cjs'),'进阶/OpenCode/AGENTS.md':timedText('kit/AGENT.md'),
    '进阶/CodexProfile/config.toml':text('kit/profile.toml'),'开始比赛.cmd':cmd(text('kit/seat.cmd')),
    '进阶/隔离启动Codex.cmd':cmd(text('kit/codex.cmd')),'Work/aa.cmd':cmd(text('kit/aa.cmd')),
    'Work/relay/README.txt':'本席裁判收件区。勿手动改动。','Inbox/README.txt':'仅放本席的中场文件。','Return/README.txt':'仅将本席的 aaresult 文件交回主办人。',
    'Judge/materials.bin':material,'Judge/NOTICE.txt':generic.notice+'\n\n'+extra,
    'Judge/boundary-check.txt':'outside-workspace','进阶/OpenCode/boundary-check.txt':'outside-workspace'}
  return {portable,judge:released,
    info:files,kitHash,verify:audit,notice:generic.notice,material,coachFiles}
}
export async function prepare({name,dir,count=2,jobs:requested,node=process.execPath,license,work,includeRuntime=true,makeZip=true,fromFirst}){
  need(/^[a-zA-Z0-9_-]{1,42}$/.test(name),'赛事编号不合法')
  const config=policy(count),ids=config.seats
  const {jobs,verifyJobs}=hostPlan(count,requested)
  const b=await artifacts(count)
  const runtime=readFileSync(node)
  need(process.platform==='win32'&&process.arch==='x64'&&process.versions.node.startsWith('24.'),'请在 Windows x64 Node.js 24 构建')
  if(includeRuntime){
    b.portable['Judge/node.exe']=runtime
    b.portable['Judge/Node-LICENSE.txt']=nodeLicense(license)
  }
  const previous=fromFirst?await readFirst(fromFirst,config,b.judge,decodeEntry):null
  need(!previous||previous.origin.name!==name,'统一重赛必须另建新赛号')
  const session=nonce().slice(0,16),signer=pair(),keys=previous?.keys??Object.fromEntries(phases.map(p=>[p,nonce()]))
  const commitments=Object.fromEntries(phases.map(p=>[p,commitment(config,p,keys[p])]))
  const state={format:'aa-cup-6',kitVersion,name,session,jobs,verifyJobs,stage:'first',config,judge:b.judge,kitHash:b.kitHash,keys,commitments,
    reports:{},seats:{},audit:[],locked:{},signer,verifierHash:sha(b.verify)}
  if(previous){
    state.imported=previous.origin
    state.locked.first=Object.fromEntries(ids.map(id=>[id,accepted(previous.input[id].first)]))
    state.audit.push({action:'qualified',source:previous.origin.name,count,time:Date.now()})
  }
  const kits={}
  for(const id of ids){
    const identity=pair(),access=secret()
    state.seats[id]={access,pub:identity.pub}
    const publicData={id,kitVersion,roster:ids,personal:totals(count).personal,session,mode,limits,kitHash:b.kitHash,commitments}
    if(previous)publicData.qualified=true
    const template=sha(b.info['examples/template.pilot.js'].replace('id: pilot.local','id: pilot.local.'+id))
    const station={...publicData,judge:b.judge,organizer:signer.pub,access,keys:identity,materials:sha(b.material),template}
    const data={...b.portable,'发令卡.html':seatGuide(id,count,!!previous),'使用方法.txt':'\ufeff'+cmd(timedText('kit/seat.txt')),
      'Work/seat.json':doc(publicData),
      'Judge/station.json':doc(station),
      'Judge/coaches.dat':wrap(b.coachFiles,pathFor(session,id,'coaches'),access,signer.priv)}
    if(previous){
      const first=previous.input[id].first,digest=previous.origin.files[id]
      data['Judge/qualified.dat']=wrap({first,digest},pathFor(session,id,'qualified'),access,signer.priv)
      data['Work/README.md']=timedText('kit/READY.md').replace(/^- 收到首版发令.*\n/m,'')
        .replace('在原目录运行','在本次新目录运行').replace('两轮都读','领到本席首卷和新工具后，读')
      data['使用方法.txt']='\ufeff'+cmd('统一下半场。完整解压到全新目录，切勿覆盖旧席位。\n将 '+id+'-mid.aamid 放进 Inbox，双击开始比赛.cmd。选手使用新会话，只打开本席 Work。按发令卡复制第二轮提示词。收到已锁定提示后仅交回 Return 里的 '+id+'-final.aaresult。重启不会暂停计时。\n')
    }
    const proof=Object.fromEntries(Object.entries(data).filter(([k])=>k.startsWith('Judge/')||k.startsWith('进阶/Console/')||
      ['Work/aa.cmd','Work/README.md','Work/arena.cjs','Work/package.json','Work/preflight.cjs','Work/seat.json','发令卡.html'].includes(k)).map(([k,v])=>[k,sha(v)]))
    data['Judge/certificate.dat']=signText({...publicData,pub:identity.pub,files:proof,materials:station.materials,template},signer.priv)
    kits[id]=data
  }
  need(!existsSync(dir)&&!existsSync(work),'同名赛事或工作区已经存在，拒绝覆盖')
  mkdirSync(dir,{recursive:true});mkdirSync(work,{recursive:true})
  put(join(work,'.gitignore'),'*\n')
  put(join(dir,'private','event.json'),doc(state))
  put(join(dir,'private','verify.cjs'),b.verify)
  put(join(dir,'private','pilot-worker.cjs'),b.portable['Judge/pilot-worker.cjs'])
  put(join(dir,'private','NOTICE.txt'),b.notice)
  for(const [id,data]of Object.entries(kits)){
    const name=workspace(id),local=join(work,name)
    if(previous){
      put(join(dir,'private','returns',id+'-first.aaresult'),previous.input[id].bytes)
      put(join(dir,'private','qualified',id+'.dat'),data['Judge/qualified.dat'])
    }
    for(const [p,bytes]of Object.entries(data))put(join(local,p),bytes)
    if(makeZip){
      const top=Object.fromEntries(Object.entries(data).map(([p,v])=>[name+'/'+p,v]))
      const bytes=zip(top)
      put(join(work,'分发',name+'.zip'),bytes)
    }
  }
  const host=join(work,'主办台')
  put(join(host,'打开观众席.html'),launchPage())
  put(join(host,'收件箱','只放交卷文件.txt'),'异地交卷按原文件名放入这里。首轮用 席位-first.aaresult，终版用 席位-final.aaresult。')
  put(join(host,'发中场','请分席发送.txt'),'只发送该席的 .aamid 文件。对方收到后放回原目录 Inbox，不能给选手看主持目录。')
  const command=op=>'"'+process.execPath+'" "'+join(here,'cup-host.mjs')+'" '+op+' "'+dir+'" "'+work+'"'
  put(join(host,'一键办赛.cmd'),launch(command('auto')))
  put(join(host,'核对交卷.cmd'),launch(command('status')))
  // The convenience launcher only prepares the private roster and read-only UI.
  // Even a repeated double click must never call a provider or start a clock.
  const director=join(here,'../director/cli.mjs')
  const quote=value=>'"'+value.replaceAll('%','%%')+'"'
  const panel=[process.execPath,director].map(quote).join(' ')+' panel '+quote(name)+' '+quote(work)
  put(join(host,'准备自动调度.cmd'),launch(panel))
  put(join(host,'看回放.cmd'),launch(command('view')))
  for(const [op,file]of Object.entries({first:'重新生成中场',final:'单独跑决赛',compare:'单独跑对照',status:'核对交卷',verify:'复核已完成场次'})){
    put(join(host,'进阶',file+'.cmd'),launch(command(op)))
  }
  put(join(host,'赛前承诺.txt'),doc({name,session,seats:ids,edition:frozen,kitVersion,mode,limits,kitHash:b.kitHash,toolHash:b.judge.toolHash,commitments}))
  const meta={name,kitVersion,work,dir,seats:ids,jobs,verifyJobs,kitHash:b.kitHash,session,files:Object.keys(b.portable).length}
  if(previous)meta.qualified=true
  printGuide(meta)
  return meta
}

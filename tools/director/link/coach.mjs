import {connect} from 'node:tls'
import {existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {check,token,validToken,digest,frames,send,read,write,privateIP,validateJob} from './protocol.mjs'
import {double} from './double.mjs'

export async function runCoach({invitation,live,store,crash=false,onEvent=()=>{}}){
  const a=invitation
  check(a.protocol===1&&a.live===live&&typeof live==='boolean'&&validToken(a.session)&&validToken(a.ticket)&&
    privateIP(a.host)&&Number.isInteger(a.port)&&a.port>=1&&a.port<=65535&&typeof a.cert==='string','配对文件或课堂模式不匹配')
  check(!crash||!live&&a.host==='127.0.0.1','只允许在本机脚本模拟掉线')
  const home=join(store,a.session),keyFile=join(home,'device.json')
  if(!existsSync(keyFile))write(keyFile,{secret:token()})
  const {secret}=read(keyFile)
  const real=live?await import('./opus.mjs'):null
  const exe=live?real.findClaude():null
  const running=new Map()
  async function answer(job){
    const file=join(home,job.id+'.json')
    const fingerprint=digest(JSON.stringify(job))
    if(existsSync(file)){
      const record=read(file)
      check(record.fingerprint===fingerprint,'任务编号冲突')
      check(record.reply,'上次执行状态未知，停止重复计费')
      return {...record.reply,cached:true}
    }
    if(live)write(file,{fingerprint})
    const result=live?await real.askClaude(exe,job):{model:'offline',answer:double(job)}
    const reply={type:'reply',id:job.id,...result}
    write(file,{fingerprint,reply})
    if(crash)process.exit(75)
    return reply
  }
  let done=false,fail,retries=0
  while(!done&&!fail){
    await new Promise(resolveConnection=>{
      const s=connect({host:a.host,port:a.port,ca:a.cert,minVersion:'TLSv1.3',rejectUnauthorized:true},()=>{
        send(s,{type:'hello',protocol:1,session:a.session,ticket:a.ticket,live,secret})
      })
      s.once('error',e=>{if(/CERT|SELF_SIGNED|VERIFY|ALTNAME/.test(e.code??''))fail='主机证书校验失败'})
      s.once('close',resolveConnection)
      let ready=false
      frames(s,m=>{
        if(m.type==='deny'){fail='主机拒绝配对，请核对配对文件、设备和模式';s.end();return}
        if(m.type==='ok'){ready=true;retries=0;onEvent('已连接总导演台');return}
        check(ready,'尚未认证')
        if(m.type==='end'){done=true;send(s,{type:'bye'});s.end();return}
        if(m.type==='ack')return
        const job=validateJob(m)
        onEvent('收到第 '+job.round+' 阶段教练请求 · '+job.scene)
        if(!running.has(job.id)){
          check(!running.size,'仍有待处理请求')
          running.set(job.id,answer(job).finally(()=>running.delete(job.id)))
        }
        running.get(job.id).then(reply=>{
          send(s,reply)
          onEvent(reply.cached?'已补发本机保存的回答':'已送出回答')
        },()=>{
          fail='本机教练未能完成请求，已暂停，未替换其他模型'
          send(s,{type:'failed',id:job.id})
          s.end()
        })
      })
    })
    if(!done&&!fail){
      onEvent('连接中断，等待重连')
      await wait(Math.min(5000,200*2**Math.min(retries++,5)))
    }
  }
  if(fail)throw Error(fail)
}
async function start(){
  const [file,mode,flag]=process.argv.slice(2)
  check(file&&['--offline','--live'].includes(mode)&&(!flag||flag==='--crash-once')&&process.argv.length<=5,'请指定配对文件和 --offline 或 --live')
  const invitation=read(file),live=mode==='--live'
  const store=!live&&invitation.host==='127.0.0.1'&&process.env.ARENA_DEMO_STORE?
    resolve(process.env.ARENA_DEMO_STORE):join(homedir(),'.aerial-arena-coach')
  console.log(live?'Opus 教练端 · 本机 Claude Code 将使用额度':'脚本教练端 · 不加载 Claude Code')
  await runCoach({invitation,live,store,crash:flag==='--crash-once',onEvent:console.log})
  console.log('主持人已结束课堂')
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  start().catch(e=>{console.error('教练端停止',e.message);process.exitCode=1})

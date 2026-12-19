import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {frozenBuild} from '../frozen-351.mjs'
import {phases} from './schedule.mjs'
import {read,publicFile,privateFile} from './io.mjs'
import {hashFile} from './archive.mjs'
import {library,restrict} from './films.mjs'

// Dedicated loopback reader. No route here dispatches a management
// operation, accepts a player, or returns an organiser credential.
export async function watch({dir,port=0}){
  const {config,stage,reports,name,judge}=read(privateFile(dir,'event.json'))
  if(config.mode==='official'&&stage!=='complete')throw Error('请在终版积分赛全部结束后再开观众席')
  const {fingerprint}=await frozenBuild()
  if(fingerprint!==judge.fingerprint)throw Error('裁判版本不同，无法打开本届录像')
  const rounds={}
  for(const k of phases){
    const r=reports[k]
    if(!r)continue
    if(await hashFile(publicFile(dir,k+'.zip'))!==r.packetHash)throw Error('复盘包与封存记录不同')
    rounds[k]={games:r.games}
  }
  if(!rounds.first)throw Error('尚无已发布录像')
  const home=readFileSync(new URL('desk.html',import.meta.url),'utf8')
    .replace('<main>','<main data-reader>').replaceAll('邀请赛 · 赛务台','邀请赛 · 观众席')
    .replace('邀请赛赛务台','邀请赛观众席')
  const meta=JSON.stringify({name,mode:config.mode,reports:rounds})
  const play=library(dir,judge,config.mode,true)
  let origin
  async function serve(req,res){
    restrict(res)
    const path=req.url.split('?')[0]
    if(req.method!=='GET'||req.headers.host!==origin?.slice(7)||req.headers.origin&&req.headers.origin!==origin)
      return res.writeHead(403).end()
    if(path==='/')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(home)
    if(path==='/schedule')return res.writeHead(200,{'Content-Type':'application/json'}).end(meta)
    const match=/^\/(first|final|compare)\/(index|zip|film|timeline)(?:\/([1-9]\d{0,6}))?$/.exec(path)
    if(!match||!rounds[match[1]])return res.writeHead(404).end()
    const [,phase,kind,no]=match
    if((kind==='film'||kind==='timeline')!==!!no||Number(no)>rounds[phase].games)return res.writeHead(404).end()
    return play(res,kind,phase,Number(no))
  }
  const srv=createServer((req,res)=>serve(req,res).catch(()=>{
    if(!res.headersSent)res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'})
    res.end('录像打开失败，请核对版本、重新构建或复核本场。')
  }))
  await new Promise((ok,bad)=>{srv.once('error',bad);srv.listen(port,'127.0.0.1',ok)})
  origin='http://127.0.0.1:'+srv.address().port
  return {origin,async close(){await new Promise(done=>{srv.close(done);srv.closeIdleConnections()})}}
}

import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {library,restrict} from '../invite/films.mjs'
import {checkedIndex} from './cup-round.mjs'

export async function watchCup(dir,state){
  const rounds={}
  for(const p of ['first','final','compare'])if(state.reports[p]){
    rounds[p]={games:checkedIndex(dir,state,p).rows.length}
  }
  const html=readFileSync(new URL('../invite/desk.html',import.meta.url),'utf8')
    .replace('<main>','<main data-reader>').replaceAll('邀请赛 · 赛务台','文件赛 · 观众席')
    .replace('邀请赛赛务台','文件赛观众席').replace("first:'首轮试赛',final:'终版积分赛'","first:'上半场',final:'下半场与总榜'")
    .replace('id="download"','id="download" hidden')
  const meta=JSON.stringify({name:state.name,mode:state.config.maps.length===6&&state.config.lanes.length===4&&state.config.draws.first===4?'official':'demo',reports:rounds})
  const play=library(dir,state.judge,'official',true)
  let origin
  async function handle(req,res){
    restrict(res)
    if(req.method!=='GET'||req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin)
      return res.writeHead(403).end()
    const path=req.url.split('?')[0]
    if(path==='/')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
    if(path==='/schedule')return res.writeHead(200,{'Content-Type':'application/json'}).end(meta)
    const pair=/^\/compare\/pair\/([1-9]\d{0,6})\/([A-P])$/.exec(path)
    if(pair&&rounds.compare&&Number(pair[1])<=rounds.compare.games)
      return await play(res,'pair','compare',Number(pair[1]),pair[2])
    const m=/^\/(first|final|compare)\/(index|film|timeline)(?:\/([1-9]\d{0,6}))?$/.exec(path)
    if(!m||!rounds[m[1]]||(m[2]==='index')===!!m[3]||Number(m[3])>rounds[m[1]].games)return res.writeHead(404).end()
    await play(res,m[2],m[1],Number(m[3]))
  }
  const server=createServer((req,res)=>handle(req,res).catch(()=>{
    if(!res.headersSent)res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'})
    res.end('无法打开回放，请核对游戏构建与本场记录。')
  }))
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok)})
  origin='http://127.0.0.1:'+server.address().port
  return {origin,close:()=>new Promise(done=>{server.close(done);server.closeIdleConnections()})}
}

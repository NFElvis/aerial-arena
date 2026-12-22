import {createServer} from 'node:http'
import {existsSync,readFileSync} from 'node:fs'
import {library,restrict} from '../invite/films.mjs'
import {publicFile} from '../invite/io.mjs'
import {checkedIndexBytes,eventBlock} from './cup-round.mjs'

// Only send fields used by the desk. Keep the full published index at its
// original URL. The two projections share the single verified read at open.
function boardData({seats,config,overall,rows,scores:{board,maps,matrix,highlights,changes}}){
  const summary=({ground,collision,blind,peakG})=>({ground,collision,blind,peakG})
  return Buffer.from(JSON.stringify({seats,config,overall,scores:{board,maps,matrix,highlights,changes},
    rows:rows.map(g=>({
      no:g.no,pair:g.pair,draw:g.phase==='compare'?g.draw:undefined,version:g.version,
      map:g.map,arena:g.arena,lane:g.lane,blue:g.blue,red:g.red,swap:g.swap,
      tick:g.tick,seconds:g.seconds,firstWeapon:g.firstWeapon,life:g.life,verdict:g.verdict,
      winner:g.winner,reason:g.reason,comeback:g.comeback,faults:g.faults,stats:g.stats.map(summary)
    }))}))
}

function films({kits,rows}){
  const counts=({shots,hits,damage})=>({shots,hits,damage})
  return {kits,rows:rows.map(g=>({
    no:g.no,sha256:g.sha256,draw:g.draw,map:g.map,pair:g.pair,version:g.version,swap:g.swap,lane:g.lane,
    tick:g.tick,blue:g.blue,red:g.red,
    winner:g.winner,life:g.life,comeback:g.comeback,stats:g.stats.map(counts)
  }))}
}

export async function watchCup(dir,state){
  // Verify all three files before listening. A viewer jumping straight to
  // the final need not parse the 46,080 other games just to see that board.
  const rounds={},pending=new Map(),boards=new Map(),catalog=new Map()
  for(const p of ['first','final','compare'])if(state.reports[p]){
    pending.set(p,checkedIndexBytes(dir,state,p))
    rounds[p]={games:state.reports[p].games}
  }
  function prepare(p){
    if(!pending.has(p))return
    const index=JSON.parse(pending.get(p))
    if(index.rows.length!==rounds[p].games)throw Error('场次数与本轮索引不一致')
    boards.set(p,boardData(index))
    catalog.set(p,films(index))
    pending.delete(p)
  }
  const html=readFileSync(new URL('../invite/desk.html',import.meta.url),'utf8')
    .replace('<main>','<main data-reader>').replaceAll('邀请赛 · 赛务台','文件赛 · 观众席')
    .replace('邀请赛赛务台','文件赛观众席').replace("first:'首轮试赛',final:'终版积分赛'","first:'上半场',final:'下半场与总榜'")
    .replace('id="download"','id="download" hidden')
  const meta=JSON.stringify({name:state.name,mode:state.config.maps.length===6&&state.config.lanes.length===4&&state.config.draws.first===4?'official':'demo',reports:rounds})
  function events(phase,no){
    const path=publicFile(dir,phase,'events',eventBlock(no)+'.csv')
    // An older archive may contain only the merged table.
    return existsSync(path)?path:undefined
  }
  const play=library(dir,state.judge,'official',true,{rounds:catalog,events})
  let origin
  async function handle(req,res){
    restrict(res)
    if(req.method!=='GET'||req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin)
      return res.writeHead(403).end()
    const [path,query]=req.url.split('?')
    if(path==='/')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
    if(path==='/schedule')return res.writeHead(200,{'Content-Type':'application/json'}).end(meta)
    const pair=/^\/compare\/pair\/([1-9]\d{0,6})\/([A-P])$/.exec(path)
    if(pair&&rounds.compare&&Number(pair[1])<=rounds.compare.games){
      prepare('compare')
      return await play(res,'pair','compare',Number(pair[1]),pair[2])
    }
    const m=/^\/(first|final|compare)\/(index|film|timeline)(?:\/([1-9]\d{0,6}))?$/.exec(path)
    if(!m||!rounds[m[1]]||(m[2]==='index')===!!m[3]||Number(m[3])>rounds[m[1]].games)return res.writeHead(404).end()
    const [,phase,kind,no]=m
    if(kind!=='index'||query==='view=board')prepare(phase)
    if(kind==='index'&&query==='view=board'){
      const body=boards.get(phase)
      return res.writeHead(200,{'Content-Type':'application/json','Content-Length':body.length}).end(body)
    }
    await play(res,kind,phase,Number(no))
  }
  const server=createServer((req,res)=>handle(req,res).catch(()=>{
    if(!res.headersSent)res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'})
    res.end('无法打开回放，请核对游戏构建与本场记录。')
  }))
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok)})
  origin='http://127.0.0.1:'+server.address().port
  return {origin,close:()=>new Promise(done=>{server.close(done);server.closeIdleConnections()})}
}

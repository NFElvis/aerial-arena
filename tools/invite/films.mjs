import {join} from 'node:path'
import {phases} from './schedule.mjs'
import {fileURLToPath} from 'node:url'
import {createReadStream,readFileSync,statSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {decodeSortie} from '../../src/sortie.ts'
import {sha} from './draw.mjs'
import {publicFile,read,put} from './io.mjs'
import {fileName} from './verify.mjs'
import {groups,paired} from './change.mjs'
import {timeline} from './timeline.mjs'

export function restrict(res){
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('X-Frame-Options','DENY')
}
export function stream(res,file,headers){
  const size=statSync(file).size
  res.writeHead(200,{'Content-Length':size,...headers})
  createReadStream(file).on('error',()=>res.destroy()).pipe(res)
}
function shell(judge){
  const html=readFileSync(fileURLToPath(new URL('../../dist/index.html',import.meta.url)),'utf8')
  if(!html.includes(judge.fingerprint)||html.split('<!--INVITE-FILM-->').length!==2||
    /<script[^>]+id=["']flight-collection["']/.test(html))throw Error('请运行 npm run build 生成匹配的标准本机网页')
  return html.split('<!--INVITE-FILM-->').map(s=>Buffer.from(s))
}
async function embed(dir,phase,game,judge,mode,reader,frame=0,tag='inviteFilm'){
  const text=readFileSync(publicFile(dir,phase,fileName(game.no)),'utf8')
  if(sha(text)!==game.sha256)throw Error('录像与场次不符，请重新校验')
  const r=await decodeSortie(text,judge)
  if(r.fixture.draw!==game.draw||r.fixture.map!==game.map||r.decision.score.tick!==game.tick)throw Error('录像开局或时刻不匹配')
  const meta=' data-round="'+phase+'" data-number="'+game.no+'" data-reader="'+Number(reader)+'" data-demo="'+Number(mode!=='official')+'" data-frame="'+frame+'"'
  return Buffer.from('<script type="application/octet-stream" id="'+tag+'"'+meta+'>'+gzipSync(text).toString('base64')+'</script>')
}
// Standalone local viewing copy for the producer. Never include the game
// shell (contains built-in bots) in any contestant packet.
export async function offlineFilm(dir,state,phase,no,frame){
  if(!phases.includes(phase)||!state.reports[phase]||!Number.isInteger(no)||no<1||no>state.reports[phase].games)
    throw Error('没有这个已完成的场号')
  const game=read(publicFile(dir,phase,'index.json')).rows[no-1]
  if(!game.tick||game.no!==no||!Number.isInteger(frame)||frame<0||frame>game.tick)throw Error('请选择有画面的比赛和有效的起始帧')
  const [start,end]=shell(state.judge)
  const clip=await embed(dir,phase,game,state.judge,state.config.mode,false,frame)
  const path=join(dir,'screenings',phase+'-'+String(no).padStart(5,'0')+'-t'+frame+'.html')
  put(path,Buffer.concat([start,clip,end]))
  return path
}
export function library(dir,judge,mode,reader=false,{rounds=new Map(),events}={}){
  let flightPage,blocks
  return async function play(res,kind,phase,n,seat){
    if(kind==='zip')return stream(res,publicFile(dir,phase+'.zip'),{'Content-Type':'application/zip',
      'Content-Disposition':'attachment; filename="AA-'+phase+'.zip"'})
    if(kind==='index')return stream(res,publicFile(dir,phase,'index.json'),{'Content-Type':'application/json'})
    if(!rounds.has(phase))rounds.set(phase,read(publicFile(dir,phase,'index.json')))
    const {rows,kits}=rounds.get(phase),game=rows[n-1]
    if(reader&&kind==='pair'&&phase==='compare'){
      if(!game?.pair.includes(seat)||!/^[A-P]$/.test(seat))return res.writeHead(404).end()
      if(!blocks){
        blocks=new Map()
        for(const b of groups(rows).values())for(const row of Object.values(b))blocks.set(row.no,b)
      }
      const b=blocks.get(n),i=game.pair.indexOf(seat),v=game.version[1-i]
      const pair=paired(b,seat,v)
      if(pair.some(x=>!x.tick))return res.writeHead(422,{'Content-Type':'text/plain; charset=utf-8'}).end('本组包括起飞前的程序判负，没有双机画面。')
      const films=await Promise.all(pair.map((row,j)=>embed(dir,phase,row,judge,mode,true,0,'pairedFilm'+j)))
      const alternate=paired(b,seat,v==='1'?'2':'1')
      const alt=alternate.every(x=>x.tick)?alternate[0].no:0
      flightPage??=shell(judge)
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
      res.write(flightPage[0])
      res.write('<div id="pairedFilms" data-side="'+Number(pair[0].red[0]===seat)+'" data-lane="'+game.lane+'" data-alt="'+alt+'"></div>')
      res.write(films[0]);res.write(films[1]);res.end(flightPage[1])
      return
    }
    if(kind==='timeline'){
      const result=await timeline(dir,phase,game,kits,events?.(phase,n))
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify(result))
      return
    }
    const clip=await embed(dir,phase,game,judge,mode,reader)
    flightPage??=shell(judge)
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    res.write(flightPage[0]);res.write(clip);res.end(flightPage[1])
  }
}

import {join} from 'node:path'
import {phases} from './schedule.mjs'
import {fileURLToPath} from 'node:url'
import {createReadStream,readFileSync,statSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {decodeSortie} from '../../src/sortie.ts'
import {sha} from './draw.mjs'
import {publicFile,read,put} from './io.mjs'
import {fileName} from './verify.mjs'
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
async function embed(dir,phase,game,judge,mode,reader,frame=0){
  const text=readFileSync(publicFile(dir,phase,fileName(game.no)),'utf8')
  if(sha(text)!==game.sha256)throw Error('录像与场次不符，请重新校验')
  const r=await decodeSortie(text,judge)
  if(r.fixture.draw!==game.draw||r.fixture.map!==game.map||r.decision.score.tick!==game.tick)throw Error('录像开局或时刻不匹配')
  const meta=' data-round="'+phase+'" data-number="'+game.no+'" data-reader="'+Number(reader)+'" data-demo="'+Number(mode!=='official')+'" data-frame="'+frame+'"'
  return Buffer.from('<script type="application/octet-stream" id="inviteFilm"'+meta+'>'+gzipSync(text).toString('base64')+'</script>')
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
export function library(dir,judge,mode,reader=false){
  let flightPage
  const rounds=new Map()
  return async function play(res,kind,phase,n){
    if(kind==='zip')return stream(res,publicFile(dir,phase+'.zip'),{'Content-Type':'application/zip',
      'Content-Disposition':'attachment; filename="AA-'+phase+'.zip"'})
    if(kind==='index')return stream(res,publicFile(dir,phase,'index.json'),{'Content-Type':'application/json'})
    if(!rounds.has(phase))rounds.set(phase,read(publicFile(dir,phase,'index.json')))
    const {rows,kits}=rounds.get(phase),game=rows[n-1]
    if(kind==='timeline'){
      const result=await timeline(dir,phase,game,kits)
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

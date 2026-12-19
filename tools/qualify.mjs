// Host-only trial after a 45-minute entry is delivered. Do not include this
// module or its output directory in the independent practice package.
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {arenaIds} from '../src/catalog.ts'
import {arenas} from '../src/venues.ts'
import {crew,roster} from '../src/challengers.ts'
import {digest,randomDraw,validDraw} from '../src/contest.ts'
import {edition,HZ,LIMIT,rulesId} from '../src/contestRules.ts'
import {coaches} from './pilot-lab.mjs'
import {ruleBuild} from './rule-build.mjs'
import {entrant,series,verify} from './referee.mjs'

export const holdouts=roster.filter(id=>!coaches.includes(id))
const base=fileURLToPath(new URL('../versions/'+edition+'/',import.meta.url))
const legKey=async(key,id)=>(await digest('qualify/'+key+'/'+id)).slice(0,32)
const json=async file=>JSON.parse(await readFile(file,'utf8'))
const save=(file,data)=>writeFile(file,JSON.stringify(data,null,2),{flag:'wx'})
const roundText=p=>p.wins+' 胜  '+p.draws+' 平  '+p.losses+' 负    '+p.points+' 分    违规 '+p.penalties+' 次'

function report(meta,opponents){
  const overall={points:0,wins:0,draws:0,losses:0,penalties:0}
  const split=[],events=[]
  let complete=0,pending=0
  for(const {id,totals,rows} of opponents){
    const p=totals.players[0]
    for(const field of Object.keys(overall))overall[field]+=p[field]
    complete+=totals.scored
    pending+=totals.pending
    split.push(crew[id].callsign+'　'+roundText(p))
    for(const row of rows){
      if(!row.decision)continue
      const {score:s,failures}=row.decision
      const win=s.winner===row.swap
      const close=s.end>LIMIT||s.tick>=LIMIT||Math.max(...s.life)<=25
      const pick=failures.length?'程序判罚':s.end>LIMIT?'加时':close?'胶着':win?'胜局':'失利'
      const order=failures.length?0:s.end>LIMIT?1:close?2:win?3:4
      const duration=(s.tick/HZ).toFixed(1)
      events.push({pick,order,file:id+'/'+row.file,info:crew[id].callsign+'  '+arenas[row.map].name+'  '+
        (row.swap?'我方红':'我方蓝')+'  '+s.life[row.swap]+'% / '+s.life[1-row.swap]+'%  '+duration+' 秒  '+s.reason})
    }
  }
  const total=holdouts.length*arenaIds.length*2
  const lines=['苍穹竞技场    独立试赛  '+edition+'   '+rulesId,'',meta.entry.callsign+'  /  '+meta.entry.author,
    '计入 '+complete+' / '+total+' 局  '+(pending?'有未完成的换座组，暂不排名':'全部完成'),
    roundText(overall),'','按对手统计',...split,'','看比赛记录',
    '在游戏内打开「赛事中心 → 赛果与规则 → 打开比赛记录」，选择下面的文件。',
    '机况顺序为参赛者 / 王牌。以下以程序判罚、加时和胶着局优先列出，结果来自比赛文件。','']
  for(const event of events.sort((a,b)=>a.order-b.order))lines.push(event.pick+'  '+event.info+'  '+event.file)
  lines.push('','选手文件校验值  '+meta.entry.sha256,'模拟校验值  '+meta.judge.fingerprint,
    '赛程编号  '+meta.key,'这只是小样本试赛。相同的赛程编号可用于对照另一位选手。','')
  return {text:lines.join('\r\n'),overall,complete,pending}
}

export async function qualify(name,{key=randomDraw(),out=base,log=console.log}={}){
  if(!validDraw(key))throw Error('赛程编号需要 32 位小写十六进制字符')
  const [entry,build,foes]=await Promise.all([entrant(name),ruleBuild(),Promise.all(holdouts.map(id=>entrant('ace:'+id)))])
  const judge={...build,runtime:'Node '+process.version+' · '+process.platform+' '+process.arch}
  const meta={version:edition,rules:rulesId,key,judge,entry:entry.card,opponents:foes.map(p=>p.card)}
  await mkdir(out,{recursive:true})
  const dir=await mkdtemp(join(resolve(out),'qualify-')),opponents=[]
  await save(join(dir,'draw.json'),meta)
  log('已锁定 '+entry.card.callsign+'  '+entry.card.sha256.slice(0,12)+'  ·  赛程和录像写入 '+dir)
  for(const [k,id] of holdouts.entries()){
    const part=await series({players:[entry,foes[k]],judge,maps:arenaIds,key:await legKey(key,id),pairs:1,jobs:2,out:join(dir,id)})
    opponents.push({id,totals:part.totals,rows:part.rows})
    log('['+(k+1)+'/'+holdouts.length+']  '+crew[id].callsign+'  '+roundText(part.totals.players[0]))
  }
  const {text,...summary}=report(meta,opponents)
  await save(join(dir,'result.json'),summary)
  await writeFile(join(dir,'战报.txt'),'\ufeff'+text,{flag:'wx'})
  return {dir,...summary}
}

export async function verifyQualifier(dir){
  const [meta,build]=await Promise.all([json(join(dir,'draw.json')),ruleBuild()])
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  if(meta.version!==edition||meta.rules!==rulesId||meta.judge.fingerprint!==build.fingerprint||
    !validDraw(meta.key)||meta.opponents?.length!==holdouts.length)throw Error('试赛版本、选手或赛程编号不匹配')
  const matches=[]
  for(const [i,id] of holdouts.entries()){
    const folder=join(dir,id)
    await verify(folder,null,build)
    const group=await json(join(folder,'summary.json'))
    if(!same(group.maps,arenaIds)||group.pairs!==1||group.key!==await legKey(meta.key,id)||
      !same(group.judge,meta.judge)||!same(group.players,[meta.entry,meta.opponents[i]])||
      meta.opponents[i].identity!=='id:arena.'+id)throw Error('分组与赛程不一致 '+id)
    matches.push({id,totals:group.totals,rows:group.rows})
  }
  const {text,...summary}=report(meta,matches)
  if(!same(summary,await json(join(dir,'result.json')))||await readFile(join(dir,'战报.txt'),'utf8')!=='\ufeff'+text)
    throw Error('汇总与各组计分不符')
  return {dir,...summary}
}
async function main(args){
  const [file,key]=args
  if(!file||file==='--help'){
    console.log('将完成的 entrant.pilot.js 拖到「试赛.cmd」上，或运行 node tools/qualify.mjs 文件.pilot.js [--key=赛程编号]。\n复核使用 node tools/qualify.mjs --verify=试赛目录')
    return
  }
  const checking=file.startsWith('--verify=')
  if(args.length>2||(key&&(!key.startsWith('--key=')||checking)))throw Error('请只指定一份飞行员文件，或一个待核对的比赛目录')
  const r=checking?await verifyQualifier(file.slice(9)):await qualify(file,{key:key?.slice(6)})
  console.log((checking?'复核通过':'试赛结束')+'  '+r.complete+' 局  '+roundText(r.overall)+'\n'+join(r.dir,'战报.txt'))
  if(r.pending){console.error('有场次未完成，本次不宜用于排名');process.exitCode=2}
}
if(import.meta.main)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})

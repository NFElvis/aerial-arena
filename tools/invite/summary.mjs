import {arenaIds} from '../../src/catalog.ts'
import {arenas} from '../../src/venues.ts'
import {changes,breakdown,combined} from './change.mjs'
import {rank,matrices} from './schedule.mjs'
export function overview(rows,seats,phase){
  if(phase==='compare')return {matrix:matrices(rows),changes:changes(rows,seats)}
  const maps=Object.fromEntries(arenaIds.flatMap(id=>{
    const selected=rows.filter(r=>r.map===id)
    return selected.length?[[id,{name:arenas[id].name,board:rank(selected,seats)}]]:[]
  }))
  const board=rank(rows,seats)
  const pilots=board.map(p=>{
    const games=rows.filter(r=>r.blue===p.id||r.red===p.id)
    const byEnemy={},damage={},taken={},at={},shots={}
    let stalls=0,border=0,terrain=0,contact=0
    for(const g of games){
      const me=Number(g.red===p.id),e=me?g.blue:g.red
      const matchup=byEnemy[e]??={games:0,wins:0,draws:0,losses:0,points:0}
      matchup.games++;matchup.points+=g.points[me]
      matchup[g.winner===p.id?'wins':g.winner===null&&g.verdict!=='doubleFault'?'draws':'losses']++
      const side=g.stats[me],other=g.stats[1-me]
      for(const [target,source]of [[damage,side.damage],[taken,other.damage],[at,side.damageAt],[shots,side.shots]])
        for(const [k,n]of Object.entries(source))target[k]=(target[k]??0)+n
      stalls+=side.stall;border+=side.border;terrain+=Number(side.ground>0);contact+=Number(g.contact)
    }
    return {...p,byEnemy,damage,taken,at,shots,terrain,contact,stallSeconds:+stalls.toFixed(2),borderSeconds:+border.toFixed(2)}
  })
  const best=rows.filter(r=>r.winner&&r.verdict==='elimination'&&!r.faults.length)
    .sort((a,b)=>b.comeback-a.comeback||a.no-b.no)
  const highlights=[],pairs=new Set()
  for(const g of best){
    if(pairs.has(g.pair))continue
    pairs.add(g.pair)
    highlights.push({no:g.no,partner:g.no+(g.swap?-1:1),map:g.map,pair:g.pair,deficit:g.comeback,winner:g.winner})
  }
  return {board,pilots,maps,highlights,outcomes:breakdown(rows)}
}
// Keep the two round tables intact for per-map analysis and replay audits.
// All valid seats fly the same number of games in each half. Compare the
// integer numerator first so formatting can never decide a tie.
export function finalStandings(first,final){
  const {seats,config}=final
  if(first.phase!=='first'||final.phase!=='final'||first.session!==final.session||
    first.kitHash!==final.kitHash||!config.weights||JSON.stringify(first.config)!==JSON.stringify(config)||
    first.seats.join()!==seats.join()||seats.join()!==config.seats.join())throw Error('两轮赛程、参赛名单或比赛版本不一致')
  const {weights,draws,maps,lanes}=config
  const games=(seats.length-1)*maps.length*lanes.length*2*draws.first
  if(!games||draws.first!==draws.final||weights.first!==30||weights.final!==70)throw Error('两轮场次或计分权重无效')
  const max=3*games
  function rows(index){
    const table=new Map(index.scores.board.map(p=>[p.id,p]))
    if(index.scores.board.length!==seats.length||seats.some(id=>{
      const p=table.get(id)
      return !p||p.games!==games||!Number.isInteger(p.points)||p.points<0||p.points>max
    }))throw Error('两轮成绩尚未完整，不能发布总榜')
    return table
  }
  const a=rows(first),b=rows(final)
  const board=seats.map(id=>{
    const x=a.get(id),y=b.get(id)
    const weighted=x.points*weights.first+y.points*weights.final
    return {id,rank:0,first:x.points,final:y.points,weighted,points:weighted/max,
      outcomes:combined(first.scores.outcomes?.[id],final.scores.outcomes?.[id]),
      penalties:x.penalties+y.penalties,wins:x.wins+y.wins,net:x.net+y.net}
  })
  const compare=(x,y)=>y.weighted-x.weighted||x.penalties-y.penalties||y.wins-x.wins||y.net-x.net
  board.sort(compare)
  board.forEach((p,i)=>{p.rank=i&&!compare(p,board[i-1])?board[i-1].rank:i+1})
  return {weights,games,max,board}
}

const csvCell=x=>'"'+String(x??'').replaceAll('"','""')+'"'
export function csv(columns,rows){
  return '\uFEFF'+[columns,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'
}
export function scoresCSV(rows){
  return csv(['no','arena','lane','blue','red','seconds','winner','blueLife','redLife','bluePoints','redPoints',
    'reason','comeback','nearest','firstLossTick','lastLossTick','faults','path'],
    rows.map(r=>[r.no,r.arena,r.lane,r.blue,r.red,r.seconds,r.winner??(r.verdict==='doubleFault'?'双负':'平'),...r.life,...r.points,r.reason,r.comeback,r.nearest,
      r.first,r.last,r.faults.map(i=>i?'red':'blue').join('+'),r.path]))
}
export function readme(data){
  const lines=['# 苍穹竞技场 · '+({first:'全员首轮复盘',final:'终版正赛',compare:'改进对照'})[data.phase],
    '',data.config.mode==='official'?'正式赛程':'本机排练，不能作为模型实力排名。',
    '',data.rows.length+' 局，按相同开局交换双方。席位使用代号，战机、装备和动作按实战保留。包内没有参赛源码或原始错误文字。',
    '', '## 先看这里','',
    '- index.json 包含赛程、版本、承诺、逐局战报、配对与分图统计。overview.csv 按比赛编号查找文件。events.csv 按每秒 60 步的实际记录抽取事件。',
    '- 机况单位为点，速度单位为米每秒。发生命中时按本步实际扣除机况计，武器同时命中且触及剩余机况上限时合并计入 joint。射击距离按命中时两机间距分段。表中的部位是主要受损部位。',
    '- launch / flare / hit / kill 分别表示导弹离架、诱饵、命中、击毁。lost / sight 每隔 0.1 秒检查视野。terrain / collision 表示触地或相撞损失，这两类的 by 字段为空。fault 是程序违规，end 代表裁决时刻。',
    '- 先查转折事件，再用 physics.cjs 的 restore 恢复事件前一决策步，换输入试算。录像只表示已经发生的操作。只有主办方对练服务会让对方响应新路线。',
    '- 观众可在匹配版本的游戏中打开「赛事中心 → 赛果与规则 → 打开比赛记录」。选择 replays 下的文件后点回放。参赛者使用随包工具复盘。',
    '- 在本目录运行 node verify.cjs 检查开局、座位、全部录像及榜单。可追加赛前收到的本阶段承诺值以防整包替换。']
  if(data.phase==='first')lines.push('','改版计时内可用 node arena.cjs practice --vs=v1-B --map=coast 挑战 B 首版。选择其他席位，不能读取其程序，终版也未开放。'+(data.config.weights?'上半场得分率占总榜 30%。':'首轮不计冠军。'))
  if(data.phase==='compare')lines.push('','同一批新开局比较首版与终版，记号 12 表示字母靠前者用首版，另一位用终版。11、12、21、22 都各自换边。四格独立于主榜。')
  return lines.join('\n')+'\n'
}

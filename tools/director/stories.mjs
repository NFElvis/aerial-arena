import {join} from 'node:path'
import {persist} from '../duet/persist.mjs'
import {readLog} from './record.mjs'
import {clean} from './events.mjs'
import {checkedIndex} from '../duet/cup-round.mjs'
import {eventAt} from './meet.mjs'
import {makePrompts,recall} from '../duet/prompts.mjs'

export function message(phase,role,count,brief,kitVersion){
  if(phase==='interview'){
    return '比赛和计分已经结束。以下为主办方提供的匿名数字。只用本会话和这些数字接受赛后采访，不得使用工具或修改文件。请用不超过 220 字说明最有效的一项决定、一个误判、中场后保留或放弃的改动，以及多十分钟想验证的一件事。没有证据就标明推测，不发源码，不输出内部思维过程。\n'+JSON.stringify(brief)
  }
  if(role==='recall')return recall
  if(role==='restart')return '原会话恢复。只在本席 Work 读 README.md 和查询 status。未领本轮材料时用 '+(phase==='first'?'start':'start final')+' 领取。'+makePrompts(count,kitVersion)[phase==='first'?0:1].body
  const p=makePrompts(count,kitVersion)[phase==='first'?0:1].body
  return p+'\n\n给赛后复盘留简短的实验记录。只在有重要结果时更新 analysis/notes.md，记所改内容、测量条件、局数、结果、保留或回退。不写内部思维过程、凭据或其他会话资料。笔记不计分，封卷后禁止补写。'
}
export function highlights(meet){
  const meta=eventAt(meet.dir)
  const by=Object.fromEntries(meet.seats.map(id=>[id,{}]))
  for(const phase of ['first','final']){
    if(!meta.reports[phase])continue
    const {scores,rows,overall}=checkedIndex(meet.dir,meta,phase)
    if(phase==='final'){
      if(!overall)throw Error('缺少两轮综合成绩')
      for(const {id,rank,points} of overall.board)by[id].overall={rank,points}
    }
    for(const {id,rank,points,wins,draws,losses,penalties,games} of scores.board){
      by[id][phase]={rank,points,wins,draws,losses,penalties,games}
      if(phase==='final'){
        const pilot=scores.pilots.find(x=>x.id===id)
        by[id].risks={terrain:pilot.terrain,contact:pilot.contact,border:pilot.borderSeconds}
        by[id].maps=Object.values(scores.maps).map(m=>{
          const {points,games}=m.board.find(x=>x.id===id)
          return {name:m.name,points,games}
        }).sort((a,b)=>b.points/b.games-a.points/a.games)
        const win=rows.filter(r=>r.winner===id&&r.verdict==='elimination'&&!r.faults.length)
          .sort((a,b)=>b.comeback-a.comeback||a.life[a.blue===id?0:1]-b.life[b.blue===id?0:1])[0]
        if(win)by[id].best={no:win.no,arena:win.arena,deficit:win.comeback,reason:win.reason,
          against:win.blue===id?win.red:win.blue,seconds:win.seconds,life:win.life[win.blue===id?0:1]}
      }
    }
  }
  if(!meta.reports.compare)return by
  // Compare only paired starts with the other pilot fixed at v1. Never
  // subtract an opening round total from a longer final or count this as points.
  const {rows}=checkedIndex(meet.dir,meta,'compare')
  const base=new Map()
  for(const g of rows)if(g.version==='11')base.set(g.pair+'-'+g.map+'-'+g.lane+'-'+g.draw+'-'+g.swap,g)
  for(const g of rows){
    if(!['12','21'].includes(g.version))continue
    const h=base.get(g.pair+'-'+g.map+'-'+g.lane+'-'+g.draw+'-'+g.swap)
    if(!h)continue
    const id=g.version==='21'?g.pair[0]:g.pair[1]
    const side=g.blue[0]===id?0:1
    if((h.blue[0]===id?0:1)!==side)continue
    const delta=g.points[side]-h.points[side]
    const record=by[id].change??={games:0,better:0,worse:0,delta:0}
    record.games++;record.delta+=delta
    if(delta>0)record.better++
    if(delta<0)record.worse++
    if(delta!==0&&Math.abs(delta)>Math.abs(record.clip?.delta??0))
      record.clip={old:h.no,next:g.no,delta,arena:g.arena,against:g.pair.replace(id,''),side,from:h.points[side],to:g.points[side],before:h.reason,after:g.reason}
  }
  return by
}

// Editorial leads, never causes inferred from a tiny sample or private thoughts.
export function reviewText(meet,plan,state,demo=false){
  const results=state.results
  const ordered=meet.seats.slice().sort((a,b)=>results[a].overall.rank-results[b].overall.rank)
  const change=n=>(n>0?'+':'')+n
  const lines=['# 苍穹竞技场 · '+(demo?'离线脚本演练':'赛后复盘'),'',
    '首轮 '+state.counts.first+' 局，决赛 '+state.counts.final+' 局，改版对照 '+state.counts.compare+' 局。上半场得分率占 30%，下半场占 70%。改版对照不计分。','',
    '在主办台打开「看回放.cmd」，按下方阶段和场号定位。改版对照保持对手首版、开局与红蓝位置相同，依次比较自己的首版和终版。改动常常成组出现，分差只能说明整份程序的变化。','',
    '| 总排名 | 席位 | 综合分 | 上半场名次 / 积分 | 下半场名次 / 积分 | 下半场胜 / 平 / 负 | 换版净增分 |',
    '| ---: | --- | ---: | ---: | ---: | --- | ---: |']
  for(const id of ordered){
    const {first,final,overall,change:c}=results[id]
    lines.push('| '+overall.rank+' | '+id+' | '+overall.points.toFixed(3)+' | '+first.rank+' / '+first.points+' | '+final.rank+' / '+final.points+' | '+final.wins+' / '+final.draws+' / '+final.losses+' | '+(c?change(c.delta):'—')+' |')
  }
  const plain=s=>clean(s,500).replace(/[<>\[\]()*_`|!#]/g,' ')
  for(const id of ordered){
    const {best,risks,maps,change:c}=results[id],s=state.seats[id],p=plan.players[id]
    const events=readLog(join(meet.home,'seats',id,'events.jsonl'))
    const tools=events.filter(e=>e.type==='tool')
    const calls=events.filter(e=>e.type==='call'&&e.role==='recall').length
    const numbers=['first','final'].map(ph=>s[ph]?.used??0)
    lines.push('','## '+id+' 席 · '+plain(p.label||p.model||'异地文件'),'',
      '裁判记录了首轮 '+numbers[0]+' 局练习，改版 '+numbers[1]+' 局练习。'+
      (p.tool==='file'?'异地席未采集开发过程。':'运行器记录了 '+tools.length+' 次工具完成，其中 '+tools.filter(t=>t.failed).length+' 次失败，叫回 '+calls+' 次。'),'',
      '### 录像线索','')
    if(best)lines.push('- 决赛 #'+best.no+'，'+best.arena+' 对 '+best.against+'。比赛长 '+best.seconds+' 秒，'+
      (best.deficit?'一度落后 '+best.deficit+' 点耐久，':'')+'最终获胜，剩余耐久 '+best.life+'。裁判记为「'+best.reason+'」。')
    if(c)lines.push('- '+c.games+' 个同条件对照中，提高得分 '+c.better+' 局，降低得分 '+c.worse+' 局，其余不变。')
    if(c?.clip){
      const x=c.clip
      lines.push('- 对照 #'+x.old+' → #'+x.next+'，'+x.arena+'，本席在'+(x.side?'红':'蓝')+'方，对 '+x.against+' 首版。'+
        '得分从 '+x.from+' 到 '+x.to+(x.before===x.after?'，两局均判为「'+x.before+'」。':'，判定从「'+x.before+'」到「'+x.after+'」。'))
    }
    if(maps.length>1)lines.push('- 各图积分与局数为 '+maps.map(m=>m.name+' '+m.points+' 分 / '+m.games+' 局').join('，')+'。')
    lines.push('- 决赛中本机触地 '+risks.terrain+' 局，双方接触 '+risks.contact+' 局，累计越界 '+risks.border+' 秒。')
    if(s.final?.carry)lines.push('- 终版未取得新合格稿，裁判沿用了首版。')
    const utterances=events.filter(e=>e.type==='interview'||e.type==='notes')
    if(utterances.length){
      lines.push('','### 选手自述（待核实）','')
      for(const ph of ['first','final','interview']){
        const last=utterances.findLast(e=>e.phase===ph)
        if(last)lines.push('- '+({first:'首轮笔记',final:'改版笔记',interview:'赛后采访'})[ph]+' · '+plain(last.text))
      }
    }
  }
  return lines.join('\n')+'\n'
}
export function saveReview(meet,plan,state,demo){
  persist(join(meet.home,'复盘.md'),reviewText(meet,plan,state,demo))
}

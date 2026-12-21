import {rate,signed} from '../invite/change.mjs'
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const row=(items,cell='td')=>'<tr>'+items.map(t=>'<'+cell+'>'+t+'</'+cell+'>').join('')+'</tr>'
const table=(heads,rows)=>'<div class="scroll"><table><thead>'+row(heads,'th')+'</thead><tbody>'+rows.map(r=>row(r)).join('')+'</tbody></table></div>'
const play=(p,g)=>g.tick?'<a href="打开观众席.html?round='+p+'&amp;no='+g.no+'" target="_blank" rel="noopener">#'+g.no+'　'+g.blue+' 对 '+g.red+'</a>':'#'+g.no+' 判罚'
function championship({board,weights,max,games}){
  const rate=points=>(points*100/max).toFixed(2)+'%'
  const detail=board.filter(p=>p.outcomes).map(({id,outcomes:r})=>[id,r.games,...['wins','kill','timed','draws'].map(k=>rate(r[k],r.games)),r.out,r.forfeit,r.losses])
  return '<h2>综合总榜</h2><p>每席每半场 '+games+' 局，满分 '+max+' 积分。两轮得分率按 '+weights.first+'% 与 '+weights.final+'% 计入百分制总评。显示保留三位小数，按未舍入成绩排名。</p>'+
    table(['名次','席位','综合分','上半场积分','得分率','下半场积分','得分率','违规','胜局','净机况'],
      board.map(p=>[p.rank,p.id,'<b>'+p.points.toFixed(3)+'</b>',p.first,rate(p.first),p.final,rate(p.final),p.penalties,p.wins,p.net]))+
    '<h2>两轮胜负构成</h2><p>比例按两轮实际总局数计算。武器击毁率只算武器终结。对手撞地等出局及违规判胜也得 3 分，计入总胜率。到时胜 2 分，普通平局 1 分，全程无损平局 0 分。胜率和加权得分率可能排序不同。</p>'+
    table(['席位','总局数','胜率','武器击毁率','到时胜率','平局率','其他出局胜','判罚胜','负局'],detail)
}
export function cupScores({name,phase:p,rows,scores:s,seats,overall}){
  const compare=p==='compare',title=compare?'改版对照':p==='first'?'上半场成绩':'综合与下半场成绩'
  if(p==='final'&&!overall)throw Error('缺少两轮总榜')
  const leaders=compare?[]:(overall?.board??s.board).filter(x=>x.rank===1)
  const lead=compare?'首版与终版交叉复试':(overall?leaders.length>1?'并列冠军　':'综合冠军　':'上半场领先　')+leaders.map(x=>x.id).join('、')
  const total=compare?'只作复盘，不影响冠军。':p==='first'?'上半场得分率占最终成绩 30%，下半场占 70%。':'同分依次比较两轮合计违规更少、胜局更多、净机况更高。改版对照不计分。'
  let body=''
  if(compare){
    const link=(id,c)=>c?.clip?'<a href="打开观众席.html?round=compare&amp;no='+c.clip.old+'&amp;pair='+id+'" target="_blank" rel="noopener">#'+c.clip.old+' / #'+c.clip.next+'</a>':'—'
    const stats=Object.entries(s.changes).map(([id,c])=>[id,c.first.games,signed(c.first.pp),signed(c.final.pp),'<b>'+signed(c.average)+'</b>',signed(c.gap),link(id,c.first),link(id,c.final)])
    body='<h2>换版前后 · 得分率变化</h2><p>每次只替换自己，固定对手、开局与出发侧。单位为百分点，两列等权平均。差值为对首版减对终版，正数说明这批开局中对旧版本进步更多。同步对照选取分差变化最大的可播放场次。完整分对手数据见 changes.csv。</p>'+
      table(['席位','每列局数','对首版','对终版','平均','差值','同步 · 对首版','同步 · 对终版'],stats)
    const blocks=new Map()
    for(const g of rows){
      const k=g.pair+g.draw+g.swap
      if(!blocks.has(k))blocks.set(k,{})
      blocks.get(k)[g.version]=g
    }
    const versions=['11','12','21','22']
    body+='<h2>各配对积分</h2><p>1 为首版，2 为终版。每格左侧为字母靠前的选手。各列使用同一批开局并交换出发侧。</p>'+
      table(['配对','首 × 首','首 × 终','终 × 首','终 × 终'],Object.entries(s.matrix).map(([k,m])=>[k,...versions.map(v=>m[v].points+' ∶ '+m[v].against)]))
    const seen=new Set(),picks=[]
    for(const b of blocks.values()){
      const pair=b['11'].pair
      if(seen.has(pair)||new Set(versions.map(v=>b[v].winner?.[0]??'-')).size<2)continue
      seen.add(pair);picks.push([pair,esc(b['11'].arena),...versions.map(v=>play(p,b[v]))])
    }
    if(picks.length)body+='<h2>同一个开局，四种组合</h2>'+table(['配对','地图',...versions],picks)
  }else{
    body=(overall?championship(overall)+'<h2>下半场单独成绩</h2><p>以下积分、交手、分图统计与回放均为下半场。</p>':'')+table(['名次','席位','积分','胜','平','负','违规','净机况'],s.board.map(x=>[x.rank,x.id,'<b>'+x.points+'</b>',x.wins,x.draws,x.losses,x.penalties,x.net]))+
      '<h2>两两交手</h2><p>行是自己，列是对手，格内为胜 / 平 / 负。向右滚动可查看全部席位。</p>'+
      table(['席位',...seats],s.pilots.map(x=>[x.id,...seats.map(k=>{
        const y=x.byEnemy[k];if(!y)return '—'
        return '<span class="'+(y.wins>y.losses?'win':y.wins<y.losses?'loss':'')+'">'+y.wins+' / '+y.draws+' / '+y.losses+'</span>'
      })]))+
      '<h2>分图积分</h2>'+table(['席位',...Object.values(s.maps).map(m=>esc(m.name))],s.board.map(x=>[x.id,...Object.values(s.maps).map(m=>m.board.find(y=>y.id===x.id).points)]))
    if(s.highlights.length)body+='<h2>每组各选一场，连同换边局</h2>'+table(['配对','地图','最大落后','原局','换边'],s.highlights.map(h=>[h.pair,esc(rows[h.no-1].arena),h.deficit,play(p,rows[h.no-1]),play(p,rows[h.partner-1])]))
  }
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' · 苍穹竞技场</title><style>body{background:#091722;color:#eff8ff;font:16px/1.6 system-ui,"Microsoft YaHei";margin:auto;max-width:1180px;padding:4vw}small,a,b,.win{color:#82e5dc}.loss,h2{color:#ffb589}h1{font-size:clamp(26px,4vw,42px);margin:10px 0}h2{margin:30px 0 5px;font-size:21px}p{color:#bbccdb}.scroll{overflow:auto;border:1px solid #294556;border-radius:10px}table{border-collapse:collapse;width:100%;white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}td,th{padding:10px 15px;border-bottom:1px solid #243e50}th{color:#adc8db;background:#153349}td:first-child,th:first-child{position:sticky;left:0;text-align:center;background:#173347;font-weight:bold}tbody tr:hover{background:#123349}</style><small>苍穹竞技场　/　'+esc(name)+'　/　'+title+'　·　'+seats.length+' 席　'+(overall?overall.games*seats.length:rows.length)+' 局</small><h1>'+lead+'</h1><p>'+total+'</p><p>终版出榜后双击「看回放.cmd」，保留窗口，再点场号或<a href="打开观众席.html">进入观众席</a>。</p>'+body+'</html>'
}

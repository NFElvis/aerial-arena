const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const row=(items,cell='td')=>'<tr>'+items.map(t=>'<'+cell+'>'+t+'</'+cell+'>').join('')+'</tr>'
const table=(heads,rows)=>'<div class="scroll"><table><thead>'+row(heads,'th')+'</thead><tbody>'+rows.map(r=>row(r)).join('')+'</tbody></table></div>'
const play=(p,g)=>g.tick?'<a href="打开观众席.html?round='+p+'&amp;no='+g.no+'" target="_blank" rel="noopener">#'+g.no+'　'+g.blue+' 对 '+g.red+'</a>':'#'+g.no+' 判罚'
export function cupScores({name,phase:p,rows,scores:s,seats}){
  const compare=p==='compare',title=compare?'改版对照':p==='first'?'首轮诊断':'终版成绩'
  const lead=compare?'首版与终版同场景交叉复试':'第 1 名　'+s.board.filter(x=>x.rank===1).map(x=>x.id).join('、')
  const total=compare?'只作复盘，不影响冠军。':p==='first'?'仅用于中场诊断，首轮积分不带入决赛。':'最终排名只按终版正赛产生，同分依次比较违规、胜局、净机况。'
  let body=''
  if(compare){
    const blocks=new Map()
    for(const g of rows){
      const k=g.pair+g.draw+g.swap
      if(!blocks.has(k))blocks.set(k,{})
      blocks.get(k)[g.version]=g
    }
    const versions=['11','12','21','22']
    body='<h2>各配对积分</h2><p>1 为首版，2 为终版。每格左侧为字母靠前的选手。各列使用同一批开局并交换出发侧。</p>'+
      table(['配对','首 × 首','首 × 终','终 × 首','终 × 终'],Object.entries(s.matrix).map(([k,m])=>[k,...versions.map(v=>m[v].points+' ∶ '+m[v].against)]))
    const seen=new Set(),picks=[]
    for(const b of blocks.values()){
      const pair=b['11'].pair
      if(seen.has(pair)||new Set(versions.map(v=>b[v].winner?.[0]??'-')).size<2)continue
      seen.add(pair);picks.push([pair,esc(b['11'].arena),...versions.map(v=>play(p,b[v]))])
    }
    if(picks.length)body+='<h2>同一个开局，四种组合</h2>'+table(['配对','地图',...versions],picks)
  }else{
    body=table(['名次','席位','积分','胜','平','负','违规','净机况'],s.board.map(x=>[x.rank,x.id,'<b>'+x.points+'</b>',x.wins,x.draws,x.losses,x.penalties,x.net]))+
      '<h2>两两交手</h2><p>行是自己，列是对手，格内为胜 / 平 / 负。向右滚动可查看全部席位。</p>'+
      table(['席位',...seats],s.pilots.map(x=>[x.id,...seats.map(k=>{
        const y=x.byEnemy[k];if(!y)return '—'
        return '<span class="'+(y.wins>y.losses?'win':y.wins<y.losses?'loss':'')+'">'+y.wins+' / '+y.draws+' / '+y.losses+'</span>'
      })]))+
      '<h2>分图积分</h2>'+table(['席位',...Object.values(s.maps).map(m=>esc(m.name))],s.board.map(x=>[x.id,...Object.values(s.maps).map(m=>m.board.find(y=>y.id===x.id).points)]))
    if(s.highlights.length)body+='<h2>每组各选一场，连同换边局</h2>'+table(['配对','地图','最大落后','原局','换边'],s.highlights.map(h=>[h.pair,esc(rows[h.no-1].arena),h.deficit,play(p,rows[h.no-1]),play(p,rows[h.partner-1])]))
  }
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' · 苍穹竞技场</title><style>body{background:#091722;color:#eff8ff;font:16px/1.6 system-ui,"Microsoft YaHei";margin:auto;max-width:1180px;padding:4vw}small,a,b,.win{color:#82e5dc}.loss,h2{color:#ffb589}h1{font-size:clamp(26px,4vw,42px);margin:10px 0}h2{margin:30px 0 5px;font-size:21px}p{color:#bbccdb}.scroll{overflow:auto;border:1px solid #294556;border-radius:10px}table{border-collapse:collapse;width:100%;white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}td,th{padding:10px 15px;border-bottom:1px solid #243e50}th{color:#adc8db;background:#153349}td:first-child,th:first-child{position:sticky;left:0;text-align:center;background:#173347;font-weight:bold}tbody tr:hover{background:#123349}</style><small>苍穹竞技场　/　'+esc(name)+'　/　'+title+'　·　'+seats.length+' 席　'+rows.length+' 局</small><h1>'+lead+'</h1><p>'+total+'</p><p>终版出榜后双击「看回放.cmd」，保留窗口，再点场号或<a href="打开观众席.html">进入观众席</a>。</p>'+body+'</html>'
}

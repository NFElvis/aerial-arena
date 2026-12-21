// Treat the two seat-swaps as one experimental unit. Each sample
// preserves the original allocation of courses by map. Descriptive only.
import {need} from './files.mjs'
export function measured(index,iterations=5000){
  need(['first','final'].includes(index.phase),'对照阶段没有冠军榜')
  const byMap=new Map(),data={a:0,b:0,both:0,pairs:0,split:0,doubleDraw:0}
  for(let i=0;i<index.rows.length;i+=2){
    const x=index.rows[i],y=index.rows[i+1]
    need(y&&x.draw===y.draw&&x.map===y.map&&x.blue==='A'&&y.blue==='B'&&x.red==='B'&&y.red==='A','换边不完整')
    const diff=x.points[0]+y.points[1]-x.points[1]-y.points[0]
    if(!byMap.has(x.map))byMap.set(x.map,[])
    byMap.get(x.map).push(diff)
    data.pairs++
    if(x.winner&&x.winner===y.winner)data[x.winner.toLowerCase()]++
    else if(x.winner&&y.winner)data.split++
    else if(!x.winner&&!y.winner&&!x.faults.length&&!y.faults.length)data.doubleDraw++
    else data.both++
  }
  const sum=a=>a.reduce((t,n)=>t+n,0)
  const uniform=[...byMap.values()]
  let v=372997
  const unit=()=>{v=Math.imul(1664525,v)+1013904223>>>0;return v/4294967296}
  const hist=Array.from({length:iterations},()=>{
    let result=0
    for(const group of uniform)for(let i=0;i<group.length;i++)result+=group[Math.floor(unit()*group.length)]
    return result
  }).sort((a,b)=>a-b)
  return {...data,diff:sum(uniform.flat()),low:hist[Math.floor(.025*iterations)],high:hist[Math.ceil(.975*iterations)-1],iterations,
    maps:Object.fromEntries([...byMap.entries()].map(([k,v])=>[index.scores.maps[k].name,sum(v)]))}
}
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function launchPage(origin=''){
  if(origin)need(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin),'请用本机观众席')
  const instructions='<p>先双击同目录下的 <b>看回放</b> 脚本，等窗口显示本机地址，再刷新本页。播放期间请保留窗口。换了一轮比赛后请重开窗口。</p>'
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>打开观众席 · 苍穹竞技场</title>'+
    '<style>body{font:18px/1.8 Microsoft YaHei,sans-serif;background:#0d1d2c;color:#edf8ff;margin:14vh auto;width:min(85%,660px)}b,a{color:#85dfff}</style>'+
    '<h1>苍穹竞技场　/　观众席</h1>'+instructions+(origin?'<a href="'+origin+'/">进入观众席</a><script>'+
    'const q=new URLSearchParams(location.search),p=q.get("round"),n=Number(q.get("no")),originBase='+JSON.stringify(origin)+';'+
    'let u=originBase+"/";if(["first","final","compare"].includes(p)&&Number.isInteger(n)&&n>0&&n<=9999999)u+=p+"/film/"+n+"?watch=ruling&view=pair&frame=0";'+
    'if(p==="compare"&&/^[A-P]$/.test(q.get("pair"))&&Number.isInteger(n)&&n>0)u=originBase+"/compare/pair/"+n+"/"+q.get("pair");'+
    'if(q.get("silent")==="1")u+=(u.includes("?")?"&":"?")+"silent=1";location.replace(u)</script>':'')+'</html>'
}

export function spotlights(index){
  const compare=index.phase==='compare',rows=index.rows,picks=[]
  const seen=new Set()
  const select=(title,group)=>{
    if(!group||group.some(g=>seen.has(g.no)))return false
    for(const g of group)seen.add(g.no)
    picks.push({title,group})
    return true
  }
  const score=g=>(g.comeback??0)*2+Math.min(g.seconds,90)*.5+(g.verdict==='elimination'?20:0)
  const most=groups=>groups.sort((a,b)=>score(b.at(-1))-score(a.at(-1)))
  if(compare){
    const buckets=new Map()
    for(const g of rows){
      const k=g.draw+'/'+g.swap
      if(!buckets.has(k))buckets.set(k,{})
      buckets.get(k)[g.version]=g
    }
    const blocks=Array.from(buckets.values())
    const won=(g,id)=>g.winner?.[0]===id&&!g.faults.length
    for(const id of ['A','B']){
      const other=id==='A'?'B':'A'
      for(const [before,after]of id==='A'?[['11','21'],['12','22']]:[['11','12'],['21','22']]){
        const rival=before[other==='A'?0:1]==='1'?'首版':'终版'
        const groups=blocks.map(b=>[b[before],b[after]]).filter(([x,y])=>won(x,other)&&won(y,id))
        most(groups).some(group=>select(id+' 从负到胜 · '+other+' 固定'+rival,group))
      }
    }
    const consistent=blocks.filter(b=>new Set(Object.values(b).map(g=>g.winner?.[0]??'draw')).size>1)
    const pool=(consistent.length?consistent:blocks).map(b=>['11','12','21','22'].map(k=>b[k]))
    most(pool).some(group=>select('同一侧出发 · 四种版本组合',group))
  }else{
    const groups=rows.filter(g=>g.swap===0).map(g=>[g,rows[g.no]])
    const fair=groups.filter(pair=>pair.every(g=>g.winner&&!g.faults.length))
    const same=most(fair.filter(([x,y])=>x.winner===y.winner))
    for(const id of ['A','B'])select(id+' 换边仍连胜',same.find(([x])=>x.winner===id))
    select('换边后胜负互换',most(fair.filter(([x,y])=>x.winner!==y.winner))[0])
    const comeback=[...rows].filter(g=>g.winner&&g.comeback>0&&!g.faults.length).sort((a,b)=>b.comeback-a.comeback)
    comeback.some(g=>select('落后再反超 · 最大落后 '+g.comeback+' 点',[g]))
    if(!picks.length)select('第一组完整换边',groups[0])
  }
  return picks
}
const film=(phase,g)=>'<a href="打开观众席.html?round='+phase+'&amp;no='+g.no+'" target="_blank" rel="noopener">#'+g.no+'　'+esc(g.blue)+' 对 '+esc(g.red)+'</a>'
function moments(index){
  return '<h2>先看这几局</h2><p>先双击主办台里的「看回放」脚本，等它显示地址。保留窗口，再点下方场号。左边为蓝方，右边为红方。'+
    (index.phase==='compare'?'编号 1 是首版，2 是终版。每行保留同一开局和出发侧。':'每行的双场保留同一开局，互换红蓝。')+'</p>'+
    spotlights(index).map(x=>'<div class="item"><b>'+esc(x.title)+'</b>　'+esc(x.group[0].arena)+' · 航线 '+x.group[0].lane+
      '<div>'+x.group.map(g=>film(index.phase,g)).join(' ')+'</div></div>').join('')+
    '<p><a href="打开观众席.html" target="_blank" rel="noopener">浏览全部场次与机况曲线</a></p>'
}

export function scorecard(index){
  const compare=index.phase==='compare'
  const t=compare?'改版对照':index.phase==='final'?'终版成绩':'首轮诊断'
  const heading=compare?'同一批新开局，比较首版和改版':index.phase==='first'?'这一轮不计冠军':'只按终版程序的完整换边积分评定'
  let body=''
  if(compare){
    const m=index.scores.matrix.AB
    const cell=(k,label)=>'<div><h3>'+label+'</h3><strong>'+m[k].points+' ∶ '+m[k].against+'</strong><p>A 席 '+m[k].wins+' 胜，'+m[k].draws+' 平，'+m[k].losses+' 负</p></div>'
    body='<section>'+cell('11','A 首版 × B 首版')+cell('12','A 首版 × B 终版')+cell('21','A 终版 × B 首版')+cell('22','A 终版 × B 终版')+
      '</section><p>每格 48 局，左列与右列的区别是 B 是否改版，上排与下排的区别是 A 是否改版。相同开局、双方换座。本页不决定冠军。</p>'
  }else{
    const a=index.scores.board[0],b=index.scores.board[1],r=measured(index)
    const num=x=>x>0?'+'+x:String(x)
    body='<h2>'+(a.rank===b.rank?'两席并列':a.id+(index.phase==='first'?' 首轮领先':' 赢得这场试赛'))+'</h2><section>'+
      [...index.scores.board].sort((a,b)=>a.id.localeCompare(b.id)).map(p=>'<div><h3>'+p.id+' 席</h3><strong>'+p.points+' 分</strong><p>'+
      p.wins+' 胜　'+p.draws+' 平　'+p.losses+' 负</p><p>违规 '+p.penalties+' 局　净机况 '+num(p.net)+'</p></div>').join('')+
      '</section><h2>换边后谁仍然能赢</h2><p>'+r.pairs+' 组中，A 两局全胜 '+r.a+' 组，B 两局全胜 '+r.b+' 组，各胜一局 '+r.split+
      ' 组，均为平局 '+r.doubleDraw+' 组，其他组合 '+r.both+' 组。</p>'+
      '<table><thead><tr><th>地图</th><th>A 积分</th><th>B 积分</th><th>A 减 B</th></tr></thead><tbody>'+
      Object.values(index.scores.maps).map(m=>'<tr><td>'+esc(m.name)+'</td><td>'+m.board.find(p=>p.id==='A').points+'</td><td>'+
        m.board.find(p=>p.id==='B').points+'</td><td>'+num(r.maps[m.name])+'</td></tr>').join('')+'</tbody></table>'+
      '<h2>这批开局能说明多少</h2><p>A 比 B 的总分差为 '+num(r.diff)+' 分。每张图保持同样的局数，把每组红蓝换边绑在一起重复抽样 5,000 次，中间 95% 的总分差在 '+num(r.low)+' 到 '+num(r.high)+' 分之间。</p><p>'+
      (r.low<=0&&r.high>=0?'范围包含 0。换一批开局，优势可能反转。':'这批开局的优势方向较稳定。')+
      ' 这里只衡量本批开局下的波动，不能推广成模型的普遍强弱，不改变裁判名次。</p>'
  }
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>苍穹竞技场 · '+t+'</title><style>a{display:inline-block;color:#8ee3ff;border:1px solid #365971;padding:4px 11px;text-decoration:none;border-radius:6px;margin:6px 2px 3px 0}a:hover,a:focus{background:#205472}.item{padding:12px 0;border-bottom:1px solid #27485d}.item b{color:#bedded}body{margin:0;color:#ecf4fb;font:16px/1.7 "Microsoft YaHei",sans-serif;background:linear-gradient(150deg,#153348,#081625 55%);min-height:100vh}main{max-width:830px;margin:auto;padding:clamp(17px,4vw,56px)}h1{font-size:32px;margin:9px 0 0}h2{font-size:21px;color:#ffb174;margin-top:28px}h3,p{margin:5px 0;color:#cbdde8}small{color:#8adbf4}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;margin-top:20px}section div{border:1px solid #32526b;border-radius:12px;padding:17px 23px;background:#122d41}strong{font-size:29px;color:#86dafa}section div:nth-child(even) strong{color:#ff9e86}table{width:100%;border-collapse:collapse;white-space:nowrap}td,th{padding:9px 5px;border-bottom:1px solid #294256;text-align:right}th:first-child,td:first-child{text-align:left}</style><main><small>苍穹竞技场　/　双模型试赛　·　0.35.4　/　'+index.rows.length+' 局</small><h1>'+t+'</h1><p>'+heading+'</p>'+body+moments(index)+'</main></html>'
}

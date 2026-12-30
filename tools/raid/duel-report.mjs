// Offline reading copy for the paired-route measurements from duel-review.
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const ids=['R2-2-ace','R3-2-ace','R3-1-ace','R3-3-elite']
const sets=await Promise.all(ids.map(id=>readFile('.cache/duel-'+id+'.json','utf8').then(JSON.parse)))
const n=sets[0].rows.length
for(const v of sets){
  assert.equal(v.engine,sets[0].engine)
  assert.deepEqual(v.rows.map(r=>r.seed),sets[0].rows.map(r=>r.seed))
}
const labels=['R2 双机','R3 双机','R3 单挑','R3 三机极限']
const metrics=[['over15','单向平转 ≥ 15 秒','局'],['avgLongest','最长单向平转均值','秒'],['vertical','大幅升降均时','秒'],['near','600 米内平均交战','秒'],['merges','270 米内平均交会','次']]
const bars=metrics.map(([field,caption,unit])=>{
  const values=sets.slice(0,2).map(v=>v.summary[field])
  return '<section><h3>'+caption+'</h3>'+values.map((v,i)=>'<div class="row">R'+(i+2)+' <span><i style="width:'+v/Math.max(1,...values)*100+'%"></i></span><strong>'+v+' '+unit+'</strong></div>').join('')+'</section>'
}).join('')
const css=`
*{box-sizing:border-box}body{color:#dde6ee;background:#0b1320;margin:0;font:15px/1.65 "Microsoft Yahei",sans-serif;font-variant-numeric:tabular-nums}main{max-width:1150px;margin:0 auto;padding:52px 5% 90px}small{color:#f6bb7b;letter-spacing:.21em}h1{font-size:clamp(29px,4vw,53px);margin:12px 0 8px;color:white}h2{margin:42px 0 10px}p{color:#afc0cf}h3{font-size:15px;margin:0 0 9px}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(254px,1fr));gap:12px}section{padding:15px;background:#172536;border-top:2px solid #3e5268}.row{display:flex;align-items:center;gap:14px;font-size:13px;margin:6px 0}.row span{flex:1;background:#203349}.row i{display:block;height:8px;background:#85b0c8}.row+.row i{background:#ff996e}.row strong{text-align:right;width:76px}button,select{color:#f7dbc4;background:#1d3046;padding:9px 15px;cursor:pointer;border:1px solid #40566d;font:inherit;margin:3px}button:hover{background:#45566a}.panel{overflow:auto}table{border-collapse:collapse;min-width:100%;white-space:nowrap}th,td{padding:8px 12px;text-align:right;border-bottom:1px solid #334253}td:first-child,th:first-child{text-align:left}th{font-weight:normal;font-size:13px;color:#9bb0c7}b{color:#ffb078}#track{position:relative;height:132px;margin:20px 14px 4px;border-top:1px solid #44556a;background:repeating-linear-gradient(90deg,#29394c 0 1px,transparent 1px 10%)}#track span{position:absolute;top:18px;height:26px;width:6px;background:#ff995f}#track span.moves{top:58px;background:#88daf0}#track span.phase{top:0;height:105px;background:#fff6;width:1px}#track em{position:absolute;top:106px;font-size:11px;font-style:normal;color:#93a4b5;transform:translateX(-50%)}#list{display:grid;grid-template-columns:repeat(auto-fill,minmax(184px,1fr));gap:6px;color:#c9dae8}#list div{background:#162535;padding:7px 12px;font-size:13px}#list div b{margin-right:12px}#list .moves b{color:#88daf0}#list .phase b{color:#eee}
`
const summary=sets.map(({summary:s},i)=>'<tr><td>'+labels[i]+'</td><td>'+s.wins+' / '+n+'</td><td>'+s.duration+' 秒</td><td>'+s.thirdStage+'</td><td>'+[s.lance,s.salvo,s.sun].map(x=>i?x:'—').join(' / ')+'</td><td>'+[s.过失速反咬,s.跃升翻顶,s.倒扣俯冲].map(x=>i?x:'—').join(' / ')+'</td></tr>').join('')
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>黑日决战 · 航迹与镜头</title><style>${css}</style><main>
<small>苍穹竞技场　 /　 黑日决战　 /　 试飞记录</small><h1>折锋还在绕圈吗？</h1>
<p>取开局 ${sets[0].rows[0].seed} 至 ${sets[0].rows.at(-1).seed}，前两组固定同一支双机编队对阵普通王牌。下面的指标从每秒 60 步的真实飞行数据计算，镜头和动作名称不参与计时。</p>
<article>${bars}</article>
<p>单向平转指水平航向每步变化超过 0.002 弧度，转向持续相同，垂直速度小于空速的 45%。允许短暂停顿，连续 26 步未转则重新计数。大幅升降按垂直速度绝对值超过 75 米每秒计算。交会后须先拉开至 550 米外才再次计数。上图均时为每局平均。</p>
<h2>训练对照</h2><div class="panel"><table><tr><th>内置驾驶员</th><th>通关</th><th>平均时长</th><th>进入三阶段</th><th>贯星 / 赤潮 / 日冕</th><th>反咬 / 翻顶 / 倒扣</th></tr>${summary}</table></div><p>后三列按发生过对应事件的对局数统计。R2 沿用旧武器与机动定义。本页是程序对战表现，玩家可从相同开局亲自试飞。</p>
<h2>按事件找镜头</h2><p>选择内置精选或任一对照局。橙色为折锋武器发射，蓝色为机动，细白线为阶段变化。时间单位为秒。完整录像在游戏「战斗录像」中选择相同编号，其他对照局可按开局号重新观战。</p>
<button data-demo="2,7147">单机险胜 #7147</button><button data-demo="1,7120">双机迎击 #7120</button><button data-demo="3,7125">三机绝境 #7125</button>
<div><select id="mode" aria-label="战斗类型"></select><select id="seed" aria-label="开局编号"></select></div><p id="result"></p><div id="track"></div><div id="list"></div>
</main><script>
const data=${JSON.stringify(sets.map(s=>s.rows)).replaceAll('<','\\u003c')},labels=${JSON.stringify(labels)}
const q=id=>document.getElementById(id),mode=q('mode'),seed=q('seed')
labels.forEach((name,i)=>mode.add(new Option(name,i)))
data[0].forEach((v,i)=>seed.add(new Option('#'+v.seed,i)))
function render(){
  const v=data[mode.value][seed.value],aliases={salvo:'赤潮',sun:'日冕',lance:'贯星',frost:'霜刃'}
  q('result').textContent=v.reason+' · '+v.seconds+' 秒 · 最长平转 '+v.longest+' 秒 · 大幅升降 '+v.vertical+' 秒 · 近距交会 '+v.merges+' 次'
  const shots=v.shots.map(([t,k])=>[t,aliases[k]||k,'shots'])
  const all=shots.concat(v.figures.map(([t,k])=>[t,k,'moves']),v.phases.map((t,i)=>[t,'阶段 '+(i+2),'phase'])).sort((a,b)=>a[0]-b[0])
  const list=q('list'),track=q('track')
  list.replaceChildren();track.replaceChildren()
  for(let i=0;i<=10;i++){
    const e=document.createElement('em');e.style.left=i*10+'%';e.textContent=Math.round(i*v.seconds/10);track.append(e)
  }
  for(const [t,k,c] of all){
    const mark=document.createElement('span'),row=document.createElement('div'),time=document.createElement('b')
    time.textContent=(t/60).toFixed(1)+' s';row.append(time,k);row.className=mark.className=c;list.append(row)
    mark.style.left=100*t/60/v.seconds+'%';mark.title=row.textContent;track.append(mark)
  }
}
function pick(i,n){mode.value=i;seed.selectedIndex=Math.max(0,data[i].findIndex(x=>x.seed===n));render()}
for(const b of document.querySelectorAll('button'))b.onclick=()=>pick(...b.dataset.demo.split(',').map(Number))
mode.onchange=seed.onchange=render;pick(2,7147)
</script></html>`
await writeFile('.cache/航迹与镜头.html',page)

// Make an offline flight card from measurements instead of hard-coded scores.
// Run sky-lab.mjs with --holdout, sky-ridge.mjs with --deep and provide both JSON files.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fleet,jetIds} from '../../src/fleet.ts'
const [lab,ridge,out,poster]=process.argv.slice(2)
const preview=poster?readFileSync(poster):null
if(preview)assert.ok(preview[0]===255&&preview[1]===216&&preview.length<=1500000,'预览图应为飞行实录的 JPEG 帧')
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const {lines,panels,rear}=read(lab),terrain=read(ridge)
const meta=jetIds.map(j=>[fleet[j].name,fleet[j].code])
const id=x=>jetIds.indexOf(x.jet)
const data={
  meta,
  lines:lines.map(x=>[id(x),+x.original,x.clock,x.v,x.duration,x.pixels,x.held]),
  panels:panels.map(x=>[id(x),+x.original,x.rate,x.v,x.fps,x.mean,x.backtrack,x.stop]),
  rear:rear.map(x=>[id(x),x.angle,x.v,x.clock,x.held]),
  terrain:[terrain.length,terrain.filter(x=>!x.auto&&!x.protect).length,
    ...['n','jumps','large'].map(k=>terrain.reduce((s,r)=>s+r[k],0)),Math.max(...terrain.map(x=>x.peak))]
}
assert.deepEqual([lines.length,panels.length,rear.length,terrain.length],[1620,600,360,2190])
assert.ok([...lines,...rear].every(x=>x.held>0&&!x.reason)&&rear.every(x=>!x.stall))
assert.ok(lines.every(x=>[172,209,277].includes(x.v)))
assert.ok([...data.lines,...data.panels,...data.rear].every(r=>r.every(Number.isFinite)&&r[0]>=0))
const page=String.raw`<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>五机试飞对照 · 苍穹竞技场 R12.1</title>
<style>
*{box-sizing:border-box}
:root{font:15px/1.6 "Microsoft YaHei UI",sans-serif;color:#eef6fc;background:#08111c;color-scheme:dark;--a:#8fe0f1;--b:#ffca91;--low:#a2b7ca;--line:#2b3d4d}
body{margin:0;background:radial-gradient(ellipse at 14% 10%,#1b3649 0%,transparent 52%);min-height:100vh}
main{max-width:1460px;width:93%;margin:auto;padding-bottom:38px}
header,nav,.sub,.key,.filters,.toolbar{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
header{justify-content:space-between;padding:23px 0 20px;border-bottom:1px solid #55748866}
.brand{letter-spacing:2px;font-weight:bold;color:#dcebf8}
.brand i{font-style:normal;margin-left:16px;letter-spacing:1px;font-size:13px;color:var(--b)}
svg{vertical-align:-4px;margin-right:12px}
a,button,select,.file{border:1px solid #57768b7d;background:#11213188;color:#d8ebf7;text-decoration:none;padding:8px 14px;border-radius:5px;font:inherit;font-size:14px;cursor:pointer}
a:hover,button:hover,select:hover,.file:hover{border-color:var(--a);color:white}
button[aria-pressed=true],.home{background:var(--a);border-color:var(--a);color:#0d2130;font-weight:bold}
h1,h2,p{margin:0}h1{font-size:clamp(27px,2.55vw,40px);line-height:1.3;letter-spacing:2px}
h2{font-size:21px;letter-spacing:1px}
.sub{margin:26px 0 20px;align-items:end;justify-content:space-between}
p,.note{color:var(--low);font-size:14px}
section{border:1px solid var(--line);border-radius:10px;background:#0c1926e6;overflow:hidden}
.grid{display:grid;grid-template-columns:1.35fr 1fr;gap:18px}
video{display:block;width:100%;aspect-ratio:16/9;background:black}
nav{gap:6px;padding:13px 14px 9px}
nav button{flex:1;padding:7px 5px;font-size:13px;white-space:nowrap}
#caption{padding:4px 19px 17px;min-height:63px}
.stats{padding:20px}
.stats .key{margin-top:17px;justify-content:space-between;gap:4px;align-items:baseline}
.key span{font-size:12px;color:var(--low)}
.toolbar{gap:5px;margin-top:14px}
.toolbar button{flex:1;padding:6px 2px;font-size:13px;white-space:nowrap}
.filters{gap:5px;margin-top:9px}
.filters select{flex:1;min-width:0;padding:5px 2px;font-size:13px}
#rows{margin:4px 0 12px;font-variant-numeric:tabular-nums}
.row{display:grid;grid-template-columns:4em 1fr 85px;align-items:center;gap:13px;min-height:54px;border-bottom:1px solid #223747}
.row strong{font-size:16px}
.row small{display:block;font-size:11px;line-height:1.1;color:var(--low);letter-spacing:.7px}
.bars,.nums{display:grid;gap:5px}
.bars div{width:100%;height:7px;border-radius:2px;background:linear-gradient(to right,#b47851,var(--b))}
.bars div:last-child{background:linear-gradient(to right,#337995,var(--a))}
.nums{text-align:right;font-size:14px;font-weight:600;line-height:1.13}
.nums span:first-child,.old{color:var(--b)}
.nums span:last-child,.new{color:var(--a)}
#explain{font-size:13px;min-height:40px}
.lower{display:grid;grid-template-columns:1.35fr 1fr;gap:18px;margin-top:18px}
.lower section{padding:19px 21px}
.lower p{margin-top:8px}
details{border-top:1px solid var(--line);margin-top:15px;padding-top:12px}
summary{cursor:pointer;color:var(--a);font-size:14px}
.file{display:inline-block;margin-top:13px}
#trace{width:100%;accent-color:var(--a)}
#traceInfo{font-variant-numeric:tabular-nums;white-space:pre-wrap}
canvas{width:100%;height:108px;display:block}
#traceBlock[hidden]{display:none}
.note{margin-top:20px}
@media(max-width:1030px){.grid,.lower{grid-template-columns:1fr}.row{min-height:53px}}
@media(max-width:600px){.brand i{display:none}.sub{margin:16px 0}.sub p{font-size:12px}.stats,.lower section{padding:14px}.toolbar button{font-size:12px}nav{display:grid;grid-template-columns:1fr 1fr}.filters select{flex-basis:40%}.row{grid-template-columns:3em 1fr 74px;gap:8px}.key{margin-top:10px}.key h2{font-size:18px}header{padding:13px 0}.home{font-size:12px;padding:5px 9px}}
</style></head>
<body><main>
<header><div class="brand"><svg width="36" height="22" viewBox="0 0 48 30" aria-hidden="true"><path fill="#ffca91" d="M1 3 15 5 22 12 24 1 26 12 33 5 47 3 29 21 36 27 24 24 12 27 19 21Z"/></svg>苍穹竞技场<i>R12.1　 /　 环视</i></div><a class="home" href="../苍穹竞技场.html">进入总机库　↗</a></header>
<div class="sub"><h1>五机试飞对照</h1><p>模拟鼠标输入　·　实战画面与独立测试分列　·　2027.01.01</p></div>
<div class="grid">
<section><video id="film" __POSTER__ src="环视飞控实录.mp4" preload="auto" controls playsinline aria-label="逆翎斜下对比与环视飞行实录"></video>
<nav aria-label="影片章节"><button>向右回头</button><button>斜下 · 原版</button><button>斜下 · 新版</button><button>向上越顶</button></nav>
<p id="caption"></p></section>
<section class="stats">
<h2>同一架飞机，换一套操控</h2>
<div class="toolbar" aria-label="对照指标"><button>斜下跟手</button><button>横移跟瞄</button><button>来回摆翼</button><button>后半球</button></div>
<div class="filters"></div>
<div class="key"><strong id="metric"></strong><span id="legend"></span></div>
<div id="rows"></div><p id="explain"></p>
</section>
</div>
<div class="lower">
<section><h2>怎么读这组数据</h2>
<p>实录四段都从同一个余烬开局起飞。逆翎装猎隼和 PPDDSSFF。斜下两段在 1920 × 1080 下，都向右移 140 像素、向下移 242 像素，用时 10 个模拟步。后向与越顶段用加力，全片按原速播放。</p>
<p>图表是另一组测试。可在上方改方向、空速和节奏，查看全部或单一组合。条越短越好。少数条件下旧飞控仍快一点，例如隼影在时速 752 公里时短距离斜拉。</p>
<details><summary>开局、配装和判据</summary>
<p>每秒 60 步。从开始拉动起算。前向用机头和白圈相差不超过 1.67°、后向用 3°，都要连续保持 12 步。记这段稳定时间的第一步。速度采用起始真空速，像素表示鼠标位移。</p>
<p>前向从 1,860 米开始。横移从 1,310 米开始，按不同频率向右跟随再反向。后向从 2,200 米开始，开加力，直接指定 12 个方位与 120°、154°、168° 三组目标，检验已给定方向时机体能否转回。实际拖动时飞机也会同步转动。</p>
<p>五架都用猎隼，逆翎挂 PPDDSSFF，另外四架用 MMMMSSLB。测量使用正式飞行模拟，关闭低空辅助，无敌机射击。统计为每种选择下的中位数。手感仍请以自己试飞为准。</p>
</details></section>
<section><h2>白圈与山脊</h2><p id="ridge"></p>
<details><summary>查看自己导出的白圈记录</summary>
<p>飞行时按 P 导出，再在这里选文件。记录留在本机。上方琥珀线是每次记录中最大的鼠标位移，蓝线是相邻白圈在屏幕上的距离。两者单位均为像素。高峰也可能来自主动甩鼠标、切换视角或低帧率。</p>
<label for="log" class="file">选择白圈记录</label><input id="log" type="file" accept=".json" hidden>
<p id="traceMsg" role="status"></p><div id="traceBlock" hidden><canvas id="graph" width="900" height="200"></canvas>
<input id="trace" aria-label="选择飞行记录帧" type="range" min="0" step="1"><p id="traceInfo"></p></div>
</details></section></div>
<div class="note">从「经典飞行」打开机动试飞或尾追靶场。中键回中，C 自由观察，V 切换驾驶视角。</div>
</main><script>
const {meta,lines,panels,rear,terrain}=__FLIGHT_DATA__;
const get=id=>document.getElementById(id)
const buttons=(css,idx)=>document.querySelectorAll(css+' button').forEach((e,i)=>e.setAttribute('aria-pressed',String(i===idx)))
const film=get('film'),times=[0,376/60,554/60,732/60]
const words=[
 '向右甩动到机头外约 128°，然后停手。白圈指向的地方保持不变，等机头追上它。',
 '旧版用 1.95 秒对准，最大倾斜约 79°。注意右下拉后机翼如何侧倾。',
 '新版用 0.65 秒对准，最大倾斜约 35°。相同的鼠标位移下，先压机头，缩短滚转。',
 '向上拉到后半球。越过头顶时观察机翼、地平线和白圈的相对位置。']
let chapter=-1
function highlight(i){
 if(i===chapter)return
 buttons('nav',i);get('caption').textContent=words[i];chapter=i
}
film.ontimeupdate=()=>highlight(times.findLastIndex(x=>film.currentTime+.001>=x))
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>{film.currentTime=times[i]+.005;highlight(i);film.play().catch(()=>{})})
highlight(0)
const median=a=>{
 const s=[...a].sort((x,y)=>x-y)
 return (s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2
}
const el=(name,txt='')=>{const e=document.createElement(name);e.textContent=txt;return e}
const captions=['稳定对准用时','机头跟瞄误差','多余滚转角度','转向后稳定用时']
const explain=[
 '每架机测试六个方向。默认只看五、七点钟方向，也可对照其余四个方向。',
 '匀速横移一段后，统计最后 1.3 秒里机头和白圈的平均夹角。',
 '匀速横移最后 1.3 秒里，机翼来回滚过的角度扣掉实际倾角变化。数值越大，往返摆动越多。',
 '全组 360 次高空后向指令均稳定对准，未失速。这里测已有后向目标后的转向用时，未计入鼠标操作时间。'
]
const speed=['空速',v=>Math.round(v*3.6)+' km/h']
const config=[
 [[2,'方向',x=>x+' 点钟'],[3,...speed],[4,'拉动用时',x=>Math.round(x/60*1000)+' 毫秒'],[5,'移动距离',x=>x+' 像素']],
 [[2,'跟瞄速度',x=>x+'° 每秒'],[3,...speed],[4,'输入频率',x=>x+' 次/秒']],
 null,
 [[1,'指向角',x=>x+'°'],[2,...speed],[3,'方向',x=>x+' 点钟']]
]
config[2]=config[1]
function change(k){
 buttons('.toolbar',k)
 const data=[lines,panels,panels,rear][k],fields=document.querySelector('.filters')
 const previous=k===1||k===2?[...fields.querySelectorAll('select')].map(x=>[x.title,x.value]):[]
 fields.replaceChildren()
 const controls=config[k].map(([col,title,show])=>{
   const field=el('select')
   field.title=title;field.setAttribute('aria-label',title)
   if(!k&&col===2)field.add(new Option('五、七点','diag'))
   field.add(new Option('全部'+title,''))
   for(const n of [...new Set(data.map(x=>x[col]))].sort((a,b)=>a-b))field.add(new Option(show(n),String(n)))
   const keep=previous.find(x=>x[0]===title)
   if(keep&&[...field.options].some(x=>x.value===keep[1]))field.value=keep[1]
   field.onchange=draw;fields.append(field)
   return [col,field]
 })
 function draw(){
   const chosen=data.filter(d=>controls.every(([col,f])=>!f.value||(f.value==='diag'?[5,7].includes(d[col]):d[col]===+f.value)))
   const seconds=k===0||k===3,unit=seconds?' 秒':'°',col=[6,5,6,4][k]
   const rows=meta.map((m,i)=>(k===3?[0]:[1,0]).map(orig=>median(chosen.filter(r=>r[0]===i&&(k===3||r[1]===orig)).map(r=>r[col]))))
   const peak=Math.max(.001,...rows.flat()),plot=get('rows')
   get('metric').textContent=captions[k]
   get('legend').innerHTML=(k===3?'':'<b class="old">R12</b>　')+'<b class="new">R12.1</b>　每机 '+chosen.length/meta.length/(k===3?1:2)+' 组'
   plot.replaceChildren()
   for(const [i,values] of rows.entries()){
     const r=el('div'),jet=el('strong',meta[i][0]),bars=el('div'),nums=el('div')
     jet.append(el('small',meta[i][1]))
     r.className='row';bars.className='bars';nums.className='nums'
     for(const v of values){
       const bar=el('div')
       bar.style.width=(100*v/peak)+'%'
       bars.append(bar);nums.append(el('span',(Math.round((v+Number.EPSILON)*100)/100).toFixed(2)+unit))
     }
     r.append(jet,bars,nums);plot.append(r)
   }
   get('explain').textContent=explain[k]
 }
 draw()
}
document.querySelectorAll('.toolbar button').forEach((b,i)=>b.onclick=()=>change(i))
change(0)
const [count,off,frames,jumps,raised,peak]=terrain
get('ridge').textContent='六张地图共 '+count.toLocaleString()+' 条测试航线，包含 '+off.toLocaleString()+' 条关闭低空辅助且未触发边界返航的航线。扣除本步鼠标位移后，'+frames.toLocaleString()+' 步里超过 60 等效像素的有 '+jumps+' 步，最大 '+peak.toFixed(1)+' 像素。算入操作后有 '+raised+' 步超过阈值。这里按 1080 像素高折算，包含刻意撞山重生。无法据此确定原先跨山跳圈的唯一原因。'
const slider=get('trace'),graph=get('graph')
get('log').onchange=async e=>{
 const f=e.target.files[0]
 if(!f)return
 const block=get('traceBlock'),msg=get('traceMsg')
 block.hidden=true;msg.textContent=''
 try{
   if(f.size>3000000)throw Error()
   const {format,frames:rows}=JSON.parse(await f.text())
   if(format!=='AA-R12.1-sight'||!Array.isArray(rows)||!rows.length||rows.length>720)throw Error()
   const good=q=>q===null||Array.isArray(q)&&q.length===2&&q.every(Number.isFinite)
   if(!rows.every(r=>r&&good(r.ring)&&[r.elapsedMs,r.tick,r.dx,r.dy,r.largest,r.clearance].every(Number.isFinite)))throw Error()
   const raw=rows.map(x=>x.largest)
   const delta=rows.map(({ring:v},i)=>{
     const w=rows[i-1]?.ring
     return v&&w?Math.hypot(v[0]-w[0],v[1]-w[1]):null
   })
   const maximum=Math.max(2,...raw,...delta)
   if(!Number.isFinite(maximum)||maximum>1000000)throw Error()
   block.hidden=false;slider.max=String(rows.length-1)
   const peak=Math.max(...delta.map(x=>x??-1))
   slider.value=String(Math.max(0,delta.indexOf(peak)))
   const sx=i=>4+892*i/Math.max(1,rows.length-1)
   function show(){
     const i=+slider.value,r=rows[i],c=graph.getContext('2d')
     c.fillStyle='#07111e';c.fillRect(0,0,900,200)
     for(const [points,ink] of [[raw,'#ffca91'],[delta,'#8fe0f1']]){
       c.beginPath();c.strokeStyle=ink;c.lineWidth=3
       let start=true
       points.forEach((v,k)=>{
         if(v===null){start=true;return}
         const x=sx(k),y=194-185*v/maximum
         if(start)c.moveTo(x,y);else c.lineTo(x,y)
         start=false
       })
       c.stroke()
     }
     c.fillStyle='#fff';c.fillRect(sx(i)-1,0,2,200)
     const gap=delta[i]==null?'无连续白圈':delta[i].toFixed(1)+' 像素'
     let status=r.assistEnabled?r.assistActive?'低空辅助介入':'低空辅助待命':'低空辅助关'
     if(r.returnTurn||r.returnDive)status+=' · 返航'
     if(r.respawned)status+=' · 重生'
     get('traceInfo').textContent='第 '+(i+1)+' / '+rows.length+' 条　'+(r.elapsedMs/1000).toFixed(3)+' 秒　模拟步 '+r.tick+'\n单次输入峰值 '+r.largest.toFixed(1)+'　处理后合计 ('+r.dx.toFixed(1)+', '+r.dy.toFixed(1)+')\n白圈位移 '+gap+'　离地 '+r.clearance.toFixed(0)+' 米　'+status
   }
   slider.oninput=show
   graph.onclick=e=>{slider.value=String(Math.round((rows.length-1)*e.offsetX/graph.clientWidth));show()}
   show()
 }catch{msg.textContent='请选择本版在暂停页导出的白圈记录。战斗录像请从总机库打开。'}
}
</script></body></html>`
const cover=preview?'poster="data:image/jpeg;base64,'+preview.toString('base64')+'"':''
writeFileSync(out,page.replace('__POSTER__',cover).replace('__FLIGHT_DATA__',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
console.log('五机对照',out,'前向',lines.length,'横移',panels.length,'后向',rear.length,'航线',terrain.length)

// Frozen flight traces from tools/flight-compare.mjs. No second physics
// runtime, access to private sources, mouse capture or changes to settings.
export {}
type Run={name:string,trace:number[][]}
declare const LAB_DATA:{models:Record<string,Run[]>,angular:{cases:number}}
declare const LAB_CSS:string

const samples=LAB_DATA
const series=[
  {id:'old',title:'旧版隼影',note:'0.17.0',color:'#b9c4e0',dash:'4 6'},
  {id:'sky',title:'SkyDuel',note:'参考机',color:'#ffac65',dash:''},
  {id:'arena',title:'新版隼影',note:'0.18.0',color:'#58e1e2',dash:''}
]
const tasks:[string,string,number,string,string][]=[
  ['pull','平飞拉起',7,'持续拉满 1 秒','对照右侧的机头方向与实际爬升角。机头已经向上，飞机仍会沿原来的方向飞一段。'],
  ['fast','高速拉起',7,'持续拉满 1 秒','和「平飞拉起」相比，只有初速度不同。高速下，机头抬起相同角度需要的时间会变。'],
  ['roll','滚转松杆',5,'向右滚转 1.2 秒，再松杆 1.3 秒','拖过 1.2 秒观察收杆后的滚转。可以切到「滚转速度」看机翼何时停住。'],
  ['reverse','左右反向',10,'带杆右滚 0.7 秒，反向左滚，再松杆','先观察操作反向时的滚转速度，再看侧倾角。旋转减速到零时，飞机可能仍然倾斜。'],
  ['mixed','组合操纵',9,'右滚、抬头并短时偏航，随后收杆','三轴同时运动时互相影响。切换航向和高度，查看同一组动作最终把飞机带到了哪里。'],
  ['rudder','偏航微调',8,'向右偏航四成，半秒后松开','机头先摆向一边，实际航向随后变化。注意机头回中后还保留了多少侧向位移。'],
  ['slow','低速收杆',6,'拉满 1 秒，再松杆 1 秒','在低速时拉杆，注意松杆后机头恢复的速度。结合高度变化一起看。'],
  ['cruise','平飞松杆',2,'水平进入，保持中立 6 秒','两机从相同水平姿态开始，保留各自的自动配平。松杆时爬升或下降，不能单凭这一项评定精度。']
]
const metrics:[number,string,string][]=[
  [7,'实际爬升角','°'],[6,'机头仰角','°'],[5,'侧倾角','°'],[10,'滚转速度','°/秒'],
  [4,'飞行速度','公里/小时'],[2,'高度变化','米'],[9,'实际航向','°'],[8,'机头朝向','°'],[1,'侧移','米']
]
const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const plane='<path d="M-46 -1l-10 -16h8l14 13 21 1 15 -4h8l6 3 24 2 16 4 -19 2 -48 1 -29 -2 -14 2 -3 -2 9 -1z"/>'
document.title='试飞对照 · 苍穹竞技场'
document.head.querySelector('style')!.textContent=LAB_CSS
document.body.innerHTML=`
<header><a class="brand" href="?"><svg viewBox="0 0 40 40"><path d="M20 1 39 34 20 24 1 34Z"/></svg>苍穹竞技场</a>
<span>飞行动力学　/　0.18.0</span><a class="back" href="?">← 返回大厅</a></header>
<main>
<section class="intro"><div><div class="tag">飞行记录　/　01 — 08</div><h1>同一组操作，三条航迹</h1>
<p>这是 0.18.0 的存档。拖动时间对照两版隼影与 SkyDuel 参考机。试飞链接运行当前版本。</p></div>
<a class="test" href="?tour=coast&route=handling&jet=falcon&physics=realistic">当前版本试飞　↗</a></section>
<nav aria-label="试飞项目">${tasks.map((t,i)=>`<button data-case="${i}">${t[1]}</button>`).join('')}</nav>
<div class="board">
  <section class="panel">
    <div class="bar"><h2 id="testName"></h2><select aria-label="曲线指标" id="metric">${metrics.map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></div>
    <p id="condition"></p>
    <div class="legend">${series.map((s,i)=>`<button data-line="${i}" style="--ink:${s.color}" aria-pressed="true" title="显示或隐藏该曲线"><i></i>${s.title}</button>`).join('')}</div>
    <div id="graph"></div>
    <div class="runner"><button id="play">慢放 ¼×</button><input id="time" type="range" min="0" step="1" aria-label="试飞时间"><output id="clock"></output></div>
  </section>
  <section class="panel instruments"><div class="bar"><h2>同一时刻</h2><span class="tag">机头　 /　 航迹</span></div>
    <div id="figures"></div>
    <div id="interpret"></div>
  </section>
</div>
<section class="faults">
  <div><h2>隼影部件试飞</h2><p>同一架飞机、同一组动作，每次只改变一个部件。打开后按 T 接管。</p></div>
  <div class="faultlinks">${[['intact','完好对照'],['leftWing','左翼'],['rightWing','右翼'],['powerLoss','动力'],['tailLoss','尾翼'],['hullLoss','机身']].map(([id,name])=>`<a href="?tour=coast&route=${id}&physics=realistic">${name} ↗</a>`).join('')}</div>
</section>
<details><summary>试验条件和数据来源</summary>
 <p>三组都从 2100 米水平飞行开始，机翼水平、机头仰角为零、半油门、不加力。每秒输入 60 次、物理更新 120 次，每秒保留 20 个样本。两架隼影用机体直控，保留各版的内部飞控与配平。图中不含鼠标教官的追随动作。</p>
 <p>参考机来自 SkyDuel 的 C++ 飞行实现，版本 8dd00c8。图表使用试飞时保存的数值。机体、推力和操纵规律各异，曲线差异无法直接证明哪架更接近真机。旧版和新版的部分曲线很接近，点击图例可单独查看。</p>
 <p>单独核对旋转方程时，给两边相同惯量、力矩与转速，${samples.angular.cases} 组角加速度结果一致到浮点数舍入精度。约定向右、向上为正。</p>
</details>
</main>`

let task=0,runs:Run[]=[],frame=0,last=0,animation=0
const visible=[true,true,true]
const graph=byId('graph'),time=byId<HTMLInputElement>('time'),play=byId('play'),metric=byId<HTMLSelectElement>('metric')
const selected=()=>metrics.find(m=>m[0]===Number(metric.value))!
const value=(r:number[])=>r[Number(metric.value)]*(metric.value==='4'?3.6:1)
const number=(x:number,d=1)=>Math.abs(x)<.5*10**(-d)?(0).toFixed(d):x.toFixed(d)
let mapX=(n:number)=>n,mapY=(n:number)=>n
let left=0,right=0
function plot(){
  const width=Math.max(240,graph.clientWidth),height=graph.clientHeight
  const top=12,bottom=height-32
  left=54;right=width-14
  const seriesValues=runs.filter((_,i)=>visible[i]).flatMap(r=>r.trace.map(value))
  const base=Math.min(...seriesValues),peak=Math.max(...seriesValues)
  const raw=Math.max(.0001,peak-base)/4,pow=10**Math.floor(Math.log10(raw))
  const stride=([1,1.5,2,2.5,3,4,5,6,8,10].find(k=>k*pow>=raw)??10)*pow
  const lo=Math.floor(base/stride)*stride,hi=Math.max(lo+stride,Math.ceil(peak/stride)*stride)
  mapX=i=>left+(right-left)*i/last
  mapY=y=>bottom-(bottom-top)*(y-lo)/(hi-lo)
  const ticks=Math.round((hi-lo)/stride),marks=width>490?6:4
  const lines=Array.from({length:ticks+1},(_,i)=>{
    const v=lo+i*stride,y=mapY(v)
    return `<path class="grid" d="M${left} ${y}H${right}"/><text x="${left-9}" y="${y+4}" text-anchor="end">${+v.toPrecision(6)}</text>`
  }).join('')
  const labels=Array.from({length:marks+1},(_,i)=>{
    const x=mapX(last*i/marks)
    return `<path class="grid" d="M${x} ${top}V${bottom}"/><text x="${x}" y="${bottom+22}" text-anchor="middle">${+(last*i/marks/20).toFixed(2)}</text>`
  }).join('')
  const strokes=runs.map((r,i)=>{
    if(!visible[i])return ''
    const points=r.trace.map((p,j)=>mapX(j).toFixed(2)+','+mapY(value(p)).toFixed(2)).join(' ')
    const s=series[i]
    return `<polyline points="${points}" stroke="${s.color}" stroke-dasharray="${s.dash}" stroke-width="${i===0?3:2.1}"/>`
  })
  graph.innerHTML=`<svg role="img" aria-label="${selected()[1]}，横轴为秒，纵轴单位为${selected()[2]}" width="100%" height="100%">
    ${lines}${labels}${strokes[1]}${strokes[2]}${strokes[0]}
    <line id="cursor" y1="${top}" y2="${bottom}" stroke="#c4e7ff" stroke-opacity=".56" />
    ${series.map((s,i)=>`<circle id="dot${i}" r="4" fill="${s.color}" stroke="#0a1b2a" stroke-width="1.5" opacity="${+visible[i]}"/>`).join('')}
    </svg>`
  draw(frame)
}
function draw(n:number){
  frame=Math.min(last,Math.max(0,Math.round(n)))
  time.value=String(frame)
  byId('clock').textContent=(frame/20).toFixed(2)+' / '+(last/20).toFixed(2)+' 秒'
  const x=mapX(frame).toFixed(2)
  for(const key of ['x1','x2'])byId('cursor').setAttribute(key,x)
  const [,title,unit]=selected()
  byId('figures').innerHTML=runs.map((run,i)=>{
    const r=run.trace[frame],s=series[i],v=value(r)
    const dot=byId('dot'+i)
    dot.setAttribute('cx',x);dot.setAttribute('cy',String(mapY(v)))
    const decimal=Math.abs(v)<1?3:2
    return `<div class="snapshot" style="--ink:${s.color}">
      <svg viewBox="-73 -54 146 108" aria-hidden="true"><path d="M-72 0H72" stroke="#4c687b" stroke-dasharray="3 4"/>
      <g fill="${s.color}" transform="rotate(${-r[6]})">${plane}</g>
      <path d="M0 0H67l-6 -4m6 4l-6 4" fill="none" stroke="#fff" stroke-width="2.1" transform="rotate(${-r[7]})"/></svg>
      <div><b>${s.title}</b><small>${s.note}</small><strong>${number(v,decimal)}<em>${unit}</em></strong>
      <span>仰角 ${number(r[6])}°　爬升 ${number(r[7])}°</span></div>
    </div>`
  }).join('')
  byId('interpret').innerHTML=`<b>${title}</b> · 彩色机身表示机头朝向，白箭头表示实际飞行方向。<br>${tasks[task][4]}`
}
function stop(){
  cancelAnimationFrame(animation)
  animation=0;play.textContent='慢放 ¼×'
}
function setCase(i:number){
  stop()
  task=i
  const [key,name,col,description]=tasks[i]
  runs=series.map(s=>samples.models[s.id].find(c=>c.name===key)!)
  frame=last=runs[0].trace.length-1
  time.max=String(last)
  metric.value=String(col)
  byId('testName').textContent=name
  byId('condition').textContent=Math.round(runs[0].trace[0][4]*3.6)+' 公里/小时　·　'+description
  document.querySelectorAll('nav button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
  plot()
}
document.querySelectorAll('nav button').forEach((b,i)=>b.addEventListener('click',()=>setCase(i)))
document.querySelectorAll('.legend button').forEach((b,i)=>b.addEventListener('click',()=>{
  if(visible[i]&&visible.filter(Boolean).length===1)return
  visible[i]=!visible[i]
  b.setAttribute('aria-pressed',String(visible[i]))
  plot()
}))
metric.onchange=plot
time.oninput=()=>{stop();draw(+time.value)}
function seek(e:PointerEvent){
  stop();draw(last*(e.clientX-graph.getBoundingClientRect().left-left)/(right-left))
}
graph.onpointerdown=e=>{graph.setPointerCapture(e.pointerId);seek(e)}
graph.onpointermove=e=>{if(graph.hasPointerCapture(e.pointerId))seek(e)}
play.onclick=()=>{
  if(animation){stop();return}
  if(frame===last)draw(0)
  const start=performance.now()-frame*200
  play.textContent='暂停'
  function run(t:number){
    const next=Math.floor((t-start)/200)
    if(next!==frame)draw(next)
    if(frame===last)stop()
    else animation=requestAnimationFrame(run)
  }
  animation=requestAnimationFrame(run)
}
setCase(0)
new ResizeObserver(plot).observe(graph)

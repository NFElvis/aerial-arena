const el=id=>document.getElementById(id)
const data=JSON.parse(el('data').textContent),photos=JSON.parse(el('photos').textContent)
const ink=['#b04c13','#027c73','#2458ba','#61811c','#8c45b1']
const light=['#ff9e63','#4cdfc2','#87b6ff','#b0d966','#d4a6ff']
const jets=data.jets
const views=[
  ['持续转弯','°/s','sustain',0,32,4,'同高度、同速度，能维持的水平转弯上限估计。越高越快。','载荷历史已稳定。速度超过平飞极速，持续转弯就没有可用解。'],
  ['瞬时转弯','°/s','instant',0,45,5,'在已进入侧倾的理想状态下，短时间能达到的转率上界。','不计滚入时间和持续掉速。临界点可能触发失速提示，实际操控请看鼠标转弯。'],
  ['平飞余量','m/s','ps',0,350,50,'平飞剩余比功率 Ps，曲线越高，平飞加速余量越大。','只画非负区间。Ps 是单位重量的剩余功率，不等于实飞的垂直爬升速度。'],
  ['鼠标转弯','秒','time',2.5,7,.5,'从平飞起，普通模式让水平航迹转过 90° 的时间。越低越快。','含滚入与姿态调整时间。七档初速逐一实飞，折线只连接采样点。'],
  ['出弯变化','km/h','exit',-360,120,60,'同一鼠标转弯中，出弯速度减去初速。负数表示掉速。','转弯时间、高度变化和阻力都会影响速度。完整读数见下方同输入试验。'],
  ['手动滚转','秒','roll',.3,1.2,.1,'从平飞到第一次滚过 90°，越低表示完成得越快。','专家模式向右满杆。取机体侧倾角过 90° 的时刻，时间分辨率为 1/60 秒。'],
  ['连续压弯','km/h','double',-450,150,75,'持续同向压弯，航迹转过 180° 后的速度变化。','保持满油门，不开加力。高度变化与转弯时间见 handling.csv。'],
  ['鼠标反打','帧','mouseReverse',30,100,10,'右倾 45° 后立即反拉到左倾 45°，帧数越少越快。','普通鼠标左右每帧移动 60 px。包含指向圈越过机头的时间。'],
  ['手动反打','帧','reverseTicks',20,80,10,'右倾 45° 后立即反滚到左倾 45°，帧数越少越快。','专家模式，反向满杆。每秒 60 帧。']
]
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—'
const signed=(n,d=1)=>(n>0?'+':'')+fmt(n,d)
const ok=c=>c.stallTicks===0&&c.altDrift<=2&&c.speedDrift<=2&&Math.abs(c.delta)<=.1
const dot=i=>'<i style="--c:'+ink[i]+'"></i>'
const name=i=>dot(i)+'<b>'+jets[i].name+'</b>'
const rows=()=>jets.map(j=>data.rows.find(r=>r.jet===j.id&&r.height===height))
const selected=i=>i===pick?' class="pick"':''
let height=2250,view=0,pick=-1,speed=1000,start=1000,old=null
el('build').textContent=(data.set==='original'?'0.29 参数':data.set==='B1'?'当前 B1':'对照 '+data.set)+' · v'+data.version+' / '+data.rev
el('hash').textContent='版本 '+data.version+' · '+data.rev+'　源文件摘要 '+data.fingerprint
function group(id,values,change){
  el(id).replaceChildren(...values.map((s,i)=>{
    const b=document.createElement('button')
    b.textContent=s
    b.onclick=()=>change(i)
    return b
  }))
}
const alt=[1000,2250,3000]
group('alt',alt.map(v=>v.toLocaleString('en-US')),i=>{height=alt[i];refresh()})
group('views',views.map(t=>t[0]),i=>{view=i;refresh()})
function focusJet(i){pick=i===pick?-1:i;refresh()}
el('reset').onclick=()=>focusJet(-1)
for(const [i,j] of jets.entries()){
  const b=document.createElement('button')
  b.className='jet'
  b.style.setProperty('--swatch',light[i])
  b.title=j.note
  const image=photos[j.id]?'<img alt="" src="'+photos[j.id]+'">':
    '<svg viewBox="-11 -14 22 24" aria-hidden="true">'+Object.values(j.icon).map(d=>'<path fill="'+light[i]+'" d="'+d+'"/>').join('')+'</svg>'
  b.innerHTML=image+'<div><strong>'+j.code+'</strong><b>'+j.name+'</b><small>'+j.design+'</small></div>'
  b.onclick=()=>focusJet(i)
  el('models').appendChild(b)
}
const samples=rows()[0].handling.map(p=>p.v)
el('start').replaceChildren(...samples.map(s=>new Option(s,s)))
el('start').value=start
el('start').onchange=e=>{start=+e.target.value;speed=start;refresh()}
function point(r,v){
  if(view<3){
    const p=r.points.find(p=>p.v===v)
    if(!p)return null
    return view===2&&p.ps<0?null:p[views[view][2]]
  }
  const p=r.handling.find(p=>p.v===v)
  if(!p)return null
  const key=views[view][2]
  if(key==='time')return p.mouse.seconds
  if(key==='exit')return p.mouse.exit-v
  if(key==='double')return p.double.exit-v
  return p[key]
}
let axis=[]
const nearest=v=>axis.reduce((best,x)=>Math.abs(x-v)<Math.abs(best-v)?x:best)
function plot(){
  const [mode,unit,key,min,max,gap,hint,explain]=views[view]
  const panel=el('chart'),width=panel.clientWidth,H=panel.clientHeight
  const w=Math.max(width,225),l=39,r=w-19,b=H-29,t=18,first=axis[0],last=axis.at(-1)
  const x=v=>l+(v-first)/(last-first)*(r-l),y=z=>b-(z-min)/(max-min)*(b-t)
  const series=rows()
  let image=''
  for(let i=0;i<=Math.round((max-min)/gap);i++){
    const v=min+i*gap
    image+='<path d="M'+l+' '+y(v)+'H'+r+'" stroke="'+(v===0?'#90a3ac':'#d9e3e6')+'"/><text x="'+(l-8)+'" y="'+(y(v)+4)+'" text-anchor="end">'+fmt(v,gap<1?1:0)+'</text>'
  }
  const ticks=view<3?(w<490?[200,600,1000,1400]:[200,400,600,800,1000,1200,1400]):w<490?[450,666,900,1100]:samples
  for(const v of ticks){
    image+='<path d="M'+x(v)+' '+b+'V'+t+'" class="axis" stroke-dasharray="3 4"/><text x="'+x(v)+'" y="'+(b+20)+'" text-anchor="middle">'+v+'</text>'
  }
  const points=series.map(a=>point(a,speed))
  const order=jets.map((_,i)=>i).sort((i,j)=>Number(i===pick)-Number(j===pick))
  for(const i of order){
    const s=axis.map(v=>[x(v),point(series[i],v)]).filter(p=>p[1]!=null)
    if((view===0||view===2)&&series[i].top<=last)s.push([x(series[i].top),0])
    const opacity=pick===-1||pick===i?1:.19
    const path=s.map(([u,v],k)=>(k?'L':'M')+u.toFixed(1)+' '+y(v).toFixed(1)).join('')
    image+='<g stroke="'+ink[i]+'" fill="white" opacity="'+opacity+'"><path d="'+path+'" fill="none" stroke-linejoin="round" stroke-width="'+(i===pick?3.5:2.2)+'"/>'
    if(view>=3)for(const [u,v] of s)image+='<circle cx="'+u+'" cy="'+y(v)+'" r="3" stroke-width="1.6"/>'
    image+='</g>'
  }
  image+='<path d="M'+x(speed)+' '+b+'V'+t+'" stroke="#334a59" stroke-dasharray="4 3"/>'
  for(const i of order)if(points[i]!=null)image+='<circle fill="'+ink[i]+'" stroke="white" stroke-width="1.5" cx="'+x(speed)+'" cy="'+y(points[i])+'" r="'+(pick===i?6:4.4)+'"/>'
  panel.setAttribute('viewBox','0 0 '+w+' '+H)
  panel.setAttribute('aria-label',mode+'，横轴为速度 km/h，纵轴为'+unit)
  panel.innerHTML=image
  el('hint').textContent=unit+'　/　'+hint
  el('sideTitle').textContent=mode+' · '+unit
  el('at').innerHTML=speed.toLocaleString('en-US')+' <small>km/h</small>'
  el('read').replaceChildren(...jets.map((j,i)=>{
    const btn=document.createElement('button')
    if(i===pick)btn.className='focus'
    btn.onclick=()=>focusJet(i)
    btn.innerHTML=dot(i)+j.name+'<b>'+(unit==='km/h'?signed(points[i]):fmt(points[i],unit==='帧'?0:view===2?1:2))+'</b>'
    return btn
  }))
  el('explain').textContent=pick<0?explain:jets[pick].name+' · '+jets[pick].role+'　机库描述　'+jets[pick].note
  panel.onpointermove=panel.onpointerdown=e=>{
    const px=e.clientX-panel.getBoundingClientRect().left
    const next=nearest(first+(px-l)/(r-l)*(last-first))
    if(next!==speed){speed=next;sync()}
  }
}
function sync(){
  el('speed').value=axis.indexOf(speed)
  el('speed').setAttribute('aria-valuetext',speed+' km/h')
  if(view>=3){start=speed;el('start').value=start;handling()}
  plot()
}
el('speed').oninput=e=>{speed=axis[+e.target.value];sync()}
function metrics(r){
  const lookup=(key,v)=>r.points.find(p=>p.v===v)[key]
  return [r.stall,r.top,lookup('instant',r.corner),lookup('sustain',r.best),r.verified?.measured,r.handling.find(p=>p.v===666).roll]
}
function interpret(){
  const list=rows()
  const best=list.map(r=>r.verified?.measured).filter(Number.isFinite)
  const flight=(j,v)=>list.find(a=>a.jet===j).handling.find(t=>t.v===v)
  const summary={
    falcon(){
      const t=flight('falcon',1000),p=list.find(a=>a.jet==='falcon').checks.find(c=>c.v===1000)
      return '以 1,000 km/h 入弯，鼠标转向耗时 '+fmt(t.mouse.seconds,2)+' 秒，出弯 '+fmt(t.mouse.exit,0)+' km/h。若保持原速，实飞稳盘为 '+fmt(p?.measured,2)+'°/s。'
    },
    wisp(){
      const t=flight('wisp',550)
      return '以 550 km/h 入弯，鼠标转向耗时 '+fmt(t.mouse.seconds,2)+' 秒，速度变化 '+signed(t.mouse.exit-550)+' km/h。可以对照隼影的 '+fmt(flight('falcon',550).mouse.seconds,2)+' 秒。'
    },
    volt(){
      const t=flight('volt',666),p=list.find(a=>a.jet==='volt').verified
      const rank=p?'持续转率复核值在五机中排第 '+(best.filter(v=>v>p.measured).length+1)+'。':'持续转率尚待复核。'
      return '666 km/h 起步，连续加力 3 秒增速 '+fmt(t.boost.gain,0)+' km/h。'+rank
    },
    orca(){
      const t=flight('orca',666)
      return '666 km/h 反打用时 '+fmt(t.reverseTicks/60,2)+' 秒。同一初速做鼠标转弯，出弯速度变化 '+signed(t.mouse.exit-666)+' km/h。'
    },
    raven(){
      const t=flight('raven',666)
      return '666 km/h 反打耗时 '+t.reverseTicks+' 帧，隼影用 '+flight('falcon',666).reverseTicks+' 帧。单独满杆拉起两秒，逆翎有 '+t.stallTicks+' 帧出现失速标记。'
    }
  }
  el('interpret').innerHTML=jets.map((j,i)=>'<div>'+name(i)+'　'+j.note+'<p>'+(summary[j.id]?.()??'')+'</p></div>').join('')
}
function stats(){
  el('stats').innerHTML=rows().map((a,i)=>{
    const past=old?.rows.find(p=>p.jet===a.jet&&p.height===height)
    const before=past?metrics(past):[]
    const values=metrics(a).map((v,k)=>{
      const d=k<2?0:2
      const diff=Number.isFinite(before[k])&&Number.isFinite(v)?'<em>Δ '+signed(v-before[k],d)+'</em>':''
      const label=[null,null,a.corner,a.best,a.verified?.v,null][k]
      const flag=k===4&&!ok(a.tries[0])?'<b class="warn">†</b>':''
      return '<td>'+fmt(v,d)+flag+(label?'<span> · '+label+'</span>':'')+diff+'</td>'
    }).join('')
    return '<tr'+selected(i)+'><td>'+name(i)+'<small>'+jets[i].role+'　'+jets[i].design+'</small></td>'+values+'</tr>'
  }).join('')
}
function handling(){
  el('expert').innerHTML=rows().map((a,i)=>{
    const p=a.handling.find(q=>q.v===start)
    return '<tr'+selected(i)+'><td>'+name(i)+'</td><td>'+fmt(p.roll,2)+'</td><td>'+fmt(p.reverseTicks/60,2)+'</td><td>'+p.reverseTicks+'</td><td>'+p.mouseReverse+'</td><td>'+p.stallTicks+'</td></tr>'
  }).join('')
  el('turns').innerHTML=rows().map((a,i)=>{
    const p=a.handling.find(q=>q.v===start)
    return '<tr'+selected(i)+'><td>'+name(i)+'</td><td>'+fmt(p.mouse.seconds,2)+'</td><td>'+fmt(p.mouse.exit)+'</td><td>'+signed(p.mouse.exit-start)+'</td><td>'+signed(p.mouse.heightChange)+'</td><td>'+signed(p.full.gain)+'</td><td>'+signed(p.boost.gain)+'</td></tr>'
  }).join('')
}
el('laps').innerHTML=jets.map((j,i)=>{
  const results=data.laps.filter(l=>l.jet===j.id)
  return '<tr><td>'+name(i)+'</td>'+results.map(l=>'<td>'+fmt(l.splits.at(-1),2)+'</td>').join('')+'</tr>'
}).join('')
function audit(){
  const a=rows(),fixed=a.flatMap(t=>t.checks),runs=a.flatMap(t=>t.tries)
  el('audit').innerHTML=[
    [fixed.filter(ok).length+' / '+fixed.length,'本高度三档速度的稳盘复核通过数'],
    [fmt(Math.max(...fixed.map(p=>Math.abs(p.delta))),3)+' °/s','三档速度中最大的转率偏差'],
    [runs.filter(p=>!ok(p)).length+' / '+runs.length,'峰值候选中未通过的试飞次数']
  ].map(([v,label])=>'<div><b>'+v+'</b>'+label+'</div>').join('')
  el('runs').innerHTML=a.map((t,i)=>[...t.tries,...t.checks].map((p,k)=>
    '<tr><td>'+name(i)+(k<t.tries.length?' · 候选 '+(k+1):' · 固定')+'</td><td>'+p.v+'</td><td>'+fmt(p.expected,2)+'</td><td>'+fmt(p.measured,2)+'</td><td>'+signed(p.delta,3)+'</td><td>'+fmt(p.altDrift,2)+'</td><td>'+fmt(p.speedDrift,2)+'</td><td>'+p.stallTicks+'</td><td>'+(ok(p)?'通过':'<b class="warn">未通过</b>')+'</td></tr>').join('')).join('')
}
function refresh(){
  for(const [id,which] of [['alt',alt.indexOf(height)],['views',view],['models',pick]]){
    Array.from(el(id).children).forEach((b,k)=>{
      b.setAttribute('aria-pressed',k===which)
      b.classList.toggle('fade',which>=0&&k!==which)
    })
  }
  axis=view<3?Array.from({length:view===1?131:121},(_,i)=>200+i*10):samples
  speed=nearest(speed)
  el('speed0').textContent=axis[0]
  el('speed1').textContent=axis.at(-1)+' km/h'
  el('speed').max=axis.length-1
  stats();interpret();handling();audit();sync()
}
el('load').onclick=()=>{
  if(old){old=null;el('load').textContent='与旧版 JSON 对照';el('comparison').textContent='';stats()}
  else el('file').click()
}
el('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  try{
    if(file.size>5e6)throw Error()
    const p=JSON.parse(await file.text())
    if(p.schema!==1||!Array.isArray(p.rows)||p.rows.length!==data.rows.length)throw Error()
    for(const a of data.rows){
      const v=metrics(p.rows.find(t=>t.jet===a.jet&&t.height===a.height))
      if(v.some((x,i)=>!(i===4&&x===undefined)&&!Number.isFinite(x)))throw Error()
    }
    old=p
    el('comparison').textContent='Δ 为当前值减去 '+file.name+' 中的旧值，按同高度比较。'+(data.fingerprint===p.fingerprint?' 两次源文件摘要相同。':'')
    el('load').textContent='取消对照'
    stats()
  }catch{el('comparison').textContent='请选择同一工具导出的 envelope.json。'}
  e.target.value=''
}
refresh()
window.addEventListener('resize',plot)

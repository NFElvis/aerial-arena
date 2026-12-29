// Run after the local build. Photos and offline audio are optional, embedded
// at generation time so the offline page never requests a network asset.
import {readFile,writeFile,readdir} from 'node:fs/promises'
import {iconPaths} from '../../src/planform.ts'
import {fleet,jetIds} from '../../src/fleet.ts'
import {roleNote} from '../../src/e7/aircraft.ts'
import data from '../../docs/reports/energy-e7.json' with {type:'json'}
import './e6-launcher.mjs'
const root=new URL('../../',import.meta.url)
const path=p=>new URL(p,root)
async function inline(file,type){
  try{return 'data:'+type+';base64,'+(await readFile(path(file))).toString('base64')}
  catch(error){if(error.code!=='ENOENT')throw error;return ''}
}
const links=jetIds.map(id=>{
  const jet=fleet[id],paths=iconPaths(id)
  return '<button data-jet="'+id+'" aria-pressed="'+(id==='falcon')+'"><svg viewBox="-11 -13 22 23" aria-hidden="true">'+
    [paths.wing,paths.body,paths.fin].map(d=>'<path d="'+d+'"/>').join('')+'</svg><span>'+jet.name+'<small>'+jet.code+'</small></span></button>'
}).join('')
const sky=await inline('assets/coast-v11.jpg','image/jpeg')
const craft={}
for(const r of data.samples){
  const id=r.jet,j=fleet[id]
  craft[id]={code:j.code,name:j.name,design:j.design,note:roleNote[id],
    photo:await inline('.cache/e7-shots/portrait-'+id+'.jpg','image/jpeg'),
    tail:await inline('.cache/e7-shots/tail-'+id+'.jpg','image/jpeg'),
    values:[r.levelTopKmh,r.slow180Sec.toFixed(2),(r.mouseReverseTicks/data.hz).toFixed(2),Math.round(r.exit180Kmh)],
    hold:Math.round(r.sustainKmh),peak:r.burstKmh}
}
const clips=[]
for(const name of (await readdir(path('.cache/e7-audio/')).catch(()=>[])).sort()){
  if(!/^(0[1-9]|10)-.+\.wav$/.test(name))continue
  clips.push({title:name.slice(3,-4),src:await inline('.cache/e7-audio/'+name,'audio/wav')})
}
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>苍穹竞技场 · E8 试飞中心</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#e8eff4;background:#0a121b;font:15px/1.6 "Microsoft YaHei UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{width:min(1140px,96%);margin:auto;padding:20px 15px 36px}nav,nav div,.row,.jets,.jets button,.bar,.stats,.play{display:flex;align-items:center;gap:10px}
nav,.bar{justify-content:space-between}nav{margin-bottom:16px}a{text-decoration:none;color:#a7daef}a:hover{color:white}nav b{font-size:18px;letter-spacing:2px}
em,small{font:500 13px Consolas,monospace;color:#76cbea}button{font:inherit;color:inherit;border:1px solid #35516b;background:#142638;cursor:pointer}
button:hover,.go:hover{border-color:#d3f2ff;filter:brightness(1.18)}a:focus-visible,button:focus-visible{outline:3px solid #f1a261;outline-offset:2px}
button[aria-pressed=true]{background:#23445a;border-color:#82cff5;box-shadow:inset 0 -2px #82cff5;color:white}
.jets button{flex:1;justify-content:center;border-radius:6px;line-height:1.2;text-align:left;height:66px;font-size:17px}.jets svg{fill:currentColor;width:43px;height:50px}.jets small{display:block;margin-top:4px}
.hero{position:relative;isolation:isolate;margin-top:14px;border-radius:10px 10px 0 0;background:#142535;border:1px solid #35516b;overflow:hidden}
.hero:before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#122332 10%,#122332f7 30%,#12233273 47%,transparent 64%)}
#airframe{position:absolute;right:0;top:0;height:100%;width:65%;object-fit:cover;object-position:40% 50%;z-index:-2}#swap{position:absolute;bottom:15px;right:16px;border-radius:5px;font-size:13px;padding:5px 12px;background:#091624a8}
.text{position:relative;width:40%;padding:30px 0 32px 30px}h1,h2,p{margin:0}h1{font-size:40px;line-height:1.3;letter-spacing:3px;margin-top:9px}#design{color:#b9d5e9;font-weight:500;font-size:16px}#note{color:#d9e4eb;margin:16px 0;width:92%;min-height:53px}
.go{font-weight:600;display:inline-block;padding:10px 18px;white-space:nowrap;border-radius:6px;border:1px solid #537697;background:#1c3b52;color:white}.primary{color:#1c1a16;background:#ffab6e;border-color:#ffbd78}.primary:hover{color:#231409}
.stats{padding:16px 0;background:#102031;border:1px solid #2a435a;border-top:0;border-radius:0 0 10px 10px}.stats div{flex:1;text-align:center;border-right:1px solid #2f4759}.stats div:last-child{border:none}.stats b{font-size:25px;display:block;line-height:1.45}.stats span{font-size:13px;color:#a8c1d3}.stats small{margin-left:6px}
.bar{margin:12px 0 20px;color:#9bb3c3;font-size:13px;flex-wrap:wrap}.bar a{font-size:14px}.lower{display:grid;grid-template-columns:1fr 1.12fr;gap:14px}
article{background:#10202f;border:1px solid #2a4256;border-radius:8px;padding:18px 22px}h2{font-size:19px;margin-bottom:7px}article p{font-size:14px;color:#b6cedb}
.row{flex-wrap:wrap}.actions{margin-top:13px}.actions a{font-size:14px;flex:1;text-align:center}.play{margin:9px 0;gap:12px}.play audio{height:35px;flex:1;min-width:120px;max-width:100%}.play b{font-size:14px;color:#ffd2a7;min-width:66px}
#clips{display:flex;flex-wrap:wrap;gap:5px}#clips button{border-radius:4px;font-size:13px;padding:4px 10px}footer{color:#90abbb;font-size:13px;margin-top:12px}
@media(max-width:910px){.text{width:53%;padding:25px 16px}.hero:before{background:linear-gradient(90deg,#122332 8%,#122332e0 43%,transparent 80%)}.lower{grid-template-columns:1fr}.go{padding:9px 13px}.jets button{gap:5px;padding:3px}.jets svg{width:33px}.stats span{font-size:12px}}
@media(max-width:680px){main{padding:10px 6px 24px}nav,nav div,.jets{gap:5px}nav b{font-size:15px}nav a{font-size:13px}nav em{display:none}.jets button{flex-direction:column;font-size:14px;height:66px}.jets svg{height:30px}.jets small{display:none}.hero{display:flex;flex-direction:column}.hero:before{display:none}#airframe{position:static;width:100%;height:auto;aspect-ratio:2/1}#swap{top:8px;bottom:auto;right:8px}.text{width:100%;padding:12px 15px 18px}h1{font-size:28px;display:inline;margin-right:9px}#note{width:100%;margin:10px 0;min-height:0}.stats{display:grid;grid-template-columns:1fr 1fr;padding:10px 0}.stats div:nth-child(2){border:none}.stats b{font-size:21px}.bar{display:block}.bar a{display:block;margin-top:5px}article{padding:15px}.row{gap:6px}.go{font-size:13px;padding:9px 11px}.play{flex-wrap:wrap}.play audio{width:100%;flex:auto}}
</style>
<main>
<nav><b>苍穹竞技场　<em>E8 / 试飞中心</em></b><div><a id="range" href="武器试飞.html">武器靶场</a>　<a href="index.html">进入大厅 ↗</a></div></nav>
<div class="jets" role="group" aria-label="选择飞机">${links}</div>
<div class="hero"><img id="airframe" alt=""><button id="swap">看尾部</button>
<div class="text"><em id="code"></em><h1 id="title"></h1><span id="design"></span><p id="note"></p>
<div class="row"><a id="flight" class="go primary">驾驶试飞</a><a id="close" class="go">机体特写</a><a id="compare" class="go">急转对比</a></div></div></div>
<div class="stats" id="metrics"></div><div class="bar"><span>海拔 1,500 米 · 均衡挂载 · 满油门，无加力 · 450 公里时速低速掉头，916 公里时速高速出弯</span><a id="curve">查看机动曲线 ↗</a></div>
<div class="lower"><article><h2>鼠标微调与曳光试射</h2>
<p>轻移白圈用方向舵修正，拉远再压坡。去峡湾按住左键，观察流光的曳光弹。</p>
<div class="row actions"><a class="go primary" id="trim">平飞微调</a><a class="go primary" id="sweep">峡湾试射</a></div>
<div class="row actions"><a class="go" id="fire">近距跟射</a><a class="go" id="beam">星弦试射</a><a class="go" id="lab">机炮慢放</a></div><div class="row actions"><a class="go" id="duel">均衡对战</a><a class="go" id="gunsOnly">纯炮对战</a><a class="go" id="watch">观战逐电</a></div></article>
<article id="playlist"><h2>机炮与命中试听</h2><div class="play"><b id="track"></b><audio controls preload="metadata" id="sound"></audio></div><div id="clips"></div></article></div>
<footer>两场对战均由夜枭驾驶逐电。纯炮使用流光与双岚，均衡使用猎隼与导弹。观战按 Tab 换机，T 可接管。</footer></main>
<script>
const jets=${JSON.stringify(craft)},clips=${JSON.stringify(clips)},sky=${JSON.stringify(sky)}
const $=id=>document.getElementById(id)
let jet="falcon",rear=false
if(location.protocol!=='file:')$('range').href='range'
function draw(){
 const a=jets[jet]
 $('airframe').src=(rear?a.tail:a.photo)||sky
 $('airframe').alt=a.name+(rear?'机尾':'机身特写')
 $('swap').hidden=!a.tail
 $('swap').textContent=rear?'看机身':'看尾部'
 $('code').textContent=a.code+'   /   '+(jet==='raven'?'前掠翼试飞':jet==='volt'?'高速试飞':jet==='wisp'?'低速试飞':jet==='orca'?'保速试飞':'综合试飞')
 $('title').textContent=a.name
 $('design').textContent=a.design
 $('note').textContent=a.note
 $('metrics').innerHTML=a.values.map((v,i)=>'<div><span>'+['平飞极速','低速掉头','反向压坡','高速出弯'][i]+'</span><b>'+v+'<small>'+['km/h','秒','秒','km/h'][i]+'</small></b></div>').join('')
 const link=(args)=>'index.html?'+new URLSearchParams({jet,...args})
 $('flight').href=link({fly:'free',map:'coast',start:'entry',kmh:jet==='volt'?1050:jet==='raven'||jet==='wisp'?550:916,pack:'MMMMSSLB'})
 $('compare').href=link({tour:'coast',route:'energy',pack:'MMMMSSLB'})
 $('close').href=link({hangar:'jets',pose:rear?'rear':'detail'})
 $('curve').href=link({hangar:'jets',curve:1,pack:'MMMMSSLB'})
 const free={fly:'free',start:'entry',seed:382,pack:'MMMMSSLB',gun:'stream'}
 $('trim').href=link({...free,map:'coast',kmh:916})
 $('sweep').href=link({...free,map:'fjord',kmh:780})
 $('beam').href=link({fly:'duel',drill:'trail',gun:'laser',pack:'MMMMSSLB'})
 $('fire').href=link({fly:'duel',drill:'trail',gun:'stream',pack:'MMSSNNFF'})
 $('lab').href=link({hangar:'jets',gun:'stream',pose:'weapon'})
 const rival={map:'coast',seed:18245,red_jet:'volt'}
 const gunnery={...rival,gun:'stream',pack:'PPFF----',red_gun:'stream',red_pack:'PPFF----'}
 $('duel').href=link({...rival,fly:'duel',gun:'classic',level:'ace',pack:'MMMMSSLB',red_gun:'classic',red_pack:'MMMMSSLB'})
 $('gunsOnly').href=link({...gunnery,fly:'duel',level:'ace'})
 $('watch').href=link({...gunnery,watch:'duel',blue:'ace',red:'ace',view:'pair'})
 for(const btn of document.querySelectorAll('[data-jet]'))btn.setAttribute('aria-pressed',String(btn.dataset.jet===jet))
}
for(const b of document.querySelectorAll('[data-jet]'))b.onclick=()=>{jet=b.dataset.jet;draw()}
$('swap').onclick=()=>{rear=!rear;draw()}
draw()
$('playlist').hidden=!clips.length
const sound=$('sound')
function choose(i,play){
 $('track').textContent=clips[i].title
 sound.src=clips[i].src
 for(const [j,b] of Array.from($('clips').children).entries())b.setAttribute('aria-pressed',String(j===i))
 if(play)sound.play().catch(()=>{})
}
clips.forEach((c,i)=>{const b=document.createElement('button');b.textContent=c.title;b.onclick=()=>choose(i,true);$('clips').append(b)})
if(clips.length)choose(0,false)
</script></html>`
await writeFile(path('dist/试飞中心.html'),html)

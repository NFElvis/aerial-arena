// Companion to the standalone game. No web requests, storage or sound overrides.
import {readFile,writeFile,access} from 'node:fs/promises'
import {fleet,jetIds} from '../../src/fleet.ts'
import {primaryIds,specials,glyph} from '../../src/payload.ts'
import {guns,missiles,runs,pointsByCard,laser,grazePoints} from '../../src/e8/weapons.ts'
import {iconPaths} from '../../src/planform.ts'
const url=file=>new URL('../../'+file,import.meta.url)
await access(url('dist/index.html'))
const sky=(await readFile(url('assets/coast-v11.jpg'))).toString('base64')
const jet=jetIds.map(id=>{
  const p=iconPaths(id)
  return `<button data-jet="${id}" aria-pressed="${id==='falcon'}"><svg viewBox="-11 -13 22 23" aria-hidden="true">${[p.wing,p.body,p.fin].map(d=>'<path d="'+d+'"/>').join('')}</svg><span>${fleet[id].name}<small>${fleet[id].code}</small></span></button>`
}).join('')
const list=primaryIds.map(id=>{
  const g=guns[id]
  const label=id==='laser'?'持续照射':id==='stream'?'近距短扫':id==='heavy'?'大口径':'标准机炮'
  return `<button data-gun="${id}" aria-pressed="${id==='stream'}">${g.name}<small>${label}</small></button>`
}).join('')
const gunInfo=Object.fromEntries(primaryIds.map(id=>[id,{note:guns[id].note,stats:id==='laser'?
  [laser.dps+' 点/秒',laser.ticks/60+' 秒',guns.laser.range+' 米']:
  [guns[id].damage+' 点/发',+(60/guns[id].beat).toFixed(1)+' 发/秒',guns[id].range+' 米']}]))
const missileInfo=Object.fromEntries(specials.map(id=>{
  const m=missiles[id],r=runs[id]
  const power=id==='twin'?'2 × '+pointsByCard[id]:id==='nova'?pointsByCard[id]+' / '+grazePoints:pointsByCard[id]
  return [id,{name:m.name,note:m.note,tag:m.tag,key:glyph[id],damage:power+' 点',range:m.range,
    delay:r.ignition/60,guide:r.guide/60,full:r.full/60,burn:(r.ignition+r.burn)/60}]
}))
const choices=specials.map(id=>`<button data-id="${id}" aria-pressed="${id==='swift'}">${missiles[id].name}<small>${missiles[id].tag}</small></button>`).join('')
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">
<title>苍穹竞技场 · E8 武器靶场</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#08131f;color:#f0f7fc;font:15px/1.55 "Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1152px;margin:auto;padding:20px 24px 32px}nav,header,.bar,footer,.buttons,.stats,.actions,.switch,.mark{display:flex;align-items:center}nav,header,.bar,footer,.stats,.switch{justify-content:space-between}nav{margin-bottom:18px}nav b{letter-spacing:.12em;font-size:17px}nav i{font:700 15px Consolas,monospace;color:#8cdfff;letter-spacing:.025em}nav a{margin-left:25px}
a{color:#a4ddff;text-decoration:none}a:hover{color:#fff;text-decoration:underline}button{font:inherit;color:#d2e3ed;background:#102639;border:1px solid #385267;cursor:pointer;min-height:46px;border-radius:6px;padding:8px}button:hover{border-color:#92cfe9}a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid #ffae70;outline-offset:3px}button[aria-pressed=true]{color:#f5fdff;background:#214965;border:1px solid #76d9fc;box-shadow:inset 0 -2px #76d9fc}
header{padding:22px 27px;gap:10px;border:1px solid #41566a;border-radius:10px;background:linear-gradient(90deg,#0c2539 4%,#10293be6 40%,#152b3e55),url(data:image/jpeg;base64,${sky}) 70% 47%/cover}
strong{color:#7edaff;font-size:13px;letter-spacing:.09em}h1{font-size:clamp(23px,3vw,36px);line-height:1.2;margin:7px 0 9px}p{margin:0;color:#bfd4e0}h2{font-size:21px;margin:0 0 16px;letter-spacing:.07em}h2 i{font:600 16px Consolas;color:#81d3fd;margin-right:10px}
.link{display:inline-block;padding:10px 16px;background:#183c57;border:1px solid #5181a1;border-radius:6px;color:white;text-align:center;font-weight:600;white-space:nowrap}.orange{background:#ff9a5c;border-color:#ffae79;color:#132131}.link:hover{filter:brightness(1.1);color:white;text-decoration:none}.orange:hover{color:#071420}
.buttons{gap:7px}.buttons button{flex:1;white-space:nowrap}.jets{margin:14px 0}.jets button{display:flex;align-items:center;justify-content:center;gap:10px;padding:6px 10px}.jets svg{width:42px;height:44px;fill:currentColor}.jets span{text-align:left;font-size:16px;font-weight:600}.jets small{font:13px Consolas}
small{display:block;color:#9ab7cb;font-size:12px}button[aria-pressed=true] small{color:#bcf1ff}
section{display:grid;grid-template-columns:1fr 1.15fr;gap:14px}article{background:#0e2031;border:1px solid #2c4255;border-radius:9px;padding:20px;display:flex;flex-direction:column}
.stats{gap:12px;background:#0a1a28;border-radius:6px;margin:14px 0;padding:16px 20px}.stats b{display:block;font-size:19px;color:#e3f6ff;font-weight:600}.notes{font-size:14px;line-height:1.8;min-height:54px}
.switch{gap:10px;margin:14px 0;font-size:14px}.switch input{width:16px;height:16px;vertical-align:middle;accent-color:#77d9fe}.switch span{color:#9cb9cb;font-size:13px}
.actions{flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:12px}.actions a{flex:1;font-size:14px;padding:10px 7px}.ordnance{display:grid;grid-template-columns:repeat(3,1fr)}
.bar{font-size:14px;margin:13px 0}.bar span{color:#9fdfff}.bar b{font-weight:500;color:#ffe0b7}
.timing{border-top:1px solid #385064;padding-top:10px;margin-bottom:11px}.mark{gap:8px;font-size:13px;color:#bed5e3;line-height:1.85}.mark>span{width:70px}.mark b{width:56px;font-weight:500;text-align:right}.mark div{flex:1;background:#243c50;height:6px;border-radius:4px}.mark i{display:block;background:#80dbff;height:100%;border-radius:4px;min-width:2px}.mark:nth-child(3) i{background:#ffab71}
footer{gap:10px;color:#9eb8cb;font-size:13px;margin-top:14px;flex-wrap:wrap}kbd{font:600 13px Consolas;font-family:monospace;color:white}
@media(max-width:940px){main{padding:14px}section{grid-template-columns:1fr 1fr}.buttons{gap:4px}article{padding:14px}.stats{padding:12px}.stats b{font-size:17px}.actions a{font-size:13px}.notes{min-height:72px}}
@media(max-width:760px){section{grid-template-columns:1fr}nav b{font-size:14px}nav i{font-size:13px}nav a{margin-left:10px;font-size:13px}header{display:block;padding:18px;background-color:#556677;background-blend-mode:normal,multiply}header p{color:#eef8ff;font-size:13px}header a{margin-top:12px;font-size:14px}.jets svg{display:none}.jets button{padding:5px}.jets small{font-size:11px}.jets span{text-align:center;font-size:14px}.notes{min-height:0}main{padding:12px}.buttons button{font-size:14px}small{font-size:11px}.switch span{font-size:12px}.actions{padding-top:8px}.stats{gap:4px}.stats b{font-size:15px}.bar{font-size:13px}}
</style>
<main><nav><b>苍穹竞技场　<i>E8</i></b><div><a href="index.html?hangar=jets">战机整备</a><a href="index.html">进入大厅 ↗</a></div></nav>
<header><div><strong>云岬群岛　 /　海拔 1,900 米</strong><h1>武器靶场</h1><p>选择机型和武器，用相同开局追击无武装靶机。按 Esc 可重新开始。</p></div>
<a class="link orange" id="quick" href="index.html?fly=duel&amp;drill=trail&amp;jet=falcon&amp;gun=laser&amp;pack=MMSSNNFF">直接试星弦　↗</a></header>
<div class="buttons jets" role="group" aria-label="机型">${jet}</div>
<section>
<article><h2><i>01</i>主武器</h2><div class="buttons" role="group" aria-label="主武器">${list}</div>
<div class="stats" id="stats"></div><p class="notes" id="gunNote"></p>
<div class="switch"><label><input type="checkbox" id="pod"> 加装双岚</label><span>左键开火 · 右键放大</span></div>
<p class="notes" id="aim"></p><div class="actions"><a class="link orange" id="trail">520 米近距跟射</a><a class="link" id="fight">全装对抗</a></div></article>
<article><h2><i>02</i>导弹</h2><div class="buttons ordnance" role="group" aria-label="导弹">${choices}</div>
<div class="bar"><span id="reach"></span><b id="power"></b></div>
<div class="timing" id="phase" aria-label="离架后首 1.2 秒"></div>
<p class="notes" id="description"></p>
<div class="actions"><a class="link orange" id="cross">侧向交会</a><a class="link" id="close">近距追尾</a><a class="link" id="far">远距追击</a></div></article>
</section>
<footer><span>锁定变金后按 <kbd>空格</kbd> 发射，<kbd>Tab</kbd> 切换弹种。挂架共用 3 秒恢复，再锁定约 0.6 秒。</span><a id="kit"></a></footer>
</main>
<script>
const weapons=${JSON.stringify(gunInfo)},cards=${JSON.stringify(missileInfo)}
const $=id=>document.getElementById(id)
const chosen=name=>document.querySelector('[data-'+name+'][aria-pressed=true]').dataset[name]
const text=(id,value)=>$(id).textContent=value
function refresh(){
 const jet=chosen('jet'),gun=chosen('gun'),id=chosen('id'),card=cards[id],primary=weapons[gun],pod=$('pod').checked
 const core={M:'MMSS',S:'MMSS',L:'MMLL',D:'DDSS',N:'SSNN',R:'RRSS'}[card.key]
 const pack=(pod?'PP':'')+core+'FF'
 const link=(args)=>'index.html?'+new URLSearchParams({jet,gun,pack,missile:id,...args})
 const names=gun==='laser'?['近距输出','连续照射','射程']:['单发伤害','最高射速','射程']
 $('stats').innerHTML=primary.stats.map((v,i)=>'<span><small>'+names[i]+'</small><b>'+v+'</b></span>').join('')
 text('gunNote',primary.note)
 text('aim',gun==='laser'?'近距跟射从 520 米开始，观察靶机部件受损。'+(pod?'按 4 单独切换吊舱联动。':''):'把机头对准琥珀色预瞄框。'+(pod?'两翼小点是双岚的提前量。':'可勾选双岚对比齐射效果。'))
 text('description',card.note)
 text('power',id==='nova'?'直击 / 近炸　'+card.damage:'命中　'+card.damage)
 text('reach',card.name+'　'+card.range+' 米')
 $('phase').innerHTML=[['点火',card.delay],['开始转向',card.guide],['舵效建立',card.full]].map(([label,t])=>'<div class="mark"><span>'+label+'</span><div><i style="width:'+t/1.2*100+'%"></i></div><b>'+t.toFixed(2)+' 秒</b></div>').join('')
 for(const [el,drill] of [['trail','trail'],['close','trail'],['cross','cross'],['far','far']])$(el).href=link({fly:'duel',drill})
 $('fight').href=link({fly:'duel',level:'ace',map:'coast',seed:8190,red_jet:'wisp',red_gun:'stream',red_pack:'PPSSNNFF',red_missile:'nova'})
 $('kit').href=link({hangar:'arms'})
 text('kit','查看当前整备　'+pack.padEnd(8,'-')+' ↗')
}
document.querySelectorAll('button').forEach(b=>b.onclick=()=>{
 for(const other of b.parentNode.querySelectorAll('button'))other.setAttribute('aria-pressed',String(b===other))
 refresh()
})
$('pod').onchange=refresh
refresh()
</script></html>`
await writeFile(url('dist/武器试飞.html'),html,'utf8')

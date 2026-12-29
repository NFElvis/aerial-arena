// Offline companion page for the self-contained dist/index.html.
// Uses the same flight data and aircraft outlines as the hangar.
import {readFile,writeFile,access} from 'node:fs/promises'
import {iconPaths} from '../../src/planform.ts'
import {fleet} from '../../src/fleet.ts'
import report from '../../docs/reports/energy-e5.json' with {type:'json'}
const path=name=>new URL('../../'+name,import.meta.url)
await access(path('dist/index.html'))
const coast=(await readFile(path('assets/coast-v11.jpg'))).toString('base64')
const rows=report.samples.map(({jet,gates})=>{
  const {name,code}=fleet[jet]
  const {wing,body,fin}=iconPaths(jet)
  const {old,now}=gates.find(r=>r.kmh===916)
  return `<article><div class="jet"><svg aria-hidden="true" viewBox="-11 -13 22 23"><path d="${wing}"/><path d="${body}"/><path d="${fin}"/></svg>
    <span><small>${code}</small>${name}</span></div>
    <div class="data"><span class="prior">${old.sec.toFixed(2)}</span> → <b>${now.sec.toFixed(2)}</b> 秒</div>
    <div class="data diff">快 ${(old.sec-now.sec).toFixed(2)} 秒</div>
    <div class="data exit">${Math.round(now.exit)} km/h</div>
    <a href="index.html?tour=coast&amp;route=energy&amp;jet=${jet}&amp;pack=${report.pack}">看对比</a>
    <a href="index.html?fly=free&amp;map=coast&amp;start=entry&amp;jet=${jet}&amp;pack=${report.pack}">自己飞</a>
    <a class="curve" href="index.html?hangar=jets&amp;curve=1&amp;jet=${jet}&amp;pack=${report.pack}">机动曲线</a></article>`
}).join('')
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">
<title>快速试飞 · 苍穹竞技场 E5</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#091522;color:#eef6ff;font:15px/1.55 "Microsoft YaHei UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{margin:auto;width:min(1120px,94%);padding:20px 0 32px}nav,footer,header,.jet{display:flex;align-items:center;gap:16px}nav,footer,header{justify-content:space-between}
nav{padding:0 2px 16px}nav b{letter-spacing:.14em}nav i{font:700 15px Consolas;color:#89dcff;margin-left:10px}nav div{display:flex;gap:20px}a{color:#a1e0ff;text-decoration:none}a:hover{color:white;text-decoration:underline}a:focus-visible{outline:3px solid #ffbc7a;outline-offset:3px}
.hero{background:linear-gradient(90deg,#0f2538 0%,#112638ec 36%,#14294033 82%),url("data:image/jpeg;base64,${coast}") 80% 45% / cover;border-radius:12px;border:1px solid #8badc642;padding:28px 34px}
h1{font-size:clamp(25px,3.5vw,42px);line-height:1.14;letter-spacing:.025em;margin:10px 0 14px}p{margin:5px 0;color:#c4d7e7}strong{font-size:13px;letter-spacing:.12em;color:#93e4ff}
kbd{font:700 14px Consolas,monospace;background:#24475e;padding:1px 6px;border-radius:4px;border:1px solid #84b8d366;color:#fff}
.go{display:flex;gap:9px;flex-wrap:wrap;margin:20px 0 0}.go a,article a{font-weight:600;border-radius:6px;text-align:center;border:1px solid #739db454;background:#16354d;padding:9px 15px;display:inline-block}
.go a:first-child{background:#ff9c61;color:#141d29;border-color:#ffab7b}article a:hover,.go a:hover{filter:brightness(1.18);text-decoration:none}
header{margin:24px 0 12px;align-items:baseline}h2{font-size:21px;letter-spacing:.04em;margin:0}header span,footer,.head,small,.prior{color:#a6bfd2;font-size:13px}
article,.head{display:grid;grid-template-columns:1.3fr 1.55fr 1fr 1fr .9fr .9fr 1fr;gap:12px;align-items:center;padding:8px 18px}
article{border-top:1px solid #294458;background:#102435}article:last-of-type{border-radius:0 0 9px 9px}.head{background:#132c41;border-radius:9px 9px 0 0}
.jet{gap:10px;font-weight:700;font-size:17px;line-height:1.28}.jet small{display:block;font:13px Consolas,monospace}.jet svg{width:47px;height:45px;fill:#b6d5e8}
.prior{font-size:15px}article b{color:#fff;font-size:17px}.diff{color:#88e2cb}article a{padding:7px 3px;font-size:14px}.curve{border-color:transparent;background:transparent}
footer{align-items:baseline;margin-top:14px;flex-wrap:wrap;gap:8px}.data{white-space:nowrap}
@media(max-width:860px){article,.head{grid-template-columns:1.2fr 1.6fr 1fr 1fr 1fr;gap:6px;padding:8px 10px}.exit,.diff{display:none}.hero{padding:24px;background-position:center}.jet svg{width:36px}header{display:block}header span{display:block;margin-top:4px}}
@media(max-width:600px){main{width:94%;padding-top:12px}nav{font-size:13px}nav div{gap:12px}nav i{margin-left:4px}.hero{padding:20px 15px;background-color:#647285;background-blend-mode:normal,multiply}.hero p{font-size:14px;color:#f5faff}.hero strong{font-size:11px}.go a{padding:9px;font-size:13px}article,.head{grid-template-columns:1.15fr 1.5fr .95fr .95fr;font-size:12px;padding:8px 6px}.curve,.jet svg{display:none}.jet,article b{font-size:15px}.jet small,.prior,article a{font-size:12px}footer{font-size:12px}}
</style><main><nav><b>苍穹竞技场<i>试飞 E5</i></b><div><a href="index.html?hangar=jets">战机整备</a><a href="index.html">进入大厅 ↗</a></div></nav>
<section class="hero"><strong>云岬群岛　 /　海拔 1,500 米　 /　隼影</strong>
<h1>松舵、放襟翼，再抢一个弯</h1>
<p>按住 <kbd>Q</kbd> 或 <kbd>E</kbd> 半秒再松开，观察罗盘和浅蓝色航迹点。</p>
<p>按 <kbd>F</kbd> 放襟翼，看右侧升降率。轻拉机头，留意速度损失。</p>
<div class="go"><a href="index.html?fly=free&amp;map=coast&amp;start=entry&amp;jet=falcon&amp;pack=MMMMSSLB&amp;kmh=550">550 km/h　试襟翼</a>
<a href="index.html?fly=free&amp;map=coast&amp;start=entry&amp;jet=falcon&amp;pack=MMMMSSLB&amp;kmh=1050">1,050 km/h　试高速</a>
<a href="index.html?fly=duel&amp;level=ace&amp;map=coast&amp;jet=falcon&amp;gun=classic&amp;pack=MMMMSSLB&amp;red_jet=wisp&amp;red_gun=stream&amp;red_pack=PPSSNNFF&amp;red_missile=nova&amp;seed=8190">迎战飞萤 · 流光双岚</a></div></section>
<header><h2>五机急转对比</h2><span>916 km/h 入弯　 ·　均衡挂载　 ·　满油门，无加力，收襟翼</span></header>
<div class="head"><span>机型</span><span>半圈　E4 → E5</span><span class="diff">节省用时</span><span class="exit">E5 出弯</span></div>
${rows}<footer><span>按航迹转过 180° 计时。对比画面中按 T 可接管战机，按 Esc 暂停。</span><a href="index.html?hangar=sky">首届挑战沿用原规则 ↗</a></footer></main></html>`
await writeFile(path('dist/快速试飞.html'),html,'utf8')

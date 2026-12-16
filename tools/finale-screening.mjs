// A compact, local index for the optional speech-free build. Use the game's
// own map art and existing launch URLs. No server, analytics or preload.
export function screening(cards,file='index.html'){
  const link=(map,seed,extra='&amp;shot=wide')=>file+'?watch=duel&amp;ending=1&amp;physics=realistic&amp;map='+map+'&amp;seed='+seed+extra
  const tile=(key,seed,number,title,note)=>`<a class="film" href="${link(key,seed)}">
      <div class="still"><img src="${cards[key].photo}" alt=""><span>${number}</span></div>
      <div class="label"><strong>${title}</strong><span aria-hidden="true">↗</span></div><p>${note}</p>
    </a>`
  return `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src data:;style-src 'unsafe-inline'">
<title>苍穹竞技场 · 终局放映室</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b131c;color:#f6f4e8;font:16px/1.65 "Microsoft YaHei",system-ui,sans-serif}
main{max-width:1250px;margin:auto;width:90%;padding:clamp(24px,6vh,75px) 0}
header,.label,footer,nav{display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}
header{border-bottom:1px solid #3c4955;padding-bottom:16px;font-weight:650}
header b:before{display:inline-block;content:"";width:24px;height:10px;transform:skew(-25deg);background:#f9b76f;margin-right:12px}
a{display:inline-block;color:inherit;text-decoration:none}a:hover,a:focus-visible{color:#ffd096}a:focus-visible{outline:2px solid #ffd096;outline-offset:5px}
header a,nav a{padding-block:10px}header a{color:#faca8d}h1{font-size:clamp(33px,4.2vw,64px);line-height:1.18;letter-spacing:.02em;margin:clamp(26px,5vh,58px) 0 14px}
p{margin:0;color:#b7c6d3}p b{color:#f5efda}section{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(16px,2vw,34px);margin:30px 0 26px}
.film{display:block}.still{position:relative;background:#192736;overflow:hidden;aspect-ratio:3/2}
.still img{display:block;width:100%;height:100%;object-fit:cover}
.still span{position:absolute;left:0;bottom:0;background:#0b131ce8;padding:6px 15px;color:#f9c07d;font:600 14px/1.5 ui-monospace,monospace;letter-spacing:.13em}
.label{margin:15px 0 4px;font-size:clamp(20px,1.8vw,28px)}.label span{color:#f9c07d}
.film p{font-size:15px}footer{padding:12px 0;border-block:1px solid #394653;gap:4px 22px}nav{gap:4px 26px}small{display:block;line-height:1.65;font-size:13px;margin-top:20px;color:#98acbf}
@media(max-width:720px){section{grid-template-columns:1fr;gap:26px}.still{aspect-ratio:2/1}header{font-size:15px}main{width:88%}.label{margin-top:8px}nav{font-size:15px}}
</style>
<main>
  <header><b>苍穹竞技场</b><a href="${file}">进入游戏大厅 ↗</a></header>
  <h1>终局放映室</h1>
  <p>选一场，进入后点<b>「重播」</b>从头看。按空格暂停，点<b>「定格」</b>回到出局瞬间。</p>
  <section aria-label="终局选片">
    ${tile('coast',1,'01','云岬群岛','从云隙跟到海峡，看胜方掠过红桥。')}
    ${tile('city',7,'02','暮湾新城','暮色下的双机同框，港口在下方亮起。')}
    ${tile('canyon',9,'03','赤砂峡谷','看烟尘散开，残片在岩壁前分离。')}
  </section>
  <footer><nav aria-label="其他结局"><a href="${link('coast',0,'&amp;bump=head&amp;shot=contact')}">双机相撞 · 定格 ↗</a><a href="${link('city',1,'&amp;blue=rookie&amp;red=rookie')}">时间到 · 平局 ↗</a></nav>
    <p>按 H 隐藏控件，轻点画面恢复。</p></footer>
  <small>浏览器后退可回到这里。体验版保留电子告警，不含座舱人声。若听不到声音，可在游戏大厅的「设置」中查看声音总开关。</small>
</main></html>`
}

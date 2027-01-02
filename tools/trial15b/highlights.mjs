// Offline host copy, preserving the normal game and its sound preferences.
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {digest} from './seat.mjs'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2]),base=readFileSync(process.argv[3],'utf8')
const report=JSON.parse(readFileSync(join(root,'results/results.json'),'utf8'))
assert.equal(report.mode,'match')
assert(base.includes('id="missionTemplate"')&&base.includes('id="reels"')&&base.includes('R15B'))
const names={A:'Gemini',B:'Sol',C:'Astra',D:'Flash'}
const clips=[
 [80,'维港','28 秒结束的交叉火力'],
 [81,'熔火环礁','开场少一架，剩下一架怎么打？'],
 [82,'熔火环礁','同图换边，冠军的第二场失利'],
 [24,'天柱峰林','最后只差 4 点机况'],
 [138,'霜脊峡湾','31 秒的正面交锋'],
 [35,'天柱峰林','94 秒盘旋，节奏复盘样本']
].map(([id,map,title])=>{
 const g=report.rows[id-1]
 assert(g.id===id&&g.blue in names&&g.red in names)
 const bytes=readFileSync(join(root,'results',g.replay.path))
 assert.equal(digest(bytes),g.replay.sha256)
 return {id,title,map,vs:names[g.blue]+'　/　'+names[g.red],duration:new Date(g.run.seconds*1000).toISOString().slice(14,19),tape:JSON.parse(bytes.toString('utf8'))}
})
const index=base.lastIndexOf('</body>')
assert(index>0)
const shell=`<aside id="invitational">
<style>
#invitational{position:fixed;inset:0;z-index:2147483600;overflow:auto;background:radial-gradient(ellipse at 85% 25%,#12384eaa,transparent 60%),#04101ce8;color:#eaf3ff;font:16px/1.5 "Microsoft YaHei UI",sans-serif;letter-spacing:0;display:grid;align-items:center;text-align:left}
#invitational[hidden]{display:none}
#invitational>div{width:min(850px,92vw);margin:24px auto;padding:0}
#invitational h1{font:700 clamp(24px,4vw,36px)/1.3 "Microsoft YaHei UI",sans-serif;color:#fff;margin:8px 0}
#invitational small{font:600 13px/1.6 "Microsoft YaHei UI";letter-spacing:.1em;color:#7dd8d0}
#invitational p{font-size:14px;color:#adc3d7;margin:0 0 21px}
#invitational button{all:unset;box-sizing:border-box;display:grid;cursor:pointer;width:100%;padding:15px 17px;margin:7px 0;gap:12px;grid-template-columns:46px minmax(130px,1fr) 2fr auto;align-items:center;color:#e4eefc;background:#11283cec;border:1px solid #28475c;border-radius:8px;font-size:15px}
#invitational button:hover,#invitational button:focus-visible{border-color:#6fcfbe;background:#143a47}
#invitational button::before,#invitational button::after{display:none}
#invitational time{font:14px Consolas;color:#83ded0}
#invitational button span{color:#bdd1e5;font-size:14px}
#invitational a{display:inline-block;margin:12px 24px 0 0;color:#a4d8ff;font-size:14px}
@media(max-width:630px){#invitational button{grid-template-columns:40px 1fr auto;gap:4px;padding:9px}#invitational button span{grid-row:2;grid-column:2 / span 2}}
</style>
<div><small>苍穹竞技场　 /　 R15B</small>
<h1>双机邀请测试　精选回放</h1>
<p>左侧蓝队，右侧红队。刷新可重新选场。</p>
<section></section>
<a href="本场战报.html">本场战报 ↗</a><a href="开发复盘.html">开发复盘 ↗</a><a href="跟瞄对照.html">Astra 的 0.24 秒 ↗</a></div></aside>
<script>
(()=>{
 const clips=${JSON.stringify(clips).replaceAll('<','\\u003c')}
 const overlay=document.getElementById('invitational')
 for(const c of clips){
   const el=document.createElement('button')
   el.type='button';el.dataset.match=c.id
   el.innerHTML='<time>#'+String(c.id).padStart(3,'0')+'</time><b>'+c.vs+'</b><span>'+c.map+' · '+c.title+'</span><time>'+c.duration+' ▶</time>'
   el.onclick=async()=>{
     document.getElementById('duelBtn').click()
     const input=document.getElementById('missionLayer')?.shadowRoot?.getElementById('open')
     if(!input?.onchange){overlay.querySelector('p').textContent='正在载入，请稍后再选。';return}
     const dt=new DataTransfer()
     dt.items.add(new File([JSON.stringify(c.tape)],c.id+'.raid.json',{type:'application/json'}))
     input.files=dt.files
     overlay.hidden=true
     await input.onchange()
   }
   overlay.querySelector('section').append(el)
 }
})()
</script>`
writeFileSync(join(root,'精选回放.html'),base.slice(0,index)+shell+base.slice(index))
console.log('已装入',clips.map(c=>c.id))

import {readFileSync} from 'node:fs'
import {arenas} from '../../src/catalog.ts'
import {titles} from './episode-arena.mjs'
import {escapeHtml as h} from './episode-page.mjs'
import {flightBoard,installBoards} from './episode-track.mjs'
import {source,sec} from './episode-format.mjs'

const key=t=>t.lane+'-'+t.round+'-'+t.index
const title=t=>titles[t.lane]+' · 第 '+t.round+' 阶段'
const who=t=>t.role==='教练'?t.lane:titles[t.lane]+'豆包'
const line=s=>h(s).replaceAll('\n','<br>')
const seat=s=>titles[s]??({rookie:'新手陪练',intercept:'拦截陪练',circle:'盘旋陪练',pressure:'施压陪练',A:'豆包'})[s]??s
const colour=k=>'<b class="'+k+' ink">'+h(titles[k])+'</b>'
const kindName={目录:'战报',回放:'看回放',对比:'对比两稿',加练:'加练'}
const makeTable=(labels,rows)=>'<div class="scroll"><table><thead><tr>'+labels.map(n=>'<th>'+h(n)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(s=>'<td>'+h(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
function moments(t){
  const lines=t.text.split('\n')
  const series=[]
  let data=[]
  for(const row of lines){
    const cols=row.split(' ')
    if(cols.length===5&&/^\d+\.\d{3}$/.test(cols[0])&&cols[3].includes('/')){
      const [at,range,closing,blue,red]=cols
      const fmt=s=>{
        const p=s.split('/')
        return [p[0],p[1],p[2],p[11],p[12]==='1'?'已锁':'未锁',p[13],p[16],p[17],p[18]]
      }
      data.push([at,range,closing,...fmt(blue),...fmt(red)])
    }
    if(row.startsWith('事件 ')){
      series.push({data,log:row.slice(3)})
      data=[]
    }
  }
  const fields=['机况','高度','速度','选弹','锁定','冷却步','余弹（炮）','请求切换','动作请求']
  return series.map((x,i)=>'<details><summary>'+h(t.clips[i]?.label)+'　逐拍记录 · '+x.data.length+' 个时刻</summary>'+
    '<p>'+line(x.log)+'</p><small>侧向滚动查看两机。standard 青隼，swift 雨燕，fire 开炮，missile 发射导弹，flare 放诱饵，boost 加力，flaps 襟翼。动作请求和实际生效分别记录。</small>'+
    makeTable(['秒','距离 / 米','接近速度',...['蓝','红'].flatMap(c=>fields.map(n=>c+' · '+n))],x.data)+'</details>').join('')
}
function navigation(){
  const panels=[...document.querySelectorAll('main section')]
  const links=[...document.querySelectorAll('.order')]
  const choose=document.querySelector('select[name=lane]'),speaker=document.querySelector('select[name=role]')
  function selection(reset){
    const matches=links.filter(link=>(!choose.value||link.dataset.lane===choose.value)&&(!speaker.value||link.dataset.role===speaker.value))
    const active=(reset?null:matches.find(link=>link.hash===location.hash))??matches[0]
    document.querySelector('.empty').hidden=!!active
    for(const link of links){
      link.hidden=!matches.includes(link)
      link.setAttribute('aria-current',link===active?'step':'false')
    }
    for(const p of panels)p.hidden='#'+p.id!==active?.hash
    document.querySelector('.count').textContent=String(matches.length)+' 条'
    if(reset&&active)history.replaceState(null,'',active.hash)
  }
  for(const sel of [choose,speaker])sel.onchange=()=>selection(true)
  window.onhashchange=()=>{selection(false);window.scrollTo(0,0)}
  selection(false)
  window.addEventListener('load',()=>requestAnimationFrame(()=>window.scrollTo(0,0)))
}
export function studyPage(d,{tracks,check}){
  const css=readFileSync(new URL('./episode-page.css',import.meta.url),'utf8')
  const tickets=[...d.study].sort((a,b)=>a.round-b.round||Number(a.kind==='目录')-Number(b.kind==='目录'))
  const nav=tickets.map(t=>'<a class="order '+t.lane+'" data-lane="'+t.lane+'" data-role="'+t.role+'" href="#'+key(t)+'">'+
    colour(t.lane)+'　'+t.round+' · '+t.role+' · '+kindName[t.kind]+'<small>'+h(t.order)+'</small></a>').join('')
  const panels=tickets.map((t,i)=>{
    const at=t.clips[0]?.window?.from??0
    const end=t.clips[0]?.window?.to
    const markers=[[0,'开局']]
    if(at)markers.push([at,sec(at)+' 秒 · 点播起点'])
    if(end!=null)markers.push([end,'点播终点'])
    if(t.diffTick!=null)markers.push([t.diffTick,'首处差异 '+sec(t.diffTick)+' 秒'])
    const film=t.clips.length?flightBoard(t.clips.map(f=>tracks[f.file]),t.clips.map((f,j)=>h(f.label)+' · '+(f.seat==null?'蓝 '+h(seat(f.blue))+' / 红 '+h(seat(f.red)):'豆包在'+(f.seat?'红方':'蓝方'))+(t.group?' · '+(j+1):'')),at,markers):''
    const table=t.clips.length?makeTable(['稿件','地图','蓝方','红方','结束秒','蓝 / 红机况','判决'],
      t.clips.map(f=>[f.label,arenas[f.map].name,seat(f.blue),seat(f.red),sec(f.tick),f.life.join(' / '),f.end])):''
    return '<section id="'+key(t)+'" class="'+t.lane+'" '+(i?'hidden':'')+'><small>'+title(t)+'　·　'+who(t)+' 点播</small>'+
      '<h2>'+h(t.before)+'</h2><p class="note">'+h(t.order)+'</p>'+film+table+
      (t.diffTick==null?'':'<p>两份作业最早在 '+sec(t.diffTick)+' 秒出现不同输入或一方先结束。首个差异不能单独说明输赢原因。</p>')+
      (t.after?'<aside><b>继续发言 · '+who(t)+'</b><p>'+line(t.after)+'</p></aside>':'')+
      moments(t)+'<details'+(t.kind==='目录'?' open':'')+'><summary>主持人送回课堂的完整文字</summary><pre>'+h(t.text)+'</pre></details>'+
      '<div class="links">'+t.clips.map((f,j)=>'<a download href="'+h(f.file)+'">游戏回放 '+(j+1)+' ↗</a>').join('')+'</div></section>'
  }).join('')
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>谁更会教？ · 战术室</title><style>'+css+
    '[hidden]{display:none!important}body{max-width:1500px}h1{margin:10px 0}.desk>div,.desk main,.desk section{min-width:0;max-width:100%}.desk{display:grid;grid-template-columns:278px minmax(0,1fr);gap:32px}.order{display:block;border-left:3px solid var(--c);padding:10px 12px;margin-bottom:6px;background:#132634}.order small{display:block;margin-top:2px}.order[aria-current=step]{background:#2d495b;box-shadow:inset 0 0 0 1px var(--c)}.filters{display:flex;align-items:center;gap:6px;margin-bottom:14px}.count{margin-left:auto}section h2{margin:8px 0;line-height:1.6}.note{color:var(--gold)}.radars>div{min-width:180px;flex:1}.radars>div:only-child{max-width:400px}.scroll{max-height:370px}th{position:sticky;top:0;background:#132634}th,td{padding:8px;font-size:14px}select{font-size:14px}pre{font-size:14px;line-height:1.8}aside{font-size:16px}aside b{color:var(--c)}aside p{margin:6px 0}section{min-width:0;overflow-wrap:anywhere}@media(max-width:870px){.desk{grid-template-columns:minmax(0,1fr);gap:12px}.list{display:flex;overflow:auto;gap:8px}.order{min-width:246px;flex-shrink:0}.radars>div{min-width:130px}h2{font-size:18px}}</style><body>'+
    '<header><b>苍穹竞技场　/　师生战术室</b><a href="导演台.html">回导演台</a></header><h1>这一局，倒回去看看</h1><div class="notice">'+source(d)+'</div>'+
    '<p>教练点播 '+check.teacherOrders+' 次　·　学生点播 '+check.studentOrders+' 次　·　专项加练 '+check.targeted+' 局　·　加练不计入考试</p>'+
    '<div class="desk"><div><div class="filters"><select name="lane" aria-label="班级"><option value="">全部班级</option><option value="Astra">星班</option><option value="Opus">刃班</option><option value="Self">自习室</option></select><select name="role" aria-label="发起人"><option value="">所有人</option><option>教练</option><option>学生</option></select><small class="count"></small></div><div class="list">'+nav+
    '</div></div><main><p class="empty" hidden>本班没有这类点播。</p>'+panels+'</main></div><small>课堂角色读取裁判整理的事件和数值，网页根据同一份回放绘制俯视轨迹。实际录像文件可在游戏中打开。</small><script>('+navigation.toString()+')();('+installBoards.toString()+')()</script></body></html>'
}

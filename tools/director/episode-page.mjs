import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {root} from './process.mjs'
import {titles,students,seven} from './episode-arena.mjs'
import {arenas} from '../../src/catalog.ts'
import {heads,source,names,sec,first,sign,speaker} from './episode-format.mjs'
import {flightBoard,installBoards} from './episode-track.mjs'
import {need} from '../duet/files.mjs'

export const escapeHtml=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const h=escapeHtml
const each=(a,fn)=>a.map(fn).join('')
const badge={Astra:'☆',Opus:'◉',Self:'✎',Base:'○'}
const label=k=>'<span class="'+k+' ink">'+badge[k]+' '+titles[k]+'</span>'
const detail=(title,body,open=false)=>'<details'+(open?' open':'')+'><summary>'+title+'</summary>'+body+'</details>'
const quote=e=>'<p class="quote"><b class="'+e.lane+' ink">'+speaker(e)+'</b>　'+h(e.text)+'</p>'
const table=(cols,rows)=>'<div class="scroll"><table><thead><tr>'+each(cols,c=>'<th>'+c+'</th>')+'</tr></thead><tbody>'+each(rows,r=>'<tr>'+each(r,c=>'<td>'+c+'</td>')+'</tr>')+'</tbody></table></div>'
const stats=x=>x.win+'胜 '+x.draw+'平 '+x.loss+'负'
const time=f=>sec(f.tick)+' 秒'
const link=(f,caption)=>'<a download href="'+h(f.file)+'">'+h(caption??f.reason)+'　↗</a>'
const entry=(k,q)=>'<article class="'+k+'">'+q+'</article>'
const trio=fn=>'<div class="trio">'+each(students,k=>entry(k,fn(k)))+'</div>'
function transport(){
  const tabs=[...document.querySelectorAll('nav button')],pages=[...document.querySelectorAll('main section')]
  let index=0
  function show(n){
    index=Math.max(0,Math.min(tabs.length-1,n))
    pages.forEach((p,i)=>{p.hidden=i!==index;tabs[i].setAttribute('aria-current',i===index?'step':'false')})
    tabs[index].scrollIntoView({block:'nearest',inline:'nearest'})
    document.getElementById('prev').disabled=!index
    document.getElementById('next').textContent=index===pages.length-1?'回到开场 ↺':'下一幕　→'
    window.scrollTo(0,0)
  }
  tabs.forEach((b,i)=>b.addEventListener('click',()=>show(i)))
  document.getElementById('prev').onclick=()=>show(index-1)
  document.getElementById('next').onclick=()=>show((index+1)%tabs.length)
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key==='ArrowRight')show(index+1)
    if(e.key==='ArrowLeft')show(index-1)
  })
  for(const b of document.querySelectorAll('[data-vote]'))b.onclick=()=>{
    const box=document.getElementById('answer')
    box.hidden=false
    document.getElementById('feedback').textContent=(b.dataset.vote===box.dataset.right?'猜中了！':'这回猜反了。')
  }
  show(0)
}

export async function makePage(d,{stages,kits,check,tracks}){
  const {classes,results,letters,awards}=d
  const {exam,duel,masters,mid}=results
  const events=(type,k,r)=>d.events.filter(e=>e.type===type&&(!k||e.lane===k)&&(!r||e.round===r))
  const scenes=[],scene=(label,title,sub,body)=>scenes.push({label,title,sub,body})
  const chosen=stage=>d.films.filter(f=>f.stage===stage)
  const art=join(root,'cups/01/art')
  const photo=(folder,expr)=>'<img alt="" src="data:image/png;base64,'+readFileSync(join(art,'faces',folder,expr+'.png')).toString('base64')+'">'
  const nick=k=>h(classes[k].identity.name)
  const forecast=(r,k)=>each(d.bets.filter(b=>b.round===r&&b.lane===k),b=>'<p>白板 · '+quote(b).replace('<p class="quote">',''))
  const chalk=(k,r)=>each(d.notes.filter(x=>x.round===r&&x.lane===k),n=>'<aside>教练便签 · 对应第 '+n.id+' 稿<br>'+h(n.advice)+'<br>学生　'+h(n.student)+'<br><b>'+n.status+'，较开课稿 '+sign(n.delta)+' 分</b></aside>')
  const lesson=(r,k)=>{
    const a=classes[k].rounds[r-1]
    const chat=events('lesson',k,r).filter(x=>x.text)
    const list=a.drafts.map(x=>[x.id+' 稿'+(x.id===a.pick?' ✓':''),x.stats.all.points,x.stats.all.first,x.stats.all.gun.shots+' / '+x.stats.all.gun.hits])
    const actions=each(chat,x=>x.task==='战术室'?'<a class="study" href="战术室.html#'+k+'-'+r+'-'+x.request+'">点播 '+x.request+' · '+h(x.text.split('\n')[0])+' ↗</a>':x.role==='裁判'?'<p class="minor">'+h(x.text)+'</p>':quote(x))
    const desk=a.requests?.length?'<div class="links">'+each(a.requests,q=>'<a href="战术室.html#'+k+'-'+r+'-'+q.index+'">'+q.role+' · '+q.kind+' '+q.index+' ↗</a>')+'</div>':''
    const clock=a.selectionBudgetMs?'<small>学习 '+a.developmentBudgetMs/60000+' 分钟　另计 5 分钟选稿 · '+(a.selectedByStudent?'已确认':'沿用起点')+'</small>':''
    return '<h3>'+label(k)+' · '+nick(k)+'</h3>'+clock+desk+forecast(r,k)+table(['稿号','积分','先伤敌','发射 / 命中'],list)+chalk(k,r)+detail('打开本班原话与战报',actions)
  }
  const ranking=(scores,keys,base=false)=>table(['班级','胜 / 平 / 负','积分',...(base?['较原稿']:[])],keys.map(k=>[label(k),stats(scores[k]),'<strong>'+scores[k].points+'</strong>',...(base?[sign(scores[k].points-scores.Base.points)]:[])]))
  const tube=stage=>'<div class="links">'+each(chosen(stage),f=>link(f,'#'+f.no+'　'+f.reason))+'</div>'
  const falcons=students.filter(k=>classes[k].identity.name.includes('隼')).length
  const blind=chosen('duel')[0]
  need(blind,'缺少擂台素材')
  scene('分班','输给冠亚军 384 场以后','第一届下半场 · 天柱峰林 #1708　／　58.933 秒，豆包还领先 10 点。1.7 秒后，两机相撞。',
    '<div class="opening"><b>76 : 66</b><span>1.7 秒后　→</span><b>0 : 9</b><span>豆包 × Opus</span>'+link(chosen('revisit')[0],'查看首届原局')+'</div>'+
    '<h2>两位老师，怎么多了一张课桌？</h2>'+trio(k=>{
      const c=classes[k].identity,expr={Astra:'03_思考',Opus:'06_决心',Self:'05_尴尬笑'}[k]
      return '<div class="portrait">'+photo('A-Doubao',expr)+'<div>'+label(k)+'<h3>'+nick(k)+'</h3>'+(k==='Self'?'独立自学':'老师 '+k)+'</div></div><p>“'+h(c.tag)+'”</p><small>'+h(c.paint)+'</small>'
    })+(falcons?'<p>首届五个呼号带「隼」。这次三位学生取的名字里有 '+falcons+' 个。</p>':''))
  for(const [r,title] of [[1,'老师，我先替自己的老程序说两句'],[2,'我不服，再飞一回']]){
    scene(r===1?'翻作业':'再来一把',title,'每稿 48 局。✓ 表示本阶段最终选稿，便签保留最近一次建议，是否照做要听本人解释。',trio(k=>lesson(r,k))+(r===2?'<p>三班各取一组前后对照，可能来自不同阶段。稿号只在当堂有效，选片表含后续换装内容。</p>'+detail('查看课堂对照片段（提前透露换装）',tube('practice')):''))
  }
  scene('期中','还不许换飞机，谁先超过原稿？','每份原装作业打 84 局。先看两个班，再看第三张成绩单。',
    ranking(mid.scores,['Base','Astra','Opus'],true)+detail('公布 3 号自习室的成绩，打开公共休息室',ranking(mid.scores,['Base','Self'],true)+each(events('break'),quote)+tube('mid')))
  scene('换装','机库开门，你要开老师那架吗？','Astra 和 Opus 第一届都选了飞萤。第三堂课允许更换机型、主炮和挂载。',trio(k=>'<strong>'+kits[k].label+'</strong><p>挂载　'+h(kits[k].pack)+'</p>'+lesson(3,k)))
  scene('拆信',d.system>=4?'老师走了，最后二十分钟听谁的？':'老师走了，最后十分钟听谁的？','先看第三堂结束时老师私下写了什么，再对照三位学生的独立交卷。',
    '<div class="pair">'+each(['Astra','Opus'],k=>entry(k,'<div class="portrait">'+photo(k==='Astra'?'E-Astra':'J-Opus','01_常态')+'<h3>'+k+' 的信</h3></div>'+detail('拆开信封',each(letters[k].letter.split(/[|｜]/),x=>'<p>'+h(x)+'</p>'))))+'</div>'+
    detail('查看交卷结果',trio(k=>'<strong>'+(letters[k]?.actual??(classes[k].rounds[3].pick?'独立改稿':'原样保留'))+'</strong>'+lesson(4,k))))
  const game=stages.duel[blind.no-1],t=duel.scores
  const rematches=chosen('revisit')
  const blindTrack=flightBoard([tracks[blind.file]],['蓝方对红方'],0,[[0,'起飞'],[Math.max(0,blind.tick-600),'最后十秒']])
  const four=flightBoard(rematches.map(f=>tracks[f.file]),rematches.map(f=>'蓝 Opus · 红 '+titles[f.red]),3536,[[0,'回到起飞'],[3536,'58.933 秒 · 领先'],[3630,'60.500 秒 · 交会'],[3638,'60.633 秒 · 相撞']])
  scene('猜师父','猜猜蓝方是谁的徒弟','只看本局，先猜蓝方。选择后揭晓班牌、换边赛和 192 局擂台战绩。',
    blindTrack+'<article><h3>'+arenas[blind.map].name+'　·　'+time(blind)+'</h3><div class="opening"><b>蓝 '+blind.life[0]+' : '+blind.life[1]+' 红</b><span>'+blind.end+'</span></div><p>蓝方 '+game.points[0]+' 分，红方 '+game.points[1]+' 分。</p>'+
    '<div class="links"><button data-vote="Astra">蓝方师父是 Astra</button><button data-vote="Opus">蓝方师父是 Opus</button></div></article>'+
    '<div id="answer" hidden data-right="'+blind.blue+'"><h2 id="feedback"></h2><p>本局蓝方为'+label(blind.blue)+'，红方为'+label(blind.red)+'。擂台榜首为'+names(awards.duel)+'。</p>'+ranking(t,['Astra','Opus'])+tube('duel')+'</div>')
  scene('挑战墙','七张考卷，先翻哪一张？','每位考官给四份作业各出 48 题。每张卡都能单独翻开，奖杯留到最后。',
    '<div class="wall">'+each(seven,v=>{
      const a=k=>exam.scores[k].opponents[v]
      return detail(titles[v],table(['班级','胜','分','增减','首击毁'],heads.map(k=>[label(k),a(k).win,a(k).points,sign(a(k).points-a('Base').points),first(a(k).firstKill)])))
    })+'</div>'+tube('exam'))
  const row=(k,v)=>{
    const x=masters.scores[k].opponents[v]
    const games=stages.masters.filter(g=>g.id===k&&g.vs===v)
    const low=Math.min(...games.map(g=>g.life[1-g.seat]))
    return '<h3>对 '+titles[v]+'　'+stats(x)+'</h3><div class="dots">'+each(games,g=>{
      const w=g.winner===g.seat
      const mark=w?(g.reason==='战机被击毁'?'kill':'won'):g.winner===2?'draw':'lost'
      return '<i class="'+mark+'" title="#'+g.no+'　'+arenas[g.map].name+'　'+g.life[g.seat]+' 比 '+g.life[1-g.seat]+'　'+g.reason+'"></i>'
    })+'</div><p>首胜 '+first(x.first)+'　首击毁 '+first(x.firstKill)+'<br>对手满机况获胜 '+x.untouched+' 局　最低机况 '+low+'</p>'
  }
  scene('打师父','384 格，这一次能点亮几格？','每班对两位原版师父各打 192 局。金色为武器击毁，绿色为其他胜场，灰色为平局，暗红为负。悬停查看场次。',
    trio(k=>'<h3>'+label(k)+' · '+nick(k)+'</h3>'+forecast(4,k)+detail('揭开本班 384 格',row(k,'E')+row(k,'J')))+tube('masters'))
  scene('回到 1708','这一次，来得及避开吗？','四份稿从天柱峰林同一开局起飞。两边都能改变选择，结束时刻可以不同。相对原版比较首次动作差异。',
    four+table(['版本','首个变化','结束时间','豆包 : Opus','终局','选片'],chosen('revisit').map(f=>[label(f.red),f.diffTick==null?'—':sec(f.diffTick)+' 秒',time(f),f.life[1]+' : '+f.life[0],f.end,link(f,'回放')]))+
    '<p>每次读档都从开局开始。对手使用首届封存的 Opus 终稿。</p>')
  scene('揭榜','谁的徒弟最强，谁最会教？','只用七人毕业赛积分评奖。擂台和师父挑战单独记荣誉。原稿只作同题对照。',
    detail('公布三位学生和原稿的总分','<h2>全场第一　'+names(awards.best)+'</h2>'+ranking(exam.scores,[...heads].sort((a,b)=>exam.scores[b].points-exam.scores[a].points),true))+
    detail('颁发最佳教练与青出于蓝','<h2>最佳教练　'+awards.coach.join('、')+'</h2><p>武器击毁本班师父　'+names(awards.graduate)+'</p>')+
    detail('五人重聚',each(events('interview'),quote))+'<p>已核验 '+check.practice+' 局练习、'+(d.targeted?d.targeted+' 局加练、':'')+check.assessments+' 局考核、四路重飞与 '+check.films+' 条回放。</p>')
  const css=readFileSync(new URL('./episode-page.css',import.meta.url),'utf8')
  const credits='<p>首届画册 · 角色形象设计参考　小叶子XIYZ（B 站）<br>美术和制作　喵了个猫了个咪了个猫　<a href="https://github.com/chen-006/meow-ai-arena">原作仓库</a></p><pre>'+h(readFileSync(join(art,'ORIGINAL-ART-LICENSE.txt'),'utf8'))+'</pre>'
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>谁更会教？ · 苍穹竞技场</title><style>'+css+'</style><body><header><b>苍穹竞技场　/　02　　谁更会教？</b><span>'+h(d.id)+'</span></header><div class="notice">'+source(d)+(d.system>=4?'　<a href="战术室.html">打开战术室 · '+d.study.length+' 次点播 ↗</a>':'')+'</div><nav>'+each(scenes,(s,i)=>'<button>'+String(i+1).padStart(2,'0')+' '+s.label+'</button>')+'</nav><main>'+
    each(scenes,(s,i)=>'<section'+(i?' hidden':'')+'><h1>'+s.title+'</h1><p class="intro">'+s.sub+'</p>'+s.body+'</section>')+
    '</main><footer><button id="prev">←　上一幕</button><span>键盘 ← → 切换场次</span><button id="next">下一幕　→</button></footer><small>箭头链接指向同目录 replays 文件夹中的游戏记录。请在游戏的比赛记录入口打开，浏览器不直接播放。</small>'+detail('画册来源与许可',credits)+'<script>('+transport.toString()+')();('+installBoards.toString()+')()</script></body></html>'
}

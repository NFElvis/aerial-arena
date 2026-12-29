// Post-class readback. This module has no provider adapter. Reconstruct
// role inputs, apply submitted edits again and verify judge acknowledgements.
import {join} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {persist} from '../duet/persist.mjs'
import {inRoot,need} from '../duet/files.mjs'
import {root} from './process.mjs'
import {hash,historical,fixtures} from './lesson-judge.mjs'
import {teach} from './lesson-flow.mjs'
import {reviewSortie,decodeSortie} from '../../src/sortie.ts'
import {trace,flightBoard,installBoards} from './episode-track.mjs'
import {escapeHtml as h} from './episode-page.mjs'

export async function checkClass(dir){
  const path=n=>inRoot(dir,n)
  const raw=n=>readFileSync(path(n),'utf8')
  const read=n=>JSON.parse(raw(n))
  const state=read('progress.json')
  need(state.status==='完成'&&[2,3,4].includes(state.meta.version)&&state.meta.rounds===1,'仅支持已完成的单次新版课堂')
  const report=read('round-1-report.json'),base=historical()
  need(raw('round-1-start.pilot.js')===base&&hash(base)===state.meta.base,'开课原稿不匹配')
  const events=[],turns=[],versions=[base]
  let elapsed=0,serial=0
  const trial=file=>{
    const result=read('round-1-batch-'+hash(file)+'.json')
    const list=fixtures(4827)
    need(result.source===hash(file)&&result.rows.length===48&&result.seed===4827&&
      result.rows.every((r,i)=>r.id===i+1&&Object.keys(list[i]).every(k=>r[k]===list[i][k])),'开局或稿件不一致')
    need(result.rows.reduce((n,g)=>n+g.points,0)===result.stats.all.points,'练习分数不一致')
    return result
  }
  const initial=trial(base)
  const review=state.meta.version===4?async({role,order,index})=>{
    const saved=report.requests[index-1]
    need(saved.order===order&&saved.role===role,'点播索引不匹配')
    for(const f of saved.clips){
      const tape=raw(f.file)
      need(hash(tape)===f.hash&&reviewSortie(await decodeSortie(tape,initial.judge),initial.judge,false).corrections===0,'课堂点播校验失败')
    }
    return structuredClone(saved)
  }:null
  const redo=await teach({name:state.meta.lane,round:1,base,initial,study:review,reserveMs:state.meta.version===4?undefined:state.meta.version===3?90000:0,log:e=>events.push(e),now:()=>elapsed,
    run:async f=>{versions.push(f);return trial(f)},
    save:(n,value)=>{
      if(n.endsWith('.pilot.js'))need(raw('round-1-'+n)===value,'改稿来源无法核对')
    },
    call:async(kind,prompt,ms,meta)=>{
      const reply=read('round-1-reply-'+(++serial)+'.json')
      need(reply.key===hash(JSON.stringify([kind,prompt])),'角色收到的材料与存档不符')
      if(kind==='teacher')need(!/@aerial-pilot|function pilot\(|【仅豆包可见|AA_MEM/.test(prompt),'老师材料出现源码')
      else need(prompt.includes(versions[meta.current]),'学生材料缺少当前完整程序')
      turns.push({id:serial,role:kind,ms:reply.elapsed,previous:reply.previous??0,timeout:!!reply.timeout})
      if(kind!=='teacher')elapsed+=reply.elapsed
      if(reply.timeout)throw Error('模型响应超时')
      return reply.answer
    }})
  need(redo.report.pick===report.pick&&redo.report.selected===report.selected&&
    JSON.stringify(redo.report.drafts)===JSON.stringify(report.drafts)&&
    JSON.stringify(redo.report.history)===JSON.stringify(report.history),'记录和重建结果有差异')
  need(!existsSync(path('round-1-reply-'+(serial+1)+'.json')),'存在未核对的答复')
  const checks={id:state.meta.id,live:state.meta.live,learner:state.meta.learner,teacher:state.meta.teacher,
    studentMessages:turns.filter(t=>t.role==='student').length,studentSubmissions:turns.filter(t=>t.role==='code').length,
    teacherMessages:turns.filter(t=>t.role==='teacher').length,allPromptDigestsMatched:true,teacherSourceCopies:0,
    studentFullSourceVerified:true,editsReproduced:versions.length-1,selected:report.pick,
    practice:48*versions.length,effectiveMs:report.spentMs,selectionMs:report.selectionMs,requests:report.requests?.length,targeted:report.requests?.filter(r=>r.kind==='加练').reduce((n,r)=>n+r.clips.length,0),interruptions:state.events.filter(e=>e.type==='halt').length,
    timeoutMs:turns.reduce((sum,t)=>sum+t.previous+(t.timeout?t.ms-t.previous:0),0)}
  return {report,initial,events,checks}
}

export async function viewClass(id){
  const dir=inRoot(join(root,'versions/lessons'),id)
  const {report,initial,events,checks}=await checkClass(dir)
  const raw=n=>readFileSync(inRoot(dir,n),'utf8')
  const html=s=>h(s).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>')
  const teacher=checks.live?report.name:'教练脚本'
  const pupil=checks.live?'豆包':'学生脚本'
  const stats=r=>r.win+' 胜 '+r.draw+' 平 '+r.loss+' 负'
  const compare=report.drafts.map(({id,parent,stats:{all:r}})=>'<tr><td>第 '+id+' 稿'+(id===report.pick?' ✓':'')+'</td><td>'+(parent==null?'开课版':'第 '+parent+' 稿')+'</td><td>'+stats(r)+'</td><td>'+r.points+'</td><td>'+r.first+'</td><td>'+r.zeroDamage+'</td><td>'+r.contacts+'</td><td>'+r.gun.shots+' / '+r.gun.hits+'</td></tr>').join('')
  const replay=[]
  let board=''
  if(report.latest){
    for(const no of [626,1708]){
      const files=report.drafts.map(({id})=>'case-'+no+'-'+(id===0?'original':id===report.latest?'candidate':'draft-'+id)+'.sortie.json')
      const series=[],labels=[]
      let rows=''
      for(const [i,f] of files.entries()){
        if(i!==0&&i!==report.latest&&!existsSync(inRoot(dir,f)))continue
        const record=await decodeSortie(raw(f),initial.judge)
        need(record.fixture.players[1].sha256===report.drafts[i].source,'复飞选手与改稿不符')
        const label=(i?'第 '+i+' 稿':'开课版')+(i===report.pick?' ✓':'')
        labels.push(label)
        const {frames,corrections}=reviewSortie(record,initial.judge,true)
        need(!corrections,'有回放校正')
        const {tick,reason,life}=record.decision.score
        series.push(trace(frames))
        replay.push({no,draft:i,candidate:!!i,life,tick,reason,corrections})
        rows+='<tr><td>'+label+'</td><td>'+(tick/60).toFixed(3)+' 秒</td><td>'+life[1]+' : '+life[0]+'</td><td>'+reason+'</td><td><a href="'+f+'" download>游戏文件</a></td></tr>'
      }
      const opponent=no===626?'Astra':'Opus'
      board+='<section><h2>首届下半场 #'+no+' · 对 '+opponent+'</h2><p>红方为豆包。蓝方使用首届封存的对手程序，双方从同一开局重新飞行。</p>'+
        flightBoard(series,labels,no===626?960:3536,[[0,'从头看'],...(no===626?[[1093,'18.217 秒 · 原局发射'],[1147,'19.117 秒 · 原局命中']]:[[3536,'58.933 秒 · 原局领先'],[3638,'60.633 秒 · 原局相撞']])])+
        '<div class="scroll"><table><thead><tr><th>版本</th><th>时长</th><th>豆包 : 对手</th><th>判决</th><th>完整回放</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>'
    }
  }
  const extra=[]
  for(let draft=1;draft<report.drafts.length;draft++){
    const clips='drill-v'+draft+'.json'
    if(!existsSync(inRoot(dir,clips)))continue
    const footage=JSON.parse(raw(clips))
    let rows=''
    for(const f of footage){
      need(/^drill-\d+-v\d+\.sortie\.json$/.test(f.file),'练习片名错误')
      const record=await decodeSortie(raw(f.file),initial.judge)
      need(reviewSortie(record,initial.judge,false).corrections===0,'练习回放需要校正')
      const life=record.decision.score.life,seat=f.student==='蓝'?0:1
      need(life[seat]===f.selfLife&&life[1-seat]===f.otherLife,'练习片与成绩不符')
      extra.push(f)
      rows+='<tr><td>#'+f.game+' '+h(f.map)+'</td><td>第 '+f.draft+' 稿</td><td>'+h(f.student)+'</td><td>'+f.damage+'</td><td>'+f.selfLife+' : '+f.otherLife+'</td><td>'+h(f.reason)+'</td><td><a download href="'+f.file+'">对照回放</a></td></tr>'
    }
    board+='<section><h2>第 '+draft+' 稿 · 分差变化最大的练习</h2><p>机况按豆包、陪练排列。造成伤害按练习战报统计，事故也会让机况下降。</p><div class="scroll"><table><tr><th>练习</th><th>版本</th><th>豆包座次</th><th>造成伤害</th><th>终局机况</th><th>结束原因</th><th>游戏记录</th></tr>'+rows+'</table></div></section>'
  }
  for(const t of report.requests??[]){
    board+='<section><h2>'+h(t.role)+' · '+h(t.order)+'</h2><p>'+h(t.before)+'</p><article><div>'+h(t.text)+'</div></article><p>'+h(t.after)+'</p>'+
      t.clips.map(f=>'<a download href="'+h(f.file)+'">'+h(f.label)+' · '+f.no+'</a>').join(' ')+'</section>'
  }
  const chat=events.map(e=>{
    const title=e.role==='教练'?teacher:e.role==='学生'?pupil:'裁判'
    const line='<b>'+h(title)+'　·　'+h(e.task)+'</b><div>'+html(e.text??e.reason)+'</div>'
    return '<article class="'+(e.role==='教练'?'Astra':e.role==='学生'?'Self':'judge')+'">'+line+'</article>'
  }).join('')
  const css=readFileSync(new URL('./episode-page.css',import.meta.url),'utf8')
  const page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>师徒试课 · '+h(id)+'</title><style>'+css+
    'body{max-width:1060px}article{margin:16px 0}article b{color:var(--c)}article div{white-space:pre-wrap;margin-top:9px;line-height:1.9}article strong{font-size:inherit;color:var(--c)}article code{font-size:.95em;color:#e5c88b}article.judge{font-size:14px;color:var(--dim);border:1px solid var(--line)}.radars>div{flex:1;min-width:210px}.radars>div:only-child{width:100%}nav{position:sticky;top:0;background:#09131df5;z-index:1}section{scroll-margin-top:84px}a{white-space:nowrap}</style><body>'+
    '<header><b>苍穹竞技场　/　第一堂课</b><span>'+h(id)+'</span></header><h1>'+h(teacher)+' × '+pupil+'　翻开自己的程序</h1>'+
    '<p class="notice">'+(checks.live?'真实模型课堂 · 学生有完整源码，老师只接收课堂材料':'本地脚本排练 · 没有调用模型')+'</p>'+
    '<nav><a href="#chat">师生原话</a><a href="#result">试飞与选稿</a>'+(board?'<a href="#replay">同开局重飞</a>':'')+'</nav>'+
    '<section id="chat"><p>以下为角色原话。模型收到的是赛事数据和文字摘要，未直接观看三维录像。复飞在交卷后另行完成。</p>'+chat+'</section>'+
    '<section id="result"><h2>试飞结果 · 每稿 48 局</h2><div class="scroll"><table><tr><th>稿号</th><th>起点</th><th>胜平负</th><th>积分</th><th>先伤敌</th><th>零伤敌</th><th>接触</th><th>机炮发射 / 命中</th></tr>'+
    compare+'</table></div><p>'+h(report.result)+'。学生有效工时 '+(report.spentMs/1000).toFixed(1)+' 秒。'+(report.selectionBudgetMs?'另有独立选稿 '+(report.selectionMs/1000).toFixed(1)+' 秒。':checks.interruptions?'中断后从原课号续接，已计入超时等待。':'')+'勾选项为最后使用的稿件。</p></section>'+
    '<section id="replay">'+board+'</section><p>已核对每次角色输入与作业来源。教师答复 '+checks.teacherMessages+' 次，学生发言请求 '+checks.studentMessages+' 次，独立提交请求 '+checks.studentSubmissions+' 次。</p><script>('+installBoards.toString()+')()</script></body></html>'
  persist(join(dir,'课堂核验.json'),JSON.stringify({...checks,replay,extra},null,2)+'\n')
  persist(join(dir,'课堂回看.html'),page)
  console.log('重建课堂和选稿通过',checks,join(dir,'课堂回看.html'))
}

import {join} from 'node:path'
import {arenas,guns} from '../../src/catalog.ts'
import {fleet} from '../../src/fleet.ts'
import {inRoot} from '../duet/files.mjs'
import {persist} from '../duet/persist.mjs'
import {seven,students,titles} from './episode-arena.mjs'
import {inspect} from './episode-check.mjs'
import {studyPage} from './study-page.mjs'
import {makePage} from './episode-page.mjs'

import {labels,heads,source,names,sec,first,sign,speaker} from './episode-format.mjs'
const md=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('|','｜').replace(/\r?\n/g,'　')
const csv=rows=>'\uFEFF'+rows.map(row=>row.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
export function transcript(d){
  const lines=['# 谁更会教？　公开课堂实录','',source(d),'','保留原话和落地回执。便签只关联试飞稿，不代替本人认领或撤回建议。','']
  for(const e of d.events){
    const tag=titles[e.lane]
    switch(e.type){
      case 'identity':lines.push('## '+tag+' · '+md(e.name),'',md(e.paint),'',md(e.tag));break
      case 'lesson':
        if(e.task==='回执'&&e.text?.includes('本课第0稿'))lines.push('## '+tag+' · 第 '+e.round+' 阶段','')
        lines.push('**'+speaker(e)+' · '+e.task+'**　'+md(e.text??e.reason??'未转发'));break
      case 'bet':lines.push('**白板 · '+speaker(e)+'**　'+md(e.text));break
      case 'pick':lines.push('**'+tag+'**　'+e.result);break
      case 'mid':lines.push('## 原装期中与公共休息室','',e.text);break
      case 'break':case 'interview':lines.push('**'+speaker(e)+'**　'+md(e.text));break
      case 'seal':lines.push('**封存**　'+e.lane+' 的信已收好。');break
      case 'open':lines.push('**拆信 · '+e.lane+'**　'+md(e.letter).replace(/[。！]+$/u,'')+'。实际交卷为'+e.actual+'。');break
      case 'reveal':lines.push('## 揭榜后重聚');break
      default:if(e.text)lines.push('## '+md(e.text))
    }
    lines.push('')
  }
  return lines.join('\n')
}
function recap(d,{check,kits,stages}){
  const {duel,mid,exam,masters}=d.results
  const lines=['# 谁更会教？　导演复盘（含结局）','',source(d),'',
    ...(d.reuse?['本次复排沿用 '+d.reuse+' 中程序、开局和裁判一致的实跑成绩，重新走完师生对话与选片。两个版本不能合并计算场次。','']:[]),
    '本期 '+d.id+'。三班完成 '+check.lessons+' 个阶段，共提交 '+check.edits+' 份有效新稿。含开课稿累计练习 '+check.practice+' 局，期中 336 局，毕业三场 2,688 局。另有四路重飞，不计分。','',
    '## 三个答案','',
    '- 猜师父擂台榜首为'+names(d.awards.duel)+'，星班 '+duel.scores.Astra.points+' 分，刃班 '+duel.scores.Opus.points+' 分。',
    '- 三位学生中毕业分最高的是'+names(d.awards.best)+'。最佳教练为 '+d.awards.coach.join('、')+'，只比较两位徒弟的七人毕业赛积分。',
    '- 靠武器击毁本班师父的学生　'+names(d.awards.graduate)+'。','',
    '| 班级 | 期中分 / 84 局 | 毕业配置 | 毕业胜 / 平 / 负 | 毕业分 / 336 局 | 比同题原稿 |','| --- | ---: | --- | --- | ---: | ---: |']
  for(const k of heads){
    const x=exam.scores[k],kit=kits[k]
    lines.push('| '+titles[k]+' | '+mid.scores[k].points+' | '+(kit?kit.label:'隼影 · 猎隼')+' | '+[x.win,x.draw,x.loss].join(' / ')+' | '+x.points+' | '+sign(x.points-exam.scores.Base.points)+' |')
  }
  lines.push('','## 七位考官','', '| 考官 | 原稿 | 星班 | 刃班 | 3 号自习室 |','| --- | ---: | ---: | ---: | ---: |')
  for(const v of seven)lines.push('| '+titles[v]+' | '+heads.map(k=>exam.scores[k].opponents[v].points).join(' | ')+' |')
  lines.push('','每格是 48 局的合计积分。期中和毕业用了不同开局，分别和同场原稿比较。','',
    '## 对两位师父，谁先开张','',
    '| 学生 | 师父 | 胜 / 平 / 负 | 对方满机况获胜 | 首胜 | 首次武器击毁 | 对方最低机况 |',
    '| --- | --- | --- | ---: | --- | --- | ---: |')
  for(const k of students)for(const v of ['E','J']){
    const x=masters.scores[k].opponents[v],games=stages.masters.filter(r=>r.id===k&&r.vs===v)
    const low=Math.min(...games.map(r=>r.life[1-r.seat]))
    lines.push('| '+titles[k]+' | '+titles[v]+' | '+[x.win,x.draw,x.loss].join(' / ')+' | '+x.untouched+' | '+first(x.first)+' | '+first(x.firstKill)+' | '+low+' |')
  }
  lines.push('','### 师父挑战胜场','')
  for(const k of students){
    const games=stages.masters.filter(g=>g.id===k&&g.winner===g.seat)
    if(!games.length)lines.push('- '+titles[k]+'　本次未取得胜场。')
    for(const g of games.slice(0,8))lines.push('- '+titles[k]+'　#'+g.no+' 对 '+titles[g.vs]+'，'+arenas[g.map].name+'，'+sec(g.tick)+' 秒。'+g.reason+'，学生剩余机况 '+g.life[g.seat]+'。')
    if(games.length>8)lines.push('- 其余见逐场成绩。')
  }
  lines.push('','首胜按本环节赛程顺序。击毁仅计裁判判为“战机被击毁”的胜场。撞山、相撞等胜场另算。','',
    '## 1708 同开局，四个结尾','',
    '| 版本 | 首个动作变化 / 秒 | 结束 / 秒 | 豆包机况 | Opus 机况 | 结局 |','| --- | ---: | ---: | ---: | ---: | --- |')
  for(const f of d.films.filter(x=>x.stage==='revisit'))lines.push('| '+titles[f.red]+' | '+(f.diffTick==null?'—':sec(f.diffTick))+' | '+sec(f.tick)+' | '+f.life[1]+' | '+f.life[0]+' | '+f.end+' |')
  lines.push('','原版先复现公开判决，再让两个程序从开局自行反应。首个动作变化是双方输入与原局第一次不同的时刻。','',
    '## 拆信与选稿','')
  for(const [k,e] of Object.entries(d.letters))lines.push('- '+k+'　'+md(e.letter).replace(/[。！]+$/u,'')+'。实际交卷为'+e.actual+'。')
  for(const k of students){
    lines.push('','### '+titles[k]+' · '+md(d.classes[k].identity.name),'')
    for(const r of d.classes[k].rounds)lines.push('- 第 '+r.round+' 阶段　'+r.drafts.map(x=>x.id+' 稿 '+x.stats.all.points+' 分').join(' → ')+'。保留 '+r.pick+' 稿。')
  }
  if(d.study){
    lines.push('','## 战术室与独立选稿','',
      '本机完成 '+check.requests+' 次查阅与加练，教练 '+check.teacherOrders+' 次，学生 '+check.studentOrders+' 次。专项加练 '+check.targeted+' 局独立统计。学生独立确认 '+check.confirmed+' 次，超时沿用起点的次数为 '+(12-check.confirmed)+'。','',
      '每名学生 30、30、40、20 分钟，分阶段各另计 5 分钟选稿。没有开发或试飞权限的选稿阶段只允许选择已验证稿。'+(d.live?'':'本地排练使用脚本，不需等待 120 分钟。'),'',
      '[战术室](战术室.html)　·　[师生点播清单](师生点播.csv)　·　[独立选稿记录](独立选稿.csv)')
  }
  lines.push('','## 剪辑素材','',
    '先打开同目录的「导演台.html」。按顺序看时可保留悬念。逐场成绩按各考场独立编号，双人擂台一局只记一次。审片时在《苍穹竞技场》的比赛记录入口导入选片表中的 .sortie.json 文件。','',
    '本期导出 '+check.films+' 条回放，解码重放共校正 '+check.corrections+' 次。选片用于看动作，不额外计分。','')
  return lines.join('\n')
}
export async function renderEpisode(dir,d){
  const a=await inspect(dir,d)
  for(const kit of Object.values(a.kits))kit.label=fleet[kit.jet].name+' · '+guns[kit.gun].name
  const write=(n,s)=>persist(inRoot(dir,n),s)
  const matches=[['考场','场次','地图','蓝方','红方','蓝方得分','红方得分','蓝方机况','红方机况','胜者','结束秒','判决']]
  for(const [k,rows] of Object.entries(a.stages))for(const g of rows){
    const b=titles[g.seat?g.vs:g.id],r=titles[g.seat?g.id:g.vs]
    matches.push([labels[k],g.no,arenas[g.map].name,b,r,...g.points,...g.life,[b,r,'平局'][g.winner],sec(g.tick),g.reason])
  }
  if(d.study){
    const clean=s=>/^[=+@\-\t\r\n]/.test(s??'')?"'"+s:s
    write('战术室.html',studyPage(d,a))
    write('师生点播.csv',csv([['班级','阶段','发起人','点播序号','指令','点播前','点播后','专项场数','文件','战术室定位'],
      ...d.study.map(t=>[titles[t.lane],t.round,t.role,t.index,t.order,clean(t.before),clean(t.after),t.group?t.clips.length:0,t.clips.map(f=>f.file).join(' / '),'战术室.html#'+t.lane+'-'+t.round+'-'+t.index])]))
    write('独立选稿.csv',csv([['班级','阶段','学习上限分钟','独立选稿上限分钟','学习毫秒','选稿毫秒','无效等待毫秒','选定稿号','确认方式'],
      ...a.check.clocks.map(r=>[titles[r.lane],r.round,r.minutes,r.selectMinutes,r.spentMs,r.selectionMs,r.failedMs,r.pick,r.confirmed?'学生确认':'沿用起点'])]))
  }
  write('逐场成绩.csv',csv(matches))
  write('选片表.csv',csv([['考场','场次','选片理由','蓝方','红方','地图','结束秒','蓝方剩余','红方剩余','结局','文件'],
    ...d.films.map(f=>[labels[f.stage],f.no,f.reason,titles[f.blue]??f.blue,titles[f.red]??f.red,arenas[f.map].name,sec(f.tick),...f.life,f.end,f.file])]))
  write('公开课堂对话.md',transcript(d))
  write('排练复盘.md',recap(d,a))
  write('导演台.html',await makePage(d,a))
  write('核验.json',JSON.stringify(a.check,null,2)+'\n')
  console.log('节目记录已核验',join(dir,'导演台.html'))
}

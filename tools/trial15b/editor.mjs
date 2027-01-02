import {join,resolve} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {atom,readJSON} from '../duet/files.mjs'
import {safeText} from './archive.mjs'
import {renderTimeline} from './timeline.mjs'
import {folder,seats} from './seat.mjs'

const stamp=sec=>[Math.floor(sec/60),sec%60].map(x=>String(x).padStart(2,'0')).join(':')
const prose=s=>safeText(s,350).replace(/[<>|\[\]_*#`]/g,'').replace(/\s+/g,' ').trim()
const cell=x=>{
 const raw=String(x??'')
 return '"'+(/^[\s]*[=+@-]/.test(raw)?"'":'')+raw.replaceAll('"','""')+'"'
}
export async function renderDesk(root){
 root=resolve(root)
 const page=await renderTimeline(root),demo=existsSync(join(root,'DEMO')),players=readJSON(join(root,'lineup.json')).players
 const parts=['# '+(demo?'离线假人演练 · ':'')+'双机邀请测试 · 剪辑索引','',
 '[打开开发复盘](开发复盘.html)　｜　[逐条调用与实验](开发事件.csv)','',
 '时间按每席实际开发进度计。原话、主办记录和正式赛果分开使用。练习分数受种子、图、程序与限时影响。相邻两次分数不可直接作为改动原因。','']
 const csv=[['席号','模型','开发秒数','时间标记','事件','名称','文件','版本','成功','耗时毫秒','练习场数','练习分','公开摘要','旧快照','新快照','练习记录','任务','参数','脚本','试验方案']]
 for(const id of seats){
   const dir=join(folder(root,id),'control'),log=join(dir,'events.jsonl')
   const events=existsSync(log)?readFileSync(log,'utf8').split('\n').filter(Boolean).flatMap(line=>{try{return [JSON.parse(line)]}catch{return []}}):[]
   const kind=k=>events.filter(e=>e.kind===k)
   const sum=k=>events.reduce((n,e)=>n+(e[k]??0),0)
   parts.push('## '+id+'　'+players[id].model,'')
   if(!events.length){parts.push('等待发令。','');continue}
   const accepted=join(dir,'sealed.json')
   parts.push('编辑 '+kind('write').length+' 次，失败记录 '+kind('error').length+' 条，完成练习 '+sum('games')+' 局，有效提交 '+(kind('submit').length+kind('finish').length)+' 次。','')
   if(existsSync(accepted)){
     const f=readJSON(accepted)
     parts.push('[最终交卷](seats/'+id+'/control/sealed.json)'+(f.notes?'　[该版作品说明](seats/'+id+'/control/'+f.notes+')':'　未随该版提交作品说明'),'')
   }
   for(const e of events){
     const key=e.tag?.slice(0,12),time=id+' '+stamp(e.sec),s=prose(e.text??'')
     const rel=name=>name?'seats/'+id+'/control/'+name:''
     csv.push([id,players[id].model,e.sec,time,e.kind,e.title,e.file,key,e.ok,e.ms,e.games,e.points,s,rel(e.before),rel(e.after),rel(e.details?.record),e.details?.job,e.args?.join(' '),rel(e.details?.script),rel(e.details?.plan)])
     if(['note','submit','finish','pause','error','stop'].includes(e.kind)){
       parts.push('- **'+time+'**　'+prose(e.title)+(key?'　`'+key+'`':'')+(s?'　'+s:''))
     }
   }
   const versions=[...new Set(events.filter(e=>['submit','finish'].includes(e.kind)&&e.tag).map(e=>e.tag))]
   if(versions.length>1)parts.push('','对照候选　'+versions[0].slice(0,12)+' → '+versions.at(-1).slice(0,12)+'。需核对实际改动与配装后再下结论。')
   parts.push('')
 }
 if(existsSync(join(root,'results/results.md')))parts.push('[正式赛果](results/results.md)','')
 atom(join(root,'剪辑索引.md'),parts.join('\n'))
 atom(join(root,'开发事件.csv'),'\ufeff'+csv.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n')
 return page
}

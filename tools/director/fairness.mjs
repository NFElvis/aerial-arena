import {availableParallelism,cpus} from 'node:os'
import {need} from '../duet/files.mjs'

// A Windows Job rate is expressed in hundredths of the whole host, not
// a percentage of one core. Do not give a late starter unused neighbours'
// capacity. Each seat has separate jobs for its judge and its agent tree.
export function capacity(available=availableParallelism(),logical=cpus().length){
  const cores=Math.max(1,Math.min(available,logical))
  return {available:cores,logical,rate:Math.min(4500,Math.max(1,Math.floor(10000/Math.max(1,logical)))),
    max:Math.max(1,Math.min(8,Math.floor((cores-1)/2)))}
}
export function resources(plan,host=capacity()){
  const people=Object.values(plan.players)
  const remote=people.filter(x=>x.tool==='file').length
  const local=people.filter(x=>x.tool&&x.tool!=='file').length
  const parallel=Math.min(local,plan.concurrency)
  need(parallel<=host.max,'本机可同时开发的席位上限为 '+host.max+'，请降低 concurrency 再核表')
  return {policy:'even-jobs-1',...host,parallel,local,remote,practiceWorkers:1,
    recalls:plan.recalls,idleMinutes:plan.idleMinutes}
}
export function resourceText(b){
  return '本机自动席最多同时 '+b.parallel+' 席，每席工具进程树与裁判各限整机 '+(b.rate/100).toFixed(2)+
    '%，练习串行且不限总局数。每轮最多叫回 '+b.recalls+' 次，静默 '+b.idleMinutes+
    ' 分钟后尝试恢复。异地 '+b.remote+' 席仅核对签名和裁判计时。'
}
export function fairnessReport(plan,state){
  const lines=['# 开发条件核对','',resourceText(state.resources),'',
    '排队不计时。领取后断线、限流和恢复均不暂停。异常记录仅供核查，不改积分。异地席没有工具侧记录。','',
    '| 席位 | 轮次 | 方式 | 裁判用时（秒） | 练习局数 | 额外调用 | 异常次数 | 沿用首版 |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | --- |']
  const notices=[]
  for(const id of Object.keys(plan.players)){
    const external=plan.players[id].tool==='file',seat=state.seats[id]
    for(const phase of ['first','final']){
      const r=seat[phase]??{},calls=seat[phase+'Calls']??0
      const faults=(seat.incidents??[]).filter(x=>x.phase===phase)
      const duration=r.began&&Number.isFinite(r.closed)?Math.round((Math.min(r.closed,r.deadline)-r.began)/1000):'—'
      const label=phase==='first'?'上半场':'下半场'
      lines.push('| '+[id,label,external?'异地':'自动',duration,r.used??'—',external?'—':Math.max(0,calls-1),
        external?'—':faults.length,r.carry?'是':'否'].join(' | ')+' |')
      for(const fault of faults)notices.push('- '+id+' 席 '+label+' · '+new Date(fault.at).toISOString()+' · '+fault.kind)
    }
  }
  return [...lines,'','## 需核对的运行事件','',...(notices.length?notices:['未记录到自动席异常。']),''].join('\n')
}

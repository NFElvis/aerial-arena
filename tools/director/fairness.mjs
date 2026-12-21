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
export function queuesFor(plan,pending){
  if(!plan.lanes)return Array.from({length:Math.min(plan.concurrency,pending.length)},()=>pending)
  const ids=Object.keys(plan.players).filter(id=>plan.players[id].tool!=='file')
  const lanes=plan.lanes
  need(Array.isArray(lanes)&&lanes.length===plan.concurrency&&lanes.every(q=>Array.isArray(q)&&q.length)&&
    lanes.flat().length===ids.length&&ids.every(id=>lanes.flat().includes(id)),'每个本机席位应且仅应排入一条队列')
  // Pending already prioritizes any seats whose clock started before a restart.
  return lanes.map(lane=>pending.filter(id=>lane.includes(id))).filter(q=>q.length)
}
export function resources(plan,host=capacity()){
  const people=Object.values(plan.players)
  const remote=people.filter(x=>x.tool==='file').length
  const local=people.filter(x=>x.tool&&x.tool!=='file').length
  const parallel=Math.min(local,plan.concurrency)
  need(parallel<=host.max,'本机可同时开发的席位上限为 '+host.max+'，请降低 concurrency 再核表')
  queuesFor(plan,[])
  const extra={}
  if(plan.cpu){
    const {tool,judge}=plan.cpu
    need([tool,judge].every(n=>Number.isSafeInteger(n)&&n>0&&n<=4500)
      &&parallel*(tool+judge)<=10000,'本机处理器上限设置有误')
    extra.toolRate=tool
    extra.judgeRate=judge
  }
  return {policy:'even-jobs-1',...host,...extra,parallel,local,remote,practiceWorkers:1,
    recalls:plan.recalls,idleMinutes:plan.idleMinutes}
}
export function resourceText(b){
  return '本机自动席最多同时 '+b.parallel+' 席，每席编程工具限整机 '+((b.toolRate??b.rate)/100).toFixed(2)+
    '%，裁判限整机 '+((b.judgeRate??b.rate)/100).toFixed(2)+
    '%，练习串行且不限总局数。每轮最多叫回 '+b.recalls+' 次，静默 '+b.idleMinutes+
    ' 分钟后尝试恢复。异地 '+b.remote+' 席仅核对签名和裁判计时。'
}
// The append-only call/exit log is authoritative. A partial trace, an actual
// answer or even one attempted tool prevents a network exemption.
export function gatewayAccounting(rows,phase,attempts){
  const excluded=new Set(),seen=new Set()
  let current
  for(const r of rows){
    if(r.phase!==phase)continue
    if(r.type==='call'){
      const a=r.attempt
      current=null
      if(!Number.isSafeInteger(a)||a<1||a>attempts)continue
      if(seen.has(a)){excluded.delete(a);continue}
      seen.add(a)
      current={a,active:false}
    }else if(current&&r.type==='exit'){
      if(!current.active&&r.result==='网关拒绝请求')excluded.add(current.a)
      current=null
    }else if(current&&['tool-begin','tool','message','request'].includes(r.type)){
      current.active=true
    }
  }
  return {charged:attempts-excluded.size,refused:[...excluded]}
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
      const refused=seat[phase+'GatewayMisses']??[]
      const duration=r.began&&Number.isFinite(r.closed)?Math.round((Math.min(r.closed,r.deadline)-r.began)/1000):'—'
      const label=phase==='first'?'上半场':'下半场'
      lines.push('| '+[id,label,external?'异地':'自动',duration,r.used??'—',external?'—':Math.max(0,calls-refused.length-(seat[phase+'ServiceRecoveries']??[]).filter(a=>!refused.includes(a)).length-1),
        external?'—':faults.length,r.carry?'是':'否'].join(' | ')+' |')
      if(seat[phase+'CompensationMs'])notices.push('- '+id+' 席 '+label+' · 故障补时 '+(seat[phase+'CompensationMs']/1000).toFixed(3)+' 秒，原开钟时刻保留。')
      if(refused.length)notices.push('- '+id+' 席 '+label+' · 第 '+refused.join('、')+' 次请求被网关拒绝，无回答和工具调用，未计入叫回。')
      for(const fault of faults)notices.push('- '+id+' 席 '+label+' · '+new Date(fault.at).toISOString()+' · '+fault.kind)
    }
  }
  return [...lines,'','## 需核对的运行事件','',...(notices.length?notices:['未记录到自动席异常。']),''].join('\n')
}

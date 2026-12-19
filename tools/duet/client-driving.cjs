// Included in the same signed client as start, check and practice. Keep the
// short response readable in terminals and bounded for tool-only clients.
function printDriving(r){
  const value=x=>x===null?'—':String(x)
  const pct=x=>Math.round(1000*x)/10+'%'
  console.log('驾驶自测 · '+r.kit.jet+' · '+r.sha256.slice(0,12)+' · 仅观察，不打分，不交卷')
  console.log('同一方位，改变滚转角。以下是首条操作，pointer 两列用弧度，其他模式为无单位输入。')
  for(const {target,probes} of r.poses){
    console.log('  参考方向 right '+target.right+'　up '+target.up)
    for(const p of probes)console.log('    '+String(p.bankDeg+'°').padStart(5)+'　'+p.mode+
      '　right '+p.right+'　up '+p.up+(p.bankKey?'　bankKey '+p.bankKey:'')+(p.rudder?'　rudder '+p.rudder:''))
  }
  const ref=r.reference
  console.log('固定输入校准 · 145 米/秒时，襟翼仅请求 0.1 秒后省略，0.6 秒时展开 '+
    pct(ref.pulse145.at(-1).flapPosition)+'，持续请求则展开 '+pct(ref.hold145.at(-1).flapPosition)+
    '。245 米/秒时持续请求展开 '+pct(ref.hold245.at(-1).flapPosition)+'。')
  console.log('本稿试飞 · 角度是机头与参考机方向的三维夹角，仅在目视时测量。')
  for(const row of r.flights){
    const p=row.flaps
    const pass=!Object.hasOwn(row,'exitSec')?'':row.exitSec===null?'　未记录到分开':
      '　第 '+row.exitSec+' 秒分开，'+(row.backSec===null?'余下时间未观测到偏角 ≤ 20°':row.backSec+' 秒后偏角 ≤ 20°')
    console.log('  '+row.name+'　初始 / 最小 / 结束 '+[row.startDeg,row.bestDeg,row.endDeg].map(value).join(' / ')+
      '°　最大俯仰绝对值 '+row.maxPitchDeg+'°　襟翼峰值 '+pct(p.peak)+'（单步请求段 '+p.singles+'/'+p.runs+'）'+
      pass+(row.end==='duration'?'':'　'+row.end))
  }
  for(const note of r.observations)console.log('  核对 · '+note.message)
  console.log('以上不判定操控对错。自测期间计时继续。实际飞行、程序合规与交卷状态请分别看 practice、check、status。')
  console.log('报告 '+r.path+(r.traces?'　逐步记录见同目录下六个场景文件。':'　加 --trace 可保存逐步记录。'))
}

async function driveTest(flags){
  const before=(await net('status')).status
  required(before.allowed&&before.began!==null&&!before.closed&&before.seconds>0,'驾驶自测只在本轮领包后、封卷或截止前可用。')
  const file=pilot(flags.file??'entrant.pilot.js')
  const {data,status:s}=await net('selftest',{file,trace:!!flags.trace})
  const state={phase:s.phase,seconds:s.seconds,closed:s.closed}
  if(!data.valid){
    process.exitCode=2
    show({...data,...state})
    return
  }
  const {series,...summary}=data
  required(summary.sha256===sha(file)&&summary.format==='duet-flight-1','驾驶自测版本或文件不一致')
  const folder='selftest/'+s.phase+'-'+summary.sha256
  const path=folder+'/report.json'
  const traces=series?{}:undefined
  if(series)for(const {id} of summary.flights){
    required(/^[a-zA-Z]+$/.test(id)&&Array.isArray(series[id]),'试飞记录无效')
    traces[id]=folder+'/'+id+'.json'
    write(traces[id],JSON.stringify(series[id]))
  }
  const report={...summary,path,traces}
  write(path,JSON.stringify(report,null,2))
  if(flags.json)show({...report,...state})
  else{
    printDriving(report)
    status(s)
  }
}

import {alerts,observations,pct,sum,table} from './stats.mjs'
import {aces,probes} from './matches.mjs'

const line=values=>console.log(values.join('\t'))
export function printTable(rows){
  line(['选手','对手','局','胜','平','负','胜%','95%区间','到时','到时胜','末30静','静胜','零伤胜','坠地','敌坠','接触','撞终','均秒','承伤','造成'])
  for(const r of rows){
    line([r.id,r.rival,r.n,r.win,r.draw,r.loss,pct(r.rate),r.ci.map(pct).join('–'),
      r.timeout,r.late,r.quiet,r.stale,r.passive,r.crash,r.otherCrash,r.contact,r.collision,
      ...[r.seconds,r.taken,r.dealt].map(x=>x.toFixed(1))])
  }
}

function identification(title,result,ids,detail=false){
  console.log('\n'+title+'　训练 '+result.train+'，留出 '+result.test+'，特征 '+result.keys.length)
  for(const {k,correct,total} of result.curves)console.log(k+' 场：'+correct+'/'+total+' = '+pct(correct/total)+'%')
  if(!detail)return
  console.log('固定同一对手和座次，再换开局')
  for(const {k,correct,total} of result.fixed)console.log(k+' 场：'+correct+'/'+total+' = '+pct(correct/total)+'%')
  console.log('单场混淆矩阵（行是真值，列是预测）和多场认对数')
  line(['飞行员',...ids,'对/3场','对/5场'])
  for(const [i,id] of ids.entries()){
    line([id,...result.curves[0].matrix[i],...result.curves.slice(1).map(c=>c.matrix[i][i])])
  }
}

function behavior(samples,ids){
  console.log('\n飞行特征（先逐局取均值，再按局等权）')
  line(['选手','局','海拔','离地','速度','间距','转向°/秒','滚转°/秒','发/秒','枚/秒','襟翼%','加力%','低于150m%','高于4100m%'])
  for(const id of ids){
    const rows=samples.filter(r=>r.id===id).map(r=>r.features)
    const avg=k=>sum(rows,k)/rows.length
    line([id,rows.length,...['height','clearance','speed','range'].map(k=>avg(k).toFixed(0)),
      ...['turn','roll'].map(k=>(avg(k)*180/Math.PI).toFixed(1)),avg('shots').toFixed(2),avg('launch').toFixed(4),
      ...['flaps','boost','low','high'].map(k=>pct(avg(k)))])
  }
  console.log('\n分图复查（三档合并）')
  line(['探针','图','局','胜','平','到时','末30静','坠地','接触','低于150m%','高于4100m%'])
  for(const id of probes){
    for(const [map,rows] of Map.groupBy(samples.filter(r=>r.id===id),r=>r.map)){
      const features=rows.map(r=>r.features)
      line([id,map,rows.length,...['win','draw','timeout','quiet','crash','contact'].map(k=>sum(rows,k)),
        ...['low','high'].map(k=>pct(sum(features,k)/rows.length))])
    }
  }
}

export function report({rows,kit,ids,rounds,offset,ref,direct}){
  console.log(JSON.stringify({matches:rows.length,kit,rounds,offset,ref}))
  if(direct)return printTable(table(observations(rows,aces),ids,aces))
  const samples=observations(rows)
  const stats=table(samples,ids)
  printTable(stats)
  const {base,flags}=alerts(stats)
  console.log('\n警报阈值：对 hunter 胜率 ≥ 游隼自战 '+pct(base)+'% 减 10 个百分点；任一末30秒无机况变化或零直接伤害的到时胜；另列末30秒无变化 ≥25% 的节奏提示。')
  console.log(flags.join('\n')||'未触发')
  for(const r of samples.filter(x=>probes.includes(x.id)&&(x.stale||x.passive))){
    line(['复查',r.map,r.seed,r.seat===0?'蓝':'红',r.id,r.rival,'造成',r.dealt,'承伤',r.taken])
  }
  behavior(samples,ids)
}

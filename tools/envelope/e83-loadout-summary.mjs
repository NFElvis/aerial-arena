// node tools/envelope/e83-loadout-summary.mjs .cache/e83-loadouts.json
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const method='胜计 1、平计 0.5。伤差为每局造成减承受的武器实扣。相同种子换边及重复对手合为一组。假设种子组独立、组均值近似正态，使用聚类标准误和 t 分布的近似 95% 区间。单组或组间无差异时用有界变量的 Hoeffding 保守区间。固定场景，仅供筛查，未校正多重比较。'
const sum=(items,f)=>items.reduce((v,x)=>v+f(x),0)
const groups=(items,f)=>Object.entries(Object.groupBy(items,f))
// Cluster sandwich with G/(G-1) correction. Each group contributes one
// residual sum, so repeating both seats never doubles the precision.
function estimate(rows,clusters,f,lo,hi){
  const n=rows.length,k=clusters.length,mean=sum(rows,f)/n
  const residual=sum(clusters,c=>sum(c,x=>f(x)-mean)**2)
  const t=k>30?2.05:k>20?2.09:k>11?2.21:[0,0,12.71,4.31,3.19,2.78,2.58,2.45,2.37,2.31,2.27,2.23][k]
  const bounded=k<2||residual<1e-16
  const half=bounded?(hi-lo)*Math.sqrt(Math.log(40)*sum(clusters,c=>c.length**2)/2)/n:
    t*Math.sqrt(k/(k-1)*residual)/n
  return {mean,ci95:[Math.max(lo,mean-half),Math.min(hi,mean+half)],bounded}
}
function stats(rows,kit){
  const n=rows.length,count=f=>rows.filter(f).length,avg=f=>sum(rows,f)/n
  const clusters=Object.values(Object.groupBy(rows,r=>r.seed))
  const score=estimate(rows,clusters,r=>r.points,0,1)
  const diff=estimate(rows,clusters,r=>r.side.damage-r.side.received,-100,100)
  const byWeapon={},firstLaunch={}
  for(const {side:s} of rows){
    const first=s.firstLaunch??'none'
    firstLaunch[first]=(firstLaunch[first]??0)+1
    for(const [id,w] of Object.entries(s.weapons))byWeapon[id]=(byWeapon[id]??0)+w.damage/n
  }
  const main=byWeapon[kit.gun]??0,pod=byWeapon.pod??0
  const missile=sum(Object.entries(byWeapon),([id,d])=>id===kit.gun||id==='pod'?0:d)
  return {kit,games:n,clusters:clusters.length,wins:count(x=>x.points===1),draws:count(x=>x.points===.5),
    losses:count(x=>x.points===0),timeouts:count(x=>x.game.terminal==='timeout'),seconds:avg(x=>x.game.seconds),
    score:score.mean,score95:score.ci95,damageDiff:diff.mean,damageDiff95:diff.ci95,
    bounded:{score:score.bounded,damageDiff:diff.bounded},damage:avg(x=>x.side.damage),received:avg(x=>x.side.received),
    main,pod,missile,byWeapon,flares:avg(x=>x.side.flares),boostSec:avg(x=>x.side.boostSec),
    firstLaunch,switchBeforeLaunch:count(x=>x.side.firstSwitch),
    changedFirst:count(({side:s})=>s.firstLaunch&&s.firstLaunch!==s.initial)}
}
export function summarizeKits(doc){
  const sets={}
  for(const [set,rows] of groups(doc.rows,r=>r.set)){
    const samples=[]
    for(const {games,pair,seed} of rows){
      assert.ok(games.length===2&&games[0].swap===0&&games[1].swap===1&&Number.isSafeInteger(seed),'需要完整的同种子换边记录')
      for(const game of games)for(const i of [0,1]){
        // sides and winner already follow the original pair, even after the swap.
        samples.push({id:pair[i],i,pair,seed,game,side:game.sides[i],points:game.winner===2?.5:+(game.winner===i)})
      }
    }
    const configs=Object.fromEntries(groups(samples,x=>x.id).map(([id,a])=>[id,stats(a,doc.kits[set][id])]))
    const pairs=groups(samples.filter(x=>!x.i),x=>x.pair.join('/')).map(([,a])=>
      ({pair:a[0].pair,...stats(a,doc.kits[set][a[0].id])}))
    sets[set]={configs,pairs}
  }
  return {method,sets}
}

const mark={standard:'M',swift:'S',horizon:'L',nova:'N',twin:'D',comet:'R',pod:'P',none:'无'}
const fmt=n=>n.toFixed(1)
const range=(mean,bounds,mult=1)=>fmt(mean*mult)+' ['+bounds.map(x=>fmt(x*mult)).join(', ')+']'
function print({method,sets}){
  console.log(method)
  console.log('M 青隼  S 雨燕  L 长空  N 碎云  D 叠羽  R 岩鹰  P 双岚。首发列为预选 → 实发局数。')
  for(const [set,{configs,pairs}] of Object.entries(sets)){
    console.log('\n['+set+'] 配置与主炮\t胜/局 平 超时\t伤差\t主炮/吊舱/导弹每局\t挂载贡献\t诱饵次/加力秒每局\t首发')
    for(const [id,s] of Object.entries(configs)){
      const first=Object.entries(s.firstLaunch).map(([k,v])=>mark[k]+v).join(' ')
      const stores=Object.entries(s.byWeapon).filter(([k,v])=>mark[k]&&v>0).sort((a,b)=>b[1]-a[1])
        .map(([k,v])=>mark[k]+fmt(v)).join(' ')
      console.log([id+' '+(id===s.kit.gun?'':s.kit.gun+' ')+s.kit.pack,s.wins+'/'+s.games+' '+s.draws+' '+s.timeouts,fmt(s.damageDiff),
        [s.main,s.pod,s.missile].map(fmt).join('/'),stores||'—',fmt(s.flares)+'/'+fmt(s.boostSec),(mark[s.kit.missile]??'无')+' → '+first].join('\t'))
    }
    console.log('前者 / 对手\t种子组\t胜/局 平 超时\t得分率% [95%]\t场均伤差 [95%]')
    for(const s of pairs)console.log([s.pair.join('/'),s.clusters,s.wins+'/'+s.games+' '+s.draws+' '+s.timeouts,
      range(s.score,s.score95,100),range(s.damageDiff,s.damageDiff95)].join('\t'))
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  assert.ok(process.argv[2],'需提供 e83-loadouts JSON 文件路径，可用 - 读取标准输入')
  print(summarizeKits(JSON.parse(readFileSync(process.argv[2]==='-'?0:process.argv[2],'utf8'))))
}

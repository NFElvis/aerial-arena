// node tools/envelope/e84-report.mjs --data docs/reports/e84 --out .cache/review84-archive
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {basename,join} from 'node:path'
import {parseArgs} from 'node:util'
import assert from 'node:assert/strict'
import {summarizeKits} from './e83-loadout-summary.mjs'

const {values:v}=parseArgs({options:{
  out:{type:'string',default:'.cache/review84'},
  data:{type:'string',default:'.cache'},
  baseline:{type:'string'},
  before:{type:'string'},
  brain:{type:'string'},
  after:{type:'string'},
  tag:{type:'string',default:'release'},
  fresh:{type:'string'}
}})
// Archived results must be readable without mixing in a local test run.
const baselineDir=v.baseline??v.data
v.before??=join(baselineDir,'kit83-final.json')
v.brain??=join(baselineDir,'k84-brain.json')
v.after??=join(v.data,'k84-final.json')
v.fresh??=join(v.data,'k84-guns-fresh.json')
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const [old,brain,current]=[v.before,v.brain,v.after].map(read)
const rounds=new Set(current.rows.map(r=>r.draw))
const baseline={...old,rows:old.rows.filter(r=>rounds.has(r.draw))}
const fresh=existsSync(v.fresh)?read(v.fresh):null
const player=(what,tag)=>read(join(tag==='before'?baselineDir:v.data,'e84-'+what+'-'+tag+'.json'))
const [prior,next]=['before',v.tag].map(tag=>player('trigger',tag))
const [rails,test]=['before',v.tag].map(tag=>player('stores',tag))
const key=r=>[r.set,...r.pair,r.jet,r.map,r.level,r.seed,r.lane,r.draw].join('/')
const same=rows=>rows.map(key).sort()
assert.deepEqual(same(baseline.rows),same(current.rows),'新旧对局未配对')
assert.ok(current.rows.length>0)
const covered=new Set(same(current.rows))
assert.equal(covered.size,current.rows.length)
assert.ok(brain.rows.every(r=>covered.has(key(r))))
const known=new Set(old.rows.map(r=>r.seed))
if(fresh)assert.ok(fresh.rows.every(r=>!known.has(r.seed)&&r.set==='guns'),'新开局与先前样本重叠或不是纯炮')
assert.deepEqual(rails.distances,test.distances)
assert.equal(prior.hz,next.hz)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function summarize(doc){
  const {sets}=summarizeKits(doc)
  // The E8.3 results block covers both draws. Recalculate every denominator
  // from matched games, keeping the original pair order after swapping seats.
  for(const r of doc.rows)for(const g of r.games)for(const [i,side] of g.sides.entries()){
    const item=sets[r.set].configs[r.pair[i]]
    assert.deepEqual(item.kit,current.kits[r.set][r.pair[i]])
    for(const [id,w] of Object.entries(side.weapons)){
      const count=(item.usage??={})[id]??={hits:0,fired:0}
      count.fired+=w.fired;count.hits+=w.hits
    }
  }
  return sets
}
const [b,m,a]=[baseline,brain,current].map(summarize)
const subset=new Set(same(brain.rows))
assert.equal(subset.size,brain.rows.length)
const [beforeSubset,afterSubset]=[baseline,current].map(doc=>summarize({...doc,rows:doc.rows.filter(r=>subset.has(key(r)))}))
const extra=fresh?summarize(fresh).guns:null
const guns=['classic','stream','heavy','laser']
const names={classic:'猎隼',stream:'流光',heavy:'雷鸣',laser:'星弦',balanced:'均衡',dogfight:'缠斗',twin:'双发',nova:'擦击',cruise:'远巡',gun:'炮战',endurance:'长航',cup:'首届 H 席',empty:'两格留空',MM:'青隼 × 2',SS:'雨燕 × 2',LL:'长空 × 2',NN:'碎云 × 2',DD:'叠羽 × 1 组',RR:'岩鹰 × 1',PP:'双岚 × 1 对',BB:'加力舱 × 2',FF:'诱饵舱 × 2'}
const missiles={standard:'青隼',swift:'雨燕',horizon:'长空',nova:'碎云',twin:'叠羽',comet:'岩鹰',none:'无'}
const one=x=>Number(x).toFixed(1)
const pct=x=>one(x*100)+'%'
const win=s=>s.wins/s.games
const rate=s=>s?pct(win(s)):'—'
const small=x=>'<small>'+x+'</small>'
const bold=x=>'<strong>'+x+'</strong>'
const diff=x=>'<span class="'+(x>0?'up':x<0?'down':'dim')+'">'+(x>0?'+':'')+one(x)+'</span>'
const change=(x,y)=>x===y?String(y):'<span class="dim">'+x+' → </span>'+bold(y)
const bar=x=>'<span class="bar"><i><em style="width:'+pct(x)+'"></em></i>'+bold(pct(x))+'</span>'
const table=(heads,rows)=>'<div class="scroll" tabindex="0"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const section=(title,caption,html)=>'<section><h2>'+title+'</h2><p>'+caption+'</p>'+html+'</section>'
const note=body=>'<aside>'+body+'</aside>'
const tabs=items=>'<div class="switcher"><nav>'+items.map(([label],i)=>'<button aria-pressed="'+!i+'">'+label+'</button>').join('')+'</nav>'+items.map(([,body],i)=>'<div class="panel"'+(i?' hidden':'')+'>'+body+'</div>').join('')+'</div>'
const wdl=x=>x.wins+' / '+x.draws+' / '+x.losses
const range=t=>{const rates=Object.values(t.configs).map(win);return one(100*(Math.max(...rates)-Math.min(...rates)))}
const count=doc=>doc.rows.length*2
const tiles=[
  ['同开局换边对局',count(current)+' 局','E8.3 与 E8.4 各一轮'],
  ['仅改内置飞行员',count(brain)+' 局','取自同一批开局'],
  ['纯炮最高与最低胜率差',range(a.guns)+' <sup>百分点</sup>','E8.3 为 '+range(b.guns)+' 个百分点'],
  ['固定扳机测试',[next.aim,next.windows,next.crossing,next.repress,next.cycles].flat().length+' 组','另有 '+test.rows.length+' 组导弹试射']
].map(([title,value,caption])=>'<article>'+small(title)+'<b>'+value+'</b>'+small(caption)+'</article>').join('')
function accuracy(item,id){
  const u=item?.usage?.[id]
  return u?.fired?pct(u.hits/u.fired):'—'
}
const compared=(set,id)=>({x:b[set].configs[id],y:a[set].configs[id]})
const metricNote='胜率按胜场除以出场数计算，平局只计入分母。增减单位为百分点。箭头左侧为 E8.3，右侧为 E8.4。'
function gear(set,title,caption){
  const main=['guns','armed'].includes(set)
  const ids=Object.keys(a[set].configs).filter(id=>main||id!==(set==='missiles'?'MM':'balanced'))
  const label=id=>set==='recipes'&&id==='heavy'?'重载':names[id]
  const rows=ids.map(id=>{
    const {x,y}=compared(set,id)
    return [bold(label(id))+small('<code>'+esc(y.kit.pack)+'</code>'),rate(x),bar(win(y)),diff((win(y)-win(x))*100),
      wdl(y),diff(y.damageDiff),y.timeouts+' / '+y.games]
  })
  const weapons=ids.map(id=>{
    const {x,y}=compared(set,id)
    const wp=set==='missiles'?y.kit.missile:y.kit.gun
    const w=y.usage?.[wp]
    return [bold(label(id)),accuracy(x,wp),bold(accuracy(y,wp)),
      (w?.hits??0)+' / '+(w?.fired??0),change(one(x.main),one(y.main)),change(one(x.pod),one(y.pod)),change(one(x.missile),one(y.missile))]
  })
  let html=section(title,caption,table(['配置','E8.3','E8.4 胜率','增减','胜 / 平 / 负','场均伤差','超时 / 局'],rows))
  html+=section('命中与伤害来源',(set==='missiles'?'命中率按该型号逐枚计，含近炸。':'命中率仅统计主炮，星弦按接触帧除以出光帧计算。')+' 右侧为场均实扣，箭头表示从 E8.3 到 E8.4 的变化。',
    table(['配置','E8.3','E8.4','命中 / 发出','主炮伤害','双岚伤害','导弹伤害'],weapons))
  if(main){
    html+=section('两两对阵','以左侧武器为统计方。得分率将平局折半，按开局种子合并换边样本后估算参考区间。',table(
      ['前者 对 后者','E8.3 胜率','E8.4 胜率','胜 / 平 / 负','得分率 95% 参考区间'],a[set].pairs.map(y=>{
        const x=b[set].pairs.find(r=>r.pair.join()===y.pair.join())
        return [y.pair.map(label).join(' 对 '),rate(x),bar(win(y)),wdl(y),y.score95.map(pct).join(' – ')]
      })))
  }else if(set!=='missiles'){
    html+=section('实战挂载使用','首发分布按实际离架统计。双岚按单发炮弹计，主炮与吊舱分开计算。',table(
      ['配置','首发弹种与局数','双岚命中率','诱饵 / 局','加力秒数 / 局'],ids.map(id=>{
        const {x,y}=compared(set,id)
        return [label(id),Object.entries(y.firstLaunch).map(([k,n])=>missiles[k]+' '+n).join(' · '),
          change(accuracy(x,'pod'),accuracy(y,'pod')),one(y.flares),one(y.boostSec)]
      })))
  }
  return html
}
function firing(){
  const heads=['主武器','0.1 秒','0.3 秒','0.5 秒','0.7 秒','0.75 秒','1 秒']
  const byGun=(doc,g,linked,t,d=300)=>doc.windows.find(r=>r.gun===g&&r.linked===linked&&r.distance===d&&r.windows[0][1]===t)
  const delta=fn=>change(fn(prior),fn(next))
  const rows=linked=>guns.map(g=>[bold(names[g]),...[6,18,30,42,45,60].map(t=>delta(doc=>byGun(doc,g,linked,t).damage))])
  let html=section('短窗口 · 300 米尾追','扳机按住指定时长，计入松手后才飞到的弹丸。数字为目标实际扣血。',tabs([
    ['主武器单开',table(heads,rows(false))],['双岚联动',table(heads,rows(true))]]))
  html+=section('700 米尾追 · 先出膛，后命中','主武器单开 1 秒。第一帧扣扳机，60 帧为 1 秒。星弦的第二帧是持续出光。',table(
    ['主武器','首发帧','第二发帧','首次命中帧','首扣血帧','松手时伤害','最终伤害'],
    guns.map(g=>[bold(names[g]),...['first','second','firstMainHit','firstDamage','atRelease','damage'].map(k=>delta(d=>byGun(d,g,false,60,700)[k]??'—'))])))
  html+=section('横穿与瞄准偏移','按主武器弹速预判，星弦直瞄。仅开火 0.30 秒，偏移为上下左右各 0.2° 的四次均值，未计正中样本。',tabs(
    [300,700].flatMap(distance=>[0,30].map(cross=>[distance+' 米 · '+(cross?'横穿':'尾追'),table(
      ['主武器','提前量（米）','正中单开','偏移单开','正中联动','偏移联动'],guns.map(g=>{
        const get=(d,on)=>d.summary.find(r=>r.gun===g&&r.distance===distance&&r.cross===cross&&r.linked===on)
        return [names[g],delta(d=>one(get(d,false).leadM)),...[false,true].flatMap(on=>['center','offsetMean'].map(k=>delta(d=>get(d,on)[k])))]
      }))]))))
  html+=section('700 米横穿 · 瞄准点与时机','联动双岚持续开火 0.30 秒。每格为左右两个方向的平均扣血。早晚 50 毫秒按横向位移模拟。',table(
    ['主武器','直瞄机身','按主武器提前','按双岚提前','主武器早 50 毫秒','主武器晚 50 毫秒'],guns.map(g=>{
      const measure=(aim,early=0)=>delta(doc=>{
        const rows=doc.crossing.filter(r=>r.aim===aim&&r.early===early&&r.gun===g)
        assert.equal(rows.length,2)
        return one((rows[0].damage+rows[1].damage)/2)
      })
      return [names[g],measure('direct'),measure('main'),measure('pod'),measure('main',3),measure('main',-3)]
    })))
  html+=section('雷鸣与双岚 · 再次扣动扳机','300 米同速尾追，连续两次短按，每次 3 帧。间隔从第一次按下时算起。横线表示第二次短按期间没有发射。',table(
    ['两次按下间隔','第二发出膛帧','双岚次轮首帧','两次合计扣血'],next.repress.filter(r=>r.gun==='heavy').map(r=>{
      const old=prior.repress.find(x=>x.gun==='heavy'&&x.gap===r.gap)
      return [(r.gap/next.hz).toFixed(2)+' 秒',...['secondMain','secondPair','damage'].map(k=>change(old[k]??'—',r[k]??'—'))]
    })))
  html+=section('连续开火与散热','偏离目标以免提前击毁。双岚独立装填。星弦按出光帧数计，其余按弹数计。',tabs(
    ['hold','burst'].map(pattern=>[pattern==='hold'?'持续按住 12 秒':'打半秒，停半秒',table(
      ['主武器','主炮发出','双岚发出','首次过热帧','恢复开火帧','首次换弹帧'],guns.map(g=>[names[g],...['main','pod','hot','again','reload'].map(k=>delta(d=>d.timing.find(r=>r.gun===g&&r.pattern===pattern)[k]??'—'))]))])))
  return html
}
function field(){
  return section('六型导弹 · 固定场景','每项测试覆盖尾追、近迎头和横穿，纵距 '+test.distances.join(' / ')+' 米。叠羽每组两枚。无伤包括本就脱靶的情况。',tabs(
    [['straight','平飞'],['turn','提示后转向'],['flare','转向并投诱饵']].map(([mode,label])=>[label,table(
      ['型号','命中 / 发射','近炸数','无伤 / 波次','每波伤害','平均脱离威胁（秒）'],Object.keys(test.results).map(k=>{
        const delta=f=>change(f(rails.results[k][mode]),f(test.results[k][mode]))
        return [bold(missiles[k]),delta(r=>r.hits+' / '+r.fired),delta(r=>r.splash),delta(r=>r.evaded+' / '+r.salvos),
          delta(r=>one(r.damage/r.salvos)),delta(r=>r.meanClear.toFixed(2))]
      }))])))+note('同型隼影，第 '+(test.lock+1)+' 帧离架。转向组按首次变向提示持续右转，诱饵组再按首次诱饵提示投放一次。脱离威胁指全组命中、飞过或消失。固定场景不能代表实战命中率。')
}
const stages=note('只取驾驶策略试验覆盖的 '+count(brain)+' 局，三列完全配对。中间列仅更新驾驶，E8.4 加入装备调校并继续微调选弹时机。后两列差异不能全部归因于武器数值。')+
  Object.entries(m).map(([set,group])=>{
    const configs=Object.keys(group.configs).filter(id=>id!=='balanced'&&!(set==='missiles'&&id==='MM'))
    return section(({guns:'纯炮',armed:'均衡挂载',modules:'两格挂载',recipes:'整套配装',missiles:'单类导弹'})[set],
      (set==='missiles'?'命中率按单类导弹计。':'命中率按主武器计。'),table(
      ['配置','出场','E8.3 胜率','只改驾驶','E8.4 胜率','原命中率','只改驾驶','新命中率'],configs.map(id=>{
        const items=[beforeSubset,m,afterSubset].map(t=>t[set].configs[id]),s=items[1]
        assert.ok(items.every(x=>x.games===s.games))
        const weapon=set==='missiles'?s.kit.missile:s.kit.gun
        return [set==='recipes'&&id==='heavy'?'重载':names[id],s.games,...items.map(rate),...items.map(x=>accuracy(x,weapon))]
      })))
  }).join('')
const freshPanel=extra?section('纯炮新开局 · '+count(fresh)+' 局','独立换用 '+new Set(fresh.rows.map(r=>r.seed)).size+' 组开局种子，未并入主样本。',table(
  ['武器','原开局胜率','新开局胜率','胜 / 平 / 负','新开局命中率','场均实扣'],guns.map(g=>{
    const s=extra.configs[g]
    return [names[g],rate(a.guns.configs[g]),bar(win(s)),wdl(s),accuracy(s,g),one(s.damage)]
  }))):''
const content=tabs([
  ['主武器',tabs([['纯炮',gear('guns','四款主武器对决','双方同带两具诱饵舱和两具加力舱，无导弹或双岚。每款与其余三款交手。')],
    ['均衡挂载',gear('armed','主武器与均衡挂载','双方均带 MMMMSSLB。导弹造成的击毁计入胜场。')],
    ...(extra?[['新开局复核 · '+count(fresh)+' 局',freshPanel]]:[])])],
  ['玩家扳机',note('固定玩家输入，关闭机炮辅助。双方隼影均以 215 米/秒平飞，挂载相同。仅在开局设置瞄准位置，此后不追踪、不修正。此项衡量开火机会，不能推算真人胜率。')+firing()],
  ['两格挂载',gear('modules','固定六格，替换最后两格','双方用猎隼，测试方固定两枚青隼、两枚雨燕、两枚长空，对手固定均衡配装。')],
  ['单类导弹',gear('missiles','单一弹种对青隼','双方用猎隼，均带两具诱饵舱和两具加力舱。对手带两枚青隼。')],
  ['导弹试射',field()],
  ['只改驾驶',stages],
  ['整套配装',gear('recipes','整套配装对均衡','双方主炮均用流光，对手为均衡挂载。首届 H 席仅沿用挂载组合。')],
  ['测试方法',section('同机、同图、换边','每组使用相同机体、地图、内置飞行员档位和开局种子，两种配置互换蓝红方。E8.3 和 E8.4 均取 '+rounds.size+' 轮、共 '+knownInitial()+' 个开局。每个组合换边后计为两局。',
    '<p>'+metricNote+' 场均伤差为每局武器实扣减去所受武器伤害。超时指打满 '+current.limit/current.hz+' 秒，可能仍有胜负。每种武器的命中率由合计命中数除以合计发出数计算。</p>'+
    note('得分率区间按种子聚类，平局折半。同一开局的两次换边不能看作完全独立。样本有限，区间未做多重比较校正。')+
    '<h2>数据文件</h2><p>'+[v.before,v.brain,v.after,fresh&&v.fresh,...['trigger','stores'].flatMap(k=>['before',v.tag].map(t=>'e84-'+k+'-'+t+'.json'))].filter(Boolean).map(p=>'<code>'+esc(basename(p))+'</code>').join('　')+'</p>')]
])
function knownInitial(){return new Set(baseline.rows.map(r=>r.seed)).size}
const html=readFileSync(new URL('./e84-report.html',import.meta.url),'utf8')
  .replace('<!--tiles-->',()=>tiles).replace('<!--content-->',()=>content).replace('<!--note-->',()=>metricNote)
mkdirSync(v.out,{recursive:true})
const file=join(v.out,'火力与配装实测.html')
writeFileSync(file,html)
console.log(file,count(current),count(brain),fresh?count(fresh):0)

// Assemble the local debrief strictly from measured, same-seed pairs.
// node tools/raid/report12.mjs <data-paths.json> <new-output-directory>
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const read=p=>readFileSync(p,'utf8')
const json=p=>JSON.parse(read(p))
const [manifest,out]=process.argv.slice(2)
const f=json(manifest)
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const version=digest(f.engine),pilot='ce7631fb0b508242e0e83f1a03070f10ba417ef70fb57c60d5c6d94d8782aa49'
const round=(n,d=1)=>Math.round((n+Number.EPSILON*Math.max(1,Math.abs(n)))*10**d)/10**d
const med=(a,fn)=>{const b=a.map(fn).sort((x,y)=>x-y);return (b[b.length>>1]+b[(b.length-1)>>1])/2}
const count=(a,fn)=>a.filter(fn).length
const win=r=>r.winner==='team',draw=r=>r.winner==='draw'
const time=a=>round(med(a,r=>r.ticks)/60)
const verdict=x=>({boss:'余烬',team:'风切',draw:'平局'})[x.winner]
const shaOK=x=>assert.equal(x.engineSha256,version)
function survey(path,old=false){
  const r=json(path)
  if(!old)shaOK(r)
  assert.equal(r.config.rules,old?'R11':'R12')
  assert.ok(r.rows.length&&r.rows.every((x,i)=>x.seed===r.config.seed+i&&verdict(x)&&x.ticks>0))
  return r
}
const conditions=a=>({...a,rules:undefined})
const identical=(a,b)=>{
  assert.deepEqual(conditions(a.config),conditions(b.config))
  assert.deepEqual(a.rows.map(x=>x.seed),b.rows.map(x=>x.seed))
}
const keyfile=(path,n)=>json(join(path,'chase-'+n+'.json'))
const pairRows=[],groups=[],keys=[]
for(const [key,title] of [['wind','极限 · 风切双机'],['pair','极限 · 星弦双机'],['team','极限 · 通用双机'],['heavy','极限 · 协同双机'],['fleet','极限 · 通用三机'],['solo','普通 · 内置单机'],['normal','普通 · 内置双机'],['trio','普通 · 内置三机']]){
  const [old,now]=['normal','solo','trio'].includes(key)?f.normal:f.hard
  const a=survey(join(old,key+'.json'),true),b=survey(join(now,key+'.json'))
  identical(a,b)
  assert.deepEqual(a.pilots,b.pilots)
  groups.push([title,a.rows.length,count(a.rows,win),count(b.rows,win),time(a.rows),time(b.rows),count(b.rows,x=>x.ticks===b.config.limit)])
}
for(const [tag,title] of [['pressure-wind','风切 · 受照回锋'],['entry-wind','风切 · 首次斜掠'],['close-team','通用双机 · 首次回锋']]){
  const lab=json(join(f.hard[1],tag+'.json'));shaOK(lab)
  if(tag.includes('wind'))assert.equal(lab.pilot,pilot)
  const n=lab.rows.length
  assert.ok(n>0&&lab.rows.every(x=>x.go.pre===x.wait.pre&&x.go.pre))
  for(const [key,label] of [['incoming','余烬平均自损'],['outgoing','余烬平均输出'],['hit','余烬命中对手的局数']]){
    const values=['go','wait'].map(mode=>key==='hit'?count(lab.rows,r=>r[mode].outgoing>0):
      round(lab.rows.reduce((sum,r)=>sum+r[mode][key],0)/n,2))
    pairRows.push([title,n,...values,label])
  }
}
for(const [key,title] of [['rail','普通 · 单机'],['duo','普通 · 双机'],['railH','极限 · 双机']]){
  const path=key==='railH'?f.hardKeys:f.normalKeys
  const [a,b]=path.map(v=>keyfile(v,key))
  identical(a,b)
  for(const r of [a,b]){
    const k=r.config.rules,v=r.rows.flatMap(x=>x.rails.filter(w=>w.lock&&w.late))
    assert.equal(r.opt.commit,k==='R12'?key==='railH'?52:64:key==='railH'?32:38)
    assert.equal(r.opt.react,21)
    assert.ok(v.length)
    keys.push([title+' · '+k,v.length,...['straight','pull','late'].map(m=>count(v,x=>x[m].lance>0))])
  }
}
const first=json(f.old),evidence=read(f.windows).trim().split(/\r?\n/).map(JSON.parse)
const old=new Map(first.map(x=>[x.seed,x])),events=new Map(evidence.map(x=>[x.seed,x]))
const all=f.blocks.flatMap(path=>{
  const r=survey(path)
  assert.ok(r.rows.length===200&&r.pilots.length===2&&r.pilots.every(p=>p.sha256===pilot))
  return r.rows
})
assert.equal(old.size,1000);assert.equal(events.size,1000);assert.equal(new Set(all.map(x=>x.seed)).size,1000)
const csv=[['开局编号','R11胜方','R12胜方','R11秒数','R12秒数','R11余烬首次受伤秒','R12余烬首次受伤秒','R11雷达失效秒','R12雷达失效秒','R11余烬输出','R12余烬输出','R12余烬15秒机况','斜掠次数','回锋次数','回锋有额外力矩次数','回锋峰值迎角度','回锋后5秒内出现短扫次数_窗口可重叠','R11鹞击一秒打满100架次','R12鹞击一秒打满100架次','R12余烬事故']]
const seconds=t=>t==null?'':round(t/60,3)
const rolls=[]
let radarOld=0,radarNew=0,lethalOld=0,lethalNew=0
for(const v of all){
  const a=old.get(v.seed),b=events.get(v.seed),x=v.measure
  assert.ok(a&&b&&b.first>0)
  const ra=b.radar,rb=x.events.find(z=>z[1]==='module'&&z[4]==='radar')?.[0]
  const q=count(b.kills,h=>h.sum>=100),w=count(x.lethal,h=>h[3]>=100)
  const m=x.moves.filter(k=>k.m>=16&&k.m<=18)
  rolls.push(...m)
  if(ra&&ra<=900)radarOld++
  if(rb&&rb<=900)radarNew++
  lethalOld+=q;lethalNew+=w
  csv.push([v.seed,verdict(a),verdict(v),a.seconds,v.seconds,seconds(b.first),seconds(x.first),seconds(ra),seconds(rb),
    a.planes[0].damage,v.planes[0].damage,x.entry?.[0]??'',count(x.moves,z=>z.m===15),m.length,
    count(m,k=>k.extra>0),m.length?Math.max(...m.map(k=>k.alpha)):'',count(m,k=>k.talon),q,w,x.crash?.[1]??''])
}
const wind=[first,all].map((v,i)=>({
  pct:round(100*count(v,win)/v.length),wins:count(v,win),losses:v.length-count(v,win)-count(v,draw),draws:count(v,draw),
  duration:time(v),first:round(med(v.filter(r=>i?r.measure.first:events.get(r.seed).first),x=>i?x.measure.first:events.get(x.seed).first)/60,2),
  radar:i?radarNew:radarOld,lethal:i?lethalNew:lethalOld
}))
assert.equal(wind[0].wins,913);assert.equal(lethalOld,48)
const evidenceBox=json(join(f.compare,'samples.json'))
assert.equal(evidenceBox.engine,version);assert.equal(evidenceBox.pilot,pilot)
assert.equal(digest(join(f.compare,'风切.js')),pilot)
const {battles}=evidenceBox
assert.deepEqual(battles.map(r=>r.seed),[5837179,27984722,2065240,136416074,136416090])
for(const b of battles){
  for(const [film,row] of [[b.R11,old.get(b.seed)],[b.R12,all.find(x=>x.seed===b.seed)]]){
    assert.equal(film.ticks,row.ticks);assert.equal(film.winner,row.winner)
    assert.ok(film.frames.every(x=>x.every(y=>Array.isArray(y)?y.every(Number.isFinite):Number.isFinite(y))))
    const tape=json(join(f.compare,film.file))
    assert.equal(tape.signature,film.signature);assert.equal(tape.config.seed,b.seed)
  }
}
const combat={
  start:rolls.length,abort:count(rolls,x=>!x.extra),angle:count(rolls,x=>x.alpha>=90),
  swept:[evidence.flatMap(r=>r.bursts).length,all.flatMap(r=>r.measure.bursts).length],
  kills:[evidence.flatMap(r=>r.kills).length,all.flatMap(r=>r.measure.lethal).length],
  radar:count(all,r=>r.measure.events.some(z=>z[1]==='module'&&z[4]==='radar'))
}
const extra=f.media
const branches=[['shot','01-不规避-机况56.raid.json',56],['evade','02-左滚压头-机况100.raid.json',100]]
if(extra){
  const {loadEngine}=await import('./train.mjs')
  const engine=await loadEngine(readFileSync(f.engine))
  const states=[]
  for(const [key,,life] of branches){
    const p=new engine.Projection(json(extra[key]))
    assert.ok(p.index());assert.equal(p.state.config.seed,3214106);assert.equal(p.state.p[2].life,life)
    assert.equal(p.state.tick,2205)
    states.push(p.seek(2021))
  }
  assert.deepEqual(states[0],states[1])
  assert.equal(digest(extra.movie),extra.sha256)
}
const kits=[]
if(f.matrix){
  // Compare all eight cells on the same sixty openings. The two original
  // controller surveys include extra branches, which never feed back into play.
  const variants=[['standard','shadow-fast'],['raven-default','raven-default-fast'],['falcon-pod','falcon-pod-fast'],['raven-slow','duo']]
  const template=keyfile(f.matrix,'standard').config
  for(const [group,names] of variants.entries()){
    const jet=group%2===0?'falcon':'raven',pack=group<2?'MMMMSSLB':'PPDDSSFF'
    const item=[jet==='falcon'?'隼影':'逆翎',pack]
    for(const [i,key] of names.entries()){
      const {config,opt,rows}=keyfile(f.matrix,key),a=rows.slice(0,60)
      assert.equal(config.rules,'R12')
      assert.equal(config.boss,'ace')
      assert.deepEqual(config.team[1],template.team[1])
      assert.equal(config.team.length,2)
      assert.equal(config.team[0].jet,jet)
      assert.equal(config.team[0].pack,pack)
      assert.equal(config.team[0].gun,'classic')
      assert.equal(opt.cadence,i?6:12)
      assert.equal(opt.wing,'rookie')
      assert.ok(a.length===60&&a.every((r,n)=>r.seed===10055201+n))
      item.push({wins:count(a,r=>r.win),expired:count(a,r=>r.finish===240),time:round(med(a,r=>r.finish)),pod:round(a.reduce((s,r)=>s+(r.weapons.pod??0),0)/a.length)})
    }
    kits.push(item)
  }
}
const info={wind,matched:pairRows,groups,keys,pilot,combat,kits,hasMovie:!!extra}
const html=read(new URL('./return12.html',import.meta.url)).replace('__REVIEW_12__',()=>JSON.stringify({...info,battles}).replaceAll('<','\\u003c'))
const dest=join(out,'实战复盘'),reels=join(out,'风切对照')
mkdirSync(out);mkdirSync(dest);mkdirSync(reels)
if(extra){
  const drills=join(dest,'鹞击重飞')
  mkdirSync(drills)
  copyFileSync(extra.movie,join(out,'余烬回锋实录.mp4'))
  for(const [id,file]of branches)copyFileSync(extra[id],join(drills,file))
}
writeFileSync(join(dest,'回锋实战复盘.html'),html)
writeFileSync(join(dest,'风切千局对照.csv'),'\ufeff'+csv.map(row=>row.join(',')).join('\r\n')+'\r\n')
for(const filename of ['风切.js',...battles.flatMap(b=>[b.R11.file,b.R12.file])]){
  assert.match(filename,/^(?:风切\.js|\d{2}-R1[12]-\d+\.raid\.json)$/)
  copyFileSync(join(f.compare,filename),join(reels,filename))
}
console.log(JSON.stringify(info,null,2))
console.log('回锋',rolls.length,'0 力矩',count(rolls,v=>v.extra===0),'迎角中位',med(rolls,v=>v.alpha),'大于等于 90 度',count(rolls,v=>v.alpha>=90))

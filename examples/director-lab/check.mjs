// ONLY run with your own trusted local director.mjs. This is a development
// harness, not a sandbox. No external scripts, plug-in paths or dependencies.
import {createDirector} from './director.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {isDeepStrictEqual} from 'node:util'
import assert from 'node:assert/strict'

const modes={chase:'尾追',track:'跟拍',wide:'全景',missile:'导弹'}
const labels={launch:'发射',hit:'命中',kill:'击落',crash:'撞毁',maneuver:'机动',flare:'诱饵',switch:'转移目标',order:'指令',end:'结束'}
const priority=['launch','maneuver','kill','crash']
const local=path=>new URL(path,import.meta.url)
const rounded=t=>+t.toFixed(3)
const read=path=>readFile(local(path),'utf8')
function freeze(x){
  if(x&&typeof x==='object'&&!Object.isFrozen(x)){
    for(const v of Object.values(x))freeze(v)
    Object.freeze(x)
  }
  return x
}

// For each event, grade the camera already on air BEFORE this packet arrived.
// This prevents a last-frame reaction from receiving credit for an earlier hit.
function covered(e,cut,prior){
  if(!priority.includes(e.type)&&!['flare','hit'].includes(e.type))return null
  if(!cut||cut.mode==='wide')return false
  const roles=e.type==='hit'||e.type==='kill'?[e.actor,e.target]:[e.actor]
  if(cut.mode!=='missile')return roles.includes(cut.focus)
  const m=prior.missiles.find(x=>x.owner===cut.focus)??prior.missiles.find(x=>x.target===cut.focus)
  return !!m&&['hit','kill'].includes(e.type)&&m.owner===e.actor&&m.target===e.target&&e.weapon===m.card
}
function directFilm(data){
  const direct=createDirector()
  assert.equal(typeof direct,'function','createDirector 必须返回一个函数')
  const cuts=[],events=[],warnings=[],history=[],lost=new Map()
  let previous,invalidMissile=0,stale=0,orphan=false,dead=false
  const last=data.frames.at(-1).tick
  for(const f of data.frames){
    const open=cuts.at(-1)
    for(const e of f.events){
      assert.ok(e.tick<=f.tick&&e.tick>(previous?.tick??-1),'事件时刻不属于本次采样')
      history.push(e)
      events.push({...e,cut:open?.id??null,covered:covered(e,open,previous)})
      if(e.type==='kill'||e.type==='crash')lost.set(e.target,e.tick)
    }
    while(history.length&&history[0].tick<f.tick-480)history.shift()
    const snapshot=freeze({...f,history:history.slice(),shot:open?{focus:open.focus,mode:open.mode,age:(f.tick-open.startTick)/60}:null})
    let choice
    try{choice=direct(snapshot)}
    catch(e){throw Error(data.config.seed+' 第 '+f.tick+' 步导播出错，'+e.message)}
    const at='开局 '+data.config.seed+' 第 '+f.tick+' 步'
    assert.ok(choice&&typeof choice==='object'&&!Array.isArray(choice)&&typeof choice.then!=='function',at+' 必须同步返回 {focus,mode}')
    const {focus,mode}=choice
    assert.ok(Number.isInteger(focus)&&f.planes[focus],at+' 的焦点无效')
    assert.ok(typeof mode==='string'&&Object.hasOwn(modes,mode),at+' 的镜头无效')
    if(f.tick===last)break // The last packet closes the last shot, without another zero-length cut.
    const changed=!open||open.focus!==focus||open.mode!==mode
    if(changed){
      if(open)open.endTick=f.tick
      const shot={id:cuts.length+1,startTick:f.tick,endTick:last,focus,mode}
      cuts.push(shot)
      if(cuts.length>=4&&f.tick-cuts.at(-3).startTick<=300)
        warnings.push({tick:f.tick,kind:'五秒内至少切换三次'})
    }
    const noMissile=mode==='missile'&&!f.missiles.some(q=>q.owner===focus||q.target===focus)
    if(noMissile&&!orphan){invalidMissile++;warnings.push({tick:f.tick,kind:'导弹机位没有相关在空弹'})}
    orphan=noMissile
    const gone=!f.planes[focus].life&&(!lost.has(focus)||f.tick-lost.get(focus)>=102)
    if(gone&&!dead){stale++;warnings.push({tick:f.tick,kind:'已离场飞机仍占用镜头'})}
    dead=gone
    previous=f
  }
  for(const s of cuts){
    s.seconds=rounded((s.endTick-s.startTick)/60)
    s.short=s.seconds<1.5&&s.endTick!==last
    if(s.short)warnings.push({tick:s.startTick,kind:'镜头不足 1.5 秒'})
    const group=events.filter(e=>e.cut===s.id)
    s.events=group.length
    s.covered=group.filter(e=>e.covered).length
    s.eligible=group.filter(e=>e.covered!==null).length
  }
  const cover=items=>({all:items.length,covered:items.filter(e=>e.covered).length})
  const main=events.filter(e=>priority.includes(e.type))
  const byType=Object.fromEntries([...priority,'hit','flare'].map(key=>[key,cover(events.filter(e=>e.type===key))]))
  const summary={seconds:rounded(last/60),shots:cuts.length,cutsPerMinute:rounded((cuts.length-1)*3600/last),
    short:cuts.filter(s=>s.short).length,rapid:warnings.filter(x=>x.kind.startsWith('五秒')).length,invalidMissile,stale,
    priority:cover(main),byType,wideSeconds:rounded(cuts.reduce((sum,s)=>sum+(s.mode==='wide'?s.seconds:0),0))}
  return {seed:data.config.seed,signature:data.signature,summary,cuts,events,warnings:warnings.sort((a,b)=>a.tick-b.tick)}
}
function print(r){
  const s=r.summary
  const lines=['开局 '+r.seed+'　时长 '+s.seconds+' 秒，'+s.shots+' 个镜头，每分钟切换 '+s.cutsPerMinute+' 次',
    '关键事件对准 '+s.priority.covered+'/'+s.priority.all+'，'+Object.entries(s.byType).map(([k,v])=>labels[k]+' '+v.covered+'/'+v.all).join('，'),
    '不足 1.5 秒 '+s.short+' 段，五秒内第三次及更多切换 '+s.rapid+' 次，导弹失焦 '+s.invalidMissile+' 段，离场失焦 '+s.stale+' 段',
    '序号\t起始秒\t结束秒\t焦点\t机位\t对准 / 可统计']
  for(const cut of r.cuts){
    lines.push([cut.id,(cut.startTick/60).toFixed(2),(cut.endTick/60).toFixed(2),cut.focus,modes[cut.mode],cut.covered+'/'+cut.eligible,cut.short?'短镜头':''].join('\t'))
  }
  for(const w of r.warnings)lines.push('提醒　'+(w.tick/60).toFixed(2)+' 秒　'+w.kind)
  return lines.join('\r\n')
}

const reports=[],preview=[]
for(const seed of [4608,4631,4672]){
  const data=JSON.parse(await read('data/'+seed+'.json'))
  assert.equal(data.format,'AA-R1-director/1')
  assert.equal(data.config.seed,seed)
  assert.equal(data.frames[0].tick,0)
  const r=directFilm(data)
  assert.ok(isDeepStrictEqual(r,directFilm(data)),seed+' 同一局两次导播不一致，请检查时钟、随机数和跨局变量')
  reports.push(r)
  preview.push({report:r,frames:data.frames,boss:data.config.boss})
}
const body=reports.map(print).join('\r\n\r\n')
const header='R1 编队导播试验 · 焦点 0 折锋、1 长机、2 和 3 僚机\r\n事件按发生前的机位统计对准关系。实际构图和遮挡需在游戏里复查。\r\n\r\n'
console.log(header+body)
const shell=await read('preview.html.in')
assert.equal(shell.split('__FILMS__').length,2)
await Promise.all([
  writeFile(local('report.json'),JSON.stringify(reports,null,2)+'\n'),
  writeFile(local('镜头表.txt'),'\uFEFF'+header+body+'\r\n'),
  writeFile(local('预览.html'),shell.replace('__FILMS__',()=>JSON.stringify(preview).replaceAll('<','\\u003c')))
])
console.log('已写入 report.json、镜头表.txt、预览.html。')

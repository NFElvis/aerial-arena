// node tools/paired-theatre.mjs before.json after.json
// Two complete balanced schedules. A sample is one opening with both seats,
// never one bullet. Keep pilots sharing an airframe separate in league mode.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {HZ} from '../src/contestRules.ts'

const pct=(n,d)=>d?Math.round(1000*n/d)/10:null
const sum=(r,f)=>r.reduce((n,x)=>n+f(x),0)
const count=(r,f)=>r.filter(f).length
const key=r=>[r.map,r.a,r.b,r.k,r.index,r.swap,r.draw]
const name=id=>id.split('/').at(-1)

const fleet=d=>d.mode==='fleet'||d.mode==='kits'
const guest=d=>d.mode==='guest'||d.mode==='guest-kit'
function audit(left,right){
  assert.ok(fleet(left)||guest(left)||left.mode==='league')
  for(const x of [left,right]){
    assert.equal(x.queue,'court')
    assert.ok(x.mode===left.mode||fleet(x)&&fleet(left)||guest(x)&&guest(left),'评测模式不匹配')
    assert.equal(x.base,left.base)
    assert.equal(x.sampling,'balanced')
    assert.equal(x.fleet,left.fleet,'气动试案不匹配')
    assert.ok(x.rows.length>0&&x.rows.length%2===0)
    const used=new Set()
    for(let i=0;i<x.rows.length;i+=2){
      const a=x.rows[i],b=x.rows[i+1]
      assert.equal(a.swap,0)
      assert.deepEqual(key(b),key({...a,swap:1,a:a.b,b:a.a}),'缺少同开局换座')
      assert.ok(!used.has(a.draw),'重复开局')
      assert.equal((parseInt(a.draw.slice(0,2),16)>>1)&3,a.index)
      used.add(a.draw)
    }
  }
  assert.equal(left.rows.length,right.rows.length)
  for(const [i,row] of left.rows.entries())assert.deepEqual(key(row),key(right.rows[i]),'两批对局不同 #'+i)
}

function record(r,select){
  const views=r.map(select)
  const band=k=>{
    const shots=sum(views,f=>f.rounds.shots[k]),hits=sum(views,f=>f.rounds.hits[k])
    return {shots,hits,pct:pct(hits,shots),gamesWithHit:count(views,f=>f.rounds.hits[k]>0)}
  }
  const wins=sum(views,f=>f.win),draws=sum(views,f=>f.draw)
  return {games:r.length,wins,draws,losses:r.length-wins-draws,winPct:pct(wins,r.length),
    points:sum(views,f=>f.points),net:sum(views,f=>f.net),bands:[0,1,2,3].map(band),
    pod:sum(views,f=>f.rounds.pod),podHits:sum(views,f=>f.rounds.podHits)}
}
function fixture(t,i){
  return {win:Number(t.win===i),draw:Number(t.win===2),points:t.points[i],net:t.hp[i]-t.hp[1-i],rounds:t.rounds[i]}
}
function summarize(r){
  const before=record(r,t=>t.before),after=record(r,t=>t.after)
  // Pair both sides before estimating the variation across openings.
  // This is a descriptive standard error for these fixtures, not a skill rating.
  const delta=[]
  for(let i=0;i<r.length;i+=2){
    assert.equal(r[i].draw,r[i+1].draw)
    const change=x=>x.after.win-x.before.win
    delta.push((change(r[i])+change(r[i+1]))/2)
  }
  const n=delta.length,mean=sum(delta,x=>x)/n
  const se=Math.sqrt(sum(delta,x=>(x-mean)**2)/(n*(n-1)))
  return {before,after,changePP:Math.round(mean*1000)/10,sePP:n>1?Math.round(se*1000)/10:null}
}
const grouped=(r,by)=>Object.fromEntries(Object.entries(Object.groupBy(r,by)).map(([id,x])=>[id,summarize(x)]))
function overall(rows){
  return {games:rows.length,draws:count(rows,x=>x.win===2),contacts:count(rows,x=>x.contact),
    crashes:count(rows,x=>x.crash),timeouts:count(rows,x=>x.timeout),
    quietTimeouts:count(rows,x=>x.timeout&&x.t-x.last>=30*HZ)}
}

export function compare(left,right){
  audit(left,right)
  const seats=left.rows.flatMap((t,j)=>[t.a,t.b].map((id,i)=>({
    id:name(id),rival:name(i?t.a:t.b),pilot:id.split('/')[0],map:t.map,draw:t.draw,
    before:fixture(t,i),after:fixture(right.rows[j],i)
  })))
  const ranks=Object.entries(Object.groupBy(seats,x=>x.id)).map(([id,r])=>({
    id,...summarize(r),maps:grouped(r,t=>t.map),opponents:grouped(r,t=>t.rival),
    ...(fleet(left)?{pilots:grouped(r,t=>t.pilot)}:{})
  })).sort((a,b)=>b.after.points-a.after.points||b.after.net-a.after.net||a.id.localeCompare(b.id))
  return {modes:[left.mode,right.mode],base:left.base,controls:[left.control,right.control],editions:[left.edition,right.edition],
    before:overall(left.rows),after:overall(right.rows),ranks}
}

if(import.meta.main){
  const args=process.argv.slice(2)
  if(args.length!==2)throw Error('需要前后两批换座数据')
  const pair=await Promise.all(args.map(async f=>JSON.parse(await readFile(f,'utf8'))))
  console.log(JSON.stringify(compare(...pair),null,2))
}

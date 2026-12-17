// Local practice only. Match the contestant's submission against the
// published sparring roster, input tapes, or their own second submission.
import {readFileSync} from 'node:fs'
import {arenaIds} from '../src/catalog.ts'
import {assemble} from '../src/challengers.ts'
import {digest,register,programSeat,officiate} from '../src/contest.ts'
import {HZ} from '../src/contestRules.ts'
import {weaponReceipt} from '../src/weaponReport.ts'
export const coaches=['gull','wick','post']
const tapes={
  track:[[0,.0,0,.1],[8,.0,0,-.25],[17,.64,.16,0],[25,0,0,.1],[35,-.7,.15,0],[43,0,0,0]],
  weave:[[0,.1,.2,.3],[5,-.13,-.1,0],[9,.27,0,.1],[13,-.35,.13,0],[17,.52,.06,-.3],[22,-.75,.06,.1],[29,0,.04,.22],[35,.82,.02,-.12],[43,0,0,0]]
}
const target={callsign:'航迹靶',kit:{jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}}
export async function practice(input,progress=()=>{}){
 const {file,other,vs,map,trace:detail,pairs,seed}=input
 if(!Number.isInteger(pairs)||pairs<1||pairs>30||!Number.isSafeInteger(seed)||seed<0||!Number.isSafeInteger(seed+pairs)||
    map!=='all'&&!arenaIds.includes(map)||map==='all'&&pairs>5||typeof detail!=='boolean'||
    typeof file!=='string'||typeof vs!=='string'||vs==='self'&&typeof other!=='string')throw Error('请检查文件、地图和局数')
 const a=await register(file),tape=Object.hasOwn(tapes,vs)?tapes[vs]:null
 let b
 if(vs==='self')b=await register(other)
 else if(coaches.includes(vs)){
   const body=readFileSync(new URL('../examples/challenge/flight.template.js',import.meta.url),'utf8')
   b=await register(assemble(vs,body))
 }else if(!tape)throw Error('未开放该陪练')
 const stats={games:0,wins:0,draws:0,losses:0,points:0,penalties:0,crashes:0,contact:0,extra:0}
 const rows=[]
 for(const arena of map==='all'?arenaIds:[map])for(let k=0;k<pairs;k++){
  const draw=(await digest('practice/'+arena+'/'+(seed+k))).slice(0,32)
  for(const i of [0,1]){
    const entries=i?[b,a]:[a,b]
    const players=entries.map(p=>p?p.card:target)
    const trace=[],hits=[{},{}],shots=[{},{}]
    let crashed=false
    const count=(o,key,n=1)=>o[key]=(o[key]??0)+n
    const vm=j=>{
      const entry=entries[j]
      if(entry)return programSeat(entry.source,draw,j)
      return {tick:v=>{
        const [,right,up,thrust]=tape.findLast(x=>x[0]<=v.time%50)
        return {right,up,thrust}
      },dispose(){}}
    }
    const r=await officiate({map:arena,players,draw},vm,{progress,frame:s=>{
      const p=s.p[i]
      crashed ||= p.crashed
      for(const x of s.projectiles)if(x.born===s.tick)count(shots[x.owner],x.gun??x.card)
      if(s.contacts.length)for(const seat of [0,1]){
        const receipt=weaponReceipt(s,seat,c=>c.gun??c.card)
        if(receipt)for(const c of receipt.contacts)count(hits[seat],c.key,c.points)
        if(receipt?.shared)count(hits[seat],'joint',receipt.loss)
      }
      if(detail&&(s.tick%HZ===0||s.winner!==null)){
        const other=s.p[1-i]
        trace.push([+(s.tick/HZ).toFixed(2),Math.round(p.x),Math.round(p.y),Math.round(p.z),Math.round(p.speed),p.life,other.life,
          Math.round(Math.hypot(p.x-other.x,p.y-other.y,p.z-other.z)),p.rockets,p.flares])
      }
    }})
    const x=r.score,me=r.failures.some(f=>f.seat===i)
    const outcome=me?'L':x.winner===2?'D':x.winner===i?'W':'L'
    stats.games++;stats.points+=x.points[i];stats.penalties+=+me;stats.crashes+=+crashed
    stats.contact+=+r.contact;stats.extra+=+(x.end>HZ*150)
    stats[outcome==='W'?'wins':outcome==='D'?'draws':'losses']++
    rows.push({map:arena,seed:seed+k,seat:i,seconds:+(x.tick/HZ).toFixed(2),outcome,points:x.points[i],reason:x.reason,
      health:[x.life[i],x.life[1-i]],shots:shots[i],damage:hits[i],taken:hits[1-i],usage:r.usage[i],
      ...(r.failures.length?{failures:r.failures}:{}),...(trace.length?{trace}:{})})
  }
 }
 return {stats,kit:a.card.kit,vs:b?.card.callsign??vs,rows}
}

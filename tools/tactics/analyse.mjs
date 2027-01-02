import {groups,summary} from './numbers.mjs'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
export const read=n=>JSON.parse(readFileSync('.cache/study/'+n+'.json','utf8'))
export const base=read('archive').filter(r=>'ABCD'.includes(r.blue)&&'ABCD'.includes(r.red))
export const cup=read('layout1').concat(read('layout2'))
export const hold=read('layoutHold'),both=cup.concat(hold)
export const modes=['base','bend','angle','cedar']
export const tables=Object.fromEntries(Object.entries({cup,hold,both}).map(([k,set])=>[k,modes.map(mode=>summary(set.filter(g=>g.mode===mode)))]))
export const pair=(a,b)=>a.map((g,i)=>{
 const r=b[i]
 for(const k of ['blue','red','seed','map','flip'])assert.equal(g[k],r[k])
 return [g,r]
})
export function wdl(rows,id){
 const games=rows.filter(r=>[r.blue,r.red].includes(id))
 const w=games.filter(r=>r.winner===(r.blue===id?'team':'boss')).length,t=games.filter(r=>r.winner==='draw').length
 return [w,t,games.length-w-t]
}
export const select=(set,mode='base',bot='stock')=>set.filter(r=>r.mode===mode&&r.bot===bot)
export function stage(set){
 const vs=select(set)
 return modes.map(mode=>{
  const m=select(set,mode)
  const tracking=['flank','assist','again','cross']
  const events=Object.fromEntries(tracking.map(k=>[k,[...new Set(m.filter(r=>r.a.some(p=>p[k])).map(r=>r.seed))].length]))
  const diff=pair(vs,m).filter(([a,b])=>a.winner!==b.winner).length
  return {mode,...summary(m),diff,events,teams:Object.fromEntries([...'ABCD'].map(id=>[id,wdl(m,id)]))}
 })
}
export function results(set){
 return Object.entries(groups(set,r=>r.mode+'/'+r.bot)).map(([key,m])=>{
   const ref=select(set,m[0].mode)
   const ps=pair(ref,m)
   const plus=ps.filter(([a,b])=>b.score>a.score).length,minus=ps.filter(([a,b])=>b.score<a.score).length
   const own=Object.fromEntries(['flank','assist','again','cross'].map(k=>[k,m.filter(r=>r.a[+!r.flip][k]).length]))
   const pts=rows=>rows.reduce((s,r)=>s+r.score,0)
   return {key,...summary(m),points:pts(m),plus,minus,own,versus:Object.fromEntries(Object.entries(groups(m,g=>g.pair)).map(([k,v])=>[k,pts(v)]))}
 })
}
for(const g of select(cup)){
 const prior=base.find(a=>a.blue===g.blue&&a.red===g.red&&a.seed===g.seed)
 for(const k of ['winner','time','front','damage','crashes','head','circle','firstOut','last'])assert.equal(prior[k],g[k],k+' #'+prior.id)
 assert.deepEqual(g.a,prior.a,'复演双方细分 #'+prior.id)
}

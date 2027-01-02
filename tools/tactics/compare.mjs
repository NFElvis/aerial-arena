import {readFileSync} from 'node:fs'
import {summary,groups} from './numbers.mjs'
const all=process.argv.slice(2).flatMap(name=>JSON.parse(readFileSync('.cache/study/'+name+'.json')))
const head=['option','games','pts','flank','bait','cross','back','head','early','circles','stall','quiet','limit','time','ground','crash','score by match']
console.log(head.join(' '))
for(const [key,rows] of Object.entries(groups(all,r=>r.mode+'/'+r.bot))){
 const s=summary(rows),pts=a=>a.reduce((n,r)=>n+r.score,0),h=k=>rows.filter(r=>r.a[+!r.flip][k]).length
 console.log([key,rows.length,pts(rows),h('flank'),h('assist'),h('cross'),h('again'),s.head,s.early,s.circle,s.stall,s.quiet,s.limit,s.time,s.ground,s.crash,...Object.entries(groups(rows,r=>r.pair)).map(([k,rs])=>k+pts(rs))].join(' '))
}

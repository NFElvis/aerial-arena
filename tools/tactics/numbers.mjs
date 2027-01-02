import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const rnd=n=>Math.round(n*10)/10
export function summary(rows){
 const n=rows.length
 const count=fn=>rows.filter(fn).length
 const sum=key=>rows.reduce((n,r)=>n+r[key],0)
 const mean=k=>rnd(sum(k)/n)
 const has=k=>count(r=>r.a.some(t=>t[k]>0))
 const q=(k,x=.5)=>rows.map(r=>r[k]??Infinity).sort((a,b)=>a-b)[Math.floor(x*n)]
 return {n,seen:count(r=>r.seen>0),full:count(r=>r.seen===4),front4:count(r=>r.face===4),
  shoot:q('shoot'),fire5:count(r=>r.shoot!=null&&r.shoot<5),hit:q('first'),shot10:mean('shot10'),head:count(r=>r.front),early:rnd(100*sum('early')/sum('damage')),
  hide:has('hide'),pop:has('pop'),flank:has('flank'),drag:has('drag'),assist:has('assist'),cross:has('cross'),extend:has('extend'),again:has('again'),
  circle:count(r=>r.circle>=15),stall:mean('stall'),quiet:count(r=>r.quiet>=35),limit:count(r=>r.limit),time:mean('time'),crash:count(r=>r.crashes),ground:count(r=>r.ground),draw:count(r=>r.winner==='draw')}
}
export function groups(rows,key){
 const out={}
 for(const r of rows)(out[key(r)]??=[]).push(r)
 return out
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const rows=JSON.parse(readFileSync(process.argv[2]))
 const main=rows.filter(r=>'ABCD'.includes(r.blue)&&'ABCD'.includes(r.red))
 const list=process.argv[3]==='archive'?{all:rows,main,...groups(main,r=>r.map)}:groups(rows,r=>r.mode+' '+(r.bot??''))
 const result=Object.entries(list).map(([label,rs])=>({label,...summary(rs)}))
 console.log(Object.keys(result[0]).join(' '))
 for(const v of result)console.log(Object.values(v).join(' '))
}

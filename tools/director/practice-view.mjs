import {inRoot,readJSON} from '../duet/files.mjs'

const valid=/^(?:dodge|rookie|intercept|circle|pressure|self|weave|track|v1-[A-P])$/
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000
const keys=['games','wins','draws','losses','crashes','penalties']
const same=(a,b)=>keys.every(k=>a[k]===b[k])
const scores=v=>Object.fromEntries(keys.map(k=>[k,count(v[k])?v[k]:0]))

// Accept only complete, reconcilable numeric data. Never forward raw reports,
// pilot paths or a participant's custom text to the dashboard.
export function breakdown(raw,entry){
  const {feedback,opponents,pairs,map,snapshot,totals}=raw
  if(!feedback?.byOpponent||!Array.isArray(opponents)||!opponents.length||opponents.length>16||
    opponents.some(x=>typeof x!=='string'||!valid.test(x))||new Set(opponents).size!==opponents.length||
    !count(pairs)||!pairs||typeof snapshot!=='string'||snapshot.split('/')[1]?.split('.')[0]!==entry.hash||
    !totals||!same(totals,entry)||map!==entry.map||!opponents.every((id,i)=>id===entry.opponents[i])||
    opponents.length!==entry.opponents.length)return
  const target=2*pairs*(map==='all'?6:1)
  const lines=[]
  for(const id of opponents){
    if(!Object.hasOwn(feedback.byOpponent,id))continue
    const v=feedback.byOpponent[id]
    const line={id,games:v?.games,wins:v?.win,draws:v?.draw,losses:v?.loss,crashes:v?.ground,penalties:v?.penalties}
    if(!keys.every(k=>count(line[k]))||line.games!==line.wins+line.draws+line.losses||
       line.games>target||line.crashes>line.games||line.penalties>line.games)return
    if(line.games)lines.push(line)
  }
  if(!lines.length||keys.some(k=>lines.reduce((n,v)=>n+v[k],0)!==entry[k]))return
  return {lines,target:target*opponents.length}
}

const cache=new Map()
export function practiceDetails(work,entry){
  const total=scores(entry)
  const id=entry.opponents?.[0]
  if(entry.opponents?.length===1&&valid.test(id))
    return {lines:[{id,...total}],target:entry.expected||0}
  if(entry.details)return entry.details
  if(!work||!(/^(first|final)-\d{10,16}-[a-f0-9]{6}$/).test(entry.batch))return
  const key=[work,entry.batch,entry.hash,entry.games].join('|')
  if(cache.has(key))return cache.get(key)
  try{
    const data=readJSON(inRoot(work,'practice/'+entry.batch+'/summary.json'),256000)
    const result=breakdown(data,entry)
    if(result&&entry.complete){
      if(cache.size>=3000)cache.clear()
      cache.set(key,result)
    }
    return result
  }catch{return undefined}
}

export function practiceItem(r,work){
  const details=practiceDetails(work,r)
  const total=scores(r)
  const complete=!!r.complete
  const single=details?.lines.length===1&&r.opponents?.length===1
  const validBatch=/^(first|final)-\d{10,16}-[a-f0-9]{6}$/.test(r.batch)
  return {at:r.at,phase:r.phase,type:'practice',hash:r.hash?.slice(0,9),
    batch:validBatch?r.batch:undefined,
    text:(complete?'对练完成':'对练进度')+' · '+total.games+' 局 · '+total.wins+' 胜 '+total.draws+' 平 '+total.losses+' 负',
    practice:{total,complete,single:!!single,lines:details?.lines??[],target:details?.target||0,
      map:r.map==='all'?'六图换边':'单图换边',seed:r.seed}}
}

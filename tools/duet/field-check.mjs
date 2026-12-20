// Advisory, opt-in check only. A second isolated VM receives synthetic
// observations. No live match, grading action, timer or receipt is altered.
import {compile} from '../../src/brain.ts'
import {contestView,selfFields} from '../../src/contestView.ts'
import {budget,LIMIT} from '../../src/contestRules.ts'
import {opening,register} from '../../src/contest.ts'
import {sense} from '../../src/core.ts'
import {recordSight} from '../../src/sight.ts'
import {practiceDraw} from '../invite/draw.mjs'

// Runs wholly inside QuickJS. Return only bounded property names, never
// values or a guest exception. Read a nested object through the same proxy.
function monitor(pilot,view){
  const misses=[],memo=new WeakMap()
  function wrap(obj,path){
    if(!obj||typeof obj!=='object'||Array.isArray(obj))return obj
    if(memo.has(obj))return memo.get(obj)
    const value=new Proxy(obj,{get(o,k){
      if(typeof k!=='string')return o[k]
      if(!(k in o)&&k!=='toJSON'&&k!=='then'&&/^[a-zA-Z_$][\w$]{0,47}$/.test(k)&&misses.length<24)
        misses.push(path+'.'+k)
      return wrap(o[k],path+'.'+k)
    }})
    memo.set(obj,value)
    return value
  }
  try{pilot(wrap(view,'view'))}catch{}
  return JSON.stringify(misses)
}
function scenes(card){
  const draw=practiceDraw('pillars',578,1)
  const s=opening({map:'pillars',draw,players:[card,card]})
  const first=sense(s,0),[a,b]=s.p
  Object.assign(a,{x:0,y:3150,z:240})
  Object.assign(b,{x:0,y:3150,z:-240})
  s.tick=720;s.sight=null;recordSight(s)
  const close=sense(s,0)
  const danger={...close,time:12.1,incoming:true,incomingCount:1,incomingType:'swift',
    incomingRange:520,incomingTime:.9,clearance:140}
  b.z=45000;s.tick+=12;recordSight(s)
  const lost=sense(s,0)
  a.life=24;a.engine=1;a.ammo=0;a.flares=0
  s.tick=LIMIT+6
  const extra=sense(s,0)
  return {initial:first,contact:close,incoming:danger,lost,extra}
}
function knownPaths(samples){
  const keys=new Map()
  function walk(v,path){
    if(!v||typeof v!=='object'||Array.isArray(v))return
    for(const [k,x] of Object.entries(v)){
      const p=path+'.'+k
      if(!keys.has(k))keys.set(k,new Set())
      keys.get(k).add(p)
      walk(x,p)
    }
  }
  for(const v of Object.values(samples))walk(contestView(v),'view')
  // Some legal optional values are undefined throughout these fixtures.
  walk(Object.fromEntries(selfFields.map(k=>[k,null])),'view.self')
  return keys
}
// Suggest a single unambiguous one-character correction in the same object.
function spelling(schema,path){
  const cut=path.lastIndexOf('.')+1,prefix=path.slice(0,cut),key=path.slice(cut)
  if(key.length<4)return
  const near=(a,b)=>{
    if(a.length>b.length)return near(b,a)
    if(b.length-a.length>1)return false
    let i=0
    while(i<a.length&&a[i]===b[i])i++
    return a.slice(i+Number(a.length===b.length))===b.slice(i+1)
  }
  const list=[]
  for(const [name,paths] of schema)
    if(paths.has(prefix+name)&&near(name,key))list.push(prefix+name)
  if(list.length===1)return list[0]
}
export async function fieldCheck(file){
  const warnings=[],seen=new Set()
  let seat,completed=0
  try{
    const {source,card}=await register(file)
    const samples=scenes(card),schema=knownPaths(samples)
    seat=await compile(source,{competition:budget,randomSeed:0,fieldProbe:monitor.toString()})
    for(const [stage,sample] of Object.entries(samples)){
      const paths=seat.tick(sample)
      if(!Array.isArray(paths))break
      completed++
      for(const path of paths.slice(0,24)){
        if(typeof path!=='string'||path.length>125||!/^view(?:\.[a-zA-Z_$][\w$]*){1,4}$/.test(path))continue
        const k=path.split('.').at(-1),known=schema.get(k)
        if(known?.has(path)||seen.has(path)||warnings.length>=12)continue
        const hint=known?.size===1?[...known][0]:spelling(schema,path)
        seen.add(path)
        warnings.push({stage,path,...(hint?{hint}:{})})
      }
    }
  }catch{
    // A failed optional scan never invalidates the original judge result.
  }finally{seat?.dispose()}
  return {completed,warnings}
}

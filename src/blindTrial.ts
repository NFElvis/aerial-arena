import {fleet,jetIds,type Airframe} from './fleet.ts'
import {trialSets,type TrialSet} from './fleetTrial.ts'
import type {Match} from './core.ts'

// Independent draws with replacement. The last choice in a block of five
// should be as hard to guess as the first one.
export const drawJet=(random=Math.random)=>jetIds[Math.floor(random()*jetIds.length)]

// Blind sessions are solo. Never write the stand-in to a simulation frame.
export function blindView(frame:Match):Match{
  return {...frame,p:[{...frame.p[0],jet:'falcon'},frame.p[1]]}
}

type Guess={set:TrialSet,actual:Airframe,guess:Airframe|null,date:string}
export function readGuesses(raw:string):Guess[]{
  try{
    const data=JSON.parse(raw)
    if(Array.isArray(data))return data.filter(g=>g&&trialSets.includes(g.set)&&jetIds.includes(g.actual)&&
      (g.guess===null||jetIds.includes(g.guess))&&typeof g.date==='string').slice(-200)
  }catch{}
  return []
}

export function blindPanel(set:TrialSet,read:(key:string,fallback:string)=>string,save:(key:string,value:string)=>boolean,
  reveal:()=>Airframe){
  const key='fleetGuesses.v1'
  let local:Guess[]|undefined
  const node=(id:string)=>document.getElementById(id)!
  const title=set==='original'?'原版':'方案 '+set
  const label=(id:Airframe|null)=>id?fleet[id].name:'没认出'
  node('blindSet').textContent='五机盲飞　/　'+title
  function submit(guess:Airframe|null){
    const actual=reveal()
    // A and B can be open in different tabs. Read again before appending.
    const previous=local??readGuesses(read(key,'[]'))
    const log=[...previous,{set,actual,guess,date:new Date().toISOString()}].slice(-200)
    const saved=save(key,JSON.stringify(log))
    local=saved?undefined:log
    const rows=log.filter(g=>g.set===set)
    const hits=rows.filter(g=>g.actual===g.guess).length
    node('blindAnswer').textContent=(actual===guess?'猜中了 · ':'本次是 ')+label(actual)
    node('blindScore').textContent='你的选择　'+label(guess)+'　 /　'+title+' 猜中 '+hits+' / '+rows.length
    node('blindHistory').replaceChildren(...rows.slice(-5).reverse().map(g=>{
      const row=document.createElement('div')
      row.textContent=label(g.guess)+'　→　'+label(g.actual)+(g.actual===g.guess?'　✓':'')
      return row
    }))
    node('blindSave').textContent=saved?'已存入此浏览器，所有方案合计保留最近 200 次。':'浏览器未开放存储，记录只在本页保留。'
  }
  node('blindChoices').replaceChildren(...[...jetIds,null].map(id=>{
    const b=document.createElement('button')
    b.className='wide'
    b.textContent=label(id)
    b.onclick=()=>submit(id)
    return b
  }))
}

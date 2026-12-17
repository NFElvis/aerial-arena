// Matched continuations: preserve the pilots' actual inputs, including
// control axes and later shots. Withhold one pulse only. Never extend
// a branch using guessed controls after the original match has ended.
import {clone,step,BRAIN} from '../src/core.ts'

function collect(row,s,owner){
  for(const c of s.contacts)if(c.owner===owner&&c.kind==='chaser'&&c.part){
    row.hits++;row.power+=c.power
    if(c.splash)row.splash++
  }
  row.incomplete=!!(s.p[owner].flight||s.p[owner].salvo)
}
const stats=()=>({hits:0,power:0,splash:0,incomplete:true})
function follow({before,id},tape,end,delay){
  const s=clone(before),owner=1-id,shot=s.p[owner]
  const row=stats()
  while(s.tick<end&&s.winner===null&&(shot.flight||shot.salvo)){
    const input=tape[Math.floor(s.tick/BRAIN)]
    let controls=input
    const age=s.tick-before.tick
    if(delay){
      // A shot batch is shorter than the six-second recharge. Cancel
      // repeated held requests too, so only one command actually moves.
      controls=input.slice()
      controls[id]={...input[id],flare:age===delay}
    }
    step(s,controls)
    if(age===0&&(s.p[id].flareAge===0)!==(delay===0))throw Error('对照分支未正确复原释放时刻')
    collect(row,s,owner)
  }
  return row
}
export function decoyStudy(){
  const tape=[],events=[],active=[]
  let live,unused=0
  return {
    frame(s){
      live=s
      for(const id of [0,1])if(active[id]){
        collect(active[id],s,1-id)
        if(!active[id].incomplete)active[id]=null
      }
    },
    action(tick,c){
      tape.push(c)
      for(const id of [0,1]){
        const p=live.p[id]
        if(!c[id].flare||!p.flares||p.flareCD>1||p.crashed)continue
        const shot=live.p[1-id]
        if(!shot.flight&&!shot.salvo){unused++;continue}
        if(tick!==live.tick||live.tick!==BRAIN*(tape.length-1))throw Error('操作时间不一致')
        events.push({before:clone(live),id,recorded:active[id]=stats()})
      }
    },
    results(){
      return {unused,pulses:events.map(event=>{
        const {before,id}=event
        const shot=before.p[1-id]
        const actual=follow(event,tape,live.tick,0)
        if(JSON.stringify(actual)!==JSON.stringify(event.recorded))throw Error('复演与原局的该批命中不同')
        const later=[1,2,3].map(n=>follow(event,tape,live.tick,n*BRAIN))
        return {tick:before.tick+1,id,card:shot.missile,range:Math.round(shot.nearest),
          actual,without:follow(event,tape,live.tick,Infinity),later}
      })}
    }
  }
}

export function summarizePulses(rows){
  if(rows.some(r=>!Array.isArray(r.pulses)))throw Error('未收到完整诱饵记录')
  const all=rows.flatMap(r=>r.pulses)
  const finished=all.filter(e=>!e.actual.incomplete&&!e.without.incomplete)
  const tally=events=>{
    const n=f=>events.filter(f).length
    return {cases:events.length,avoided:n(e=>!e.actual.hits&&e.without.hits),
      reduced:n(e=>e.actual.hits&&e.actual.power<e.without.power),
      sameHit:n(e=>e.actual.hits&&e.actual.power===e.without.power),
      bothMiss:n(e=>!e.actual.hits&&!e.without.hits),worse:n(e=>e.actual.power>e.without.power),
      actualHits:n(e=>e.actual.hits),withoutHits:n(e=>e.without.hits)}
  }
  const same=finished.filter(e=>e.later.every(l=>!l.incomplete))
  const delays={cases:same.length,hits:[0,1,2,3].map(n=>same.filter(e=>(n?e.later[n-1]:e.actual).hits).length),
    without:same.filter(e=>e.without.hits).length}
  return {delays,withoutIncoming:rows.reduce((a,r)=>a+r.unused,0),incomplete:all.length-finished.length,
    all:tally(finished),byCard:Object.fromEntries(Object.entries(Object.groupBy(finished,e=>e.card)).map(([id,v])=>[id,tally(v)]))}
}

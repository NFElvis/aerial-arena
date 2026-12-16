// Play the same opening with normal pilots or one seat ignoring incoming
// warnings. Other controls, including offense and terrain protection, stay live.
// node tools/horizon-opening.mjs [--start=0] [--seeds=12] [--mode=bot|ignore|tap] [--delay=30]
import {parseArgs} from 'node:util'
import {create,step,bot,sense,skyDist,BRAIN,HZ} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'

const {values:o}=parseArgs({options:{
  start:{type:'string',default:'0'},seeds:{type:'string',default:'12'},
  mode:{type:'string',default:'all'},delay:{type:'string',default:String(HZ/2)}
}})
for(const key of ['start','seeds','delay']){
  if(!Number.isSafeInteger(+o[key])||+o[key]<0)throw Error('Invalid '+key)
}
if(!+o.seeds||+o.delay%BRAIN)throw Error('Seeds must be positive and delay a multiple of '+BRAIN)
const modes=['bot','ignore','tap']
if(o.mode!=='all'&&!modes.includes(o.mode))throw Error('Unknown mode '+o.mode)
function opening(map,seed,skill,mode,defender){
  const s=create(false,seed,{map,physics:'realistic',blue:{missile:'horizon'}})
  const range=skyDist(...s.p),att=1-defender,a=s.p[att],b=s.p[defender]
  let actions,warning,first,second,hit,dmg=0
  while(s.tick<25*HZ&&s.winner===null){
    if(s.tick%BRAIN===0)actions=[0,1].map(i=>{
      const obs=sense(s,i)
      if(i!==defender||mode==='bot')return bot(obs,skill)
      if(obs.incoming)warning??=s.tick
      const cmd=bot({...obs,incoming:false,incomingRange:null},skill)
      // One button press after the first warning. No forced turn.
      return {...cmd,flare:mode==='tap'&&warning!==undefined&&s.tick===warning+(+o.delay)}
    })
    const rockets=a.rockets,hits=a.rocketHits,life=b.life
    step(s,actions)
    if(rockets!==a.rockets){
      const launch={t:s.tick/HZ,d:skyDist(...s.p)}
      if(!first)first=launch
      else second??=launch
    }
    if(!second&&hits!==a.rocketHits){hit=s.tick/HZ;dmg=life-b.life}
  }
  return {range,first,second,hit,dmg,hits:a.rocketHits,gunHits:a.hits,
    death:b.life===0?s.tick/HZ:Infinity,end:s.winner===null?Infinity:s.tick/HZ}
}
const median=xs=>xs.length?xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)].toFixed(2):'-'
for(const mode of o.mode==='all'?modes:[o.mode]){
  const rows=[]
  for(const map of arenaIds)for(const skill of ['hunter','ace'])
    for(let j=0;j<+o.seeds;j++)for(const side of [0,1])
      rows.push(opening(map,+o.start+j,skill,mode,side))
  const r=rows.map(v=>v.range),far=rows.filter(v=>v.first?.d>3050&&v.first.t<12)
  const hits=far.filter(v=>v.hit),died=rows.filter(v=>v.death<25)
  const total=hits.reduce((s,v)=>s+v.dmg,0)
  console.log(mode==='tap'?'tap+'+o.delay:mode,'受测席',rows.length,'初距',Math.round(Math.min(...r)),Math.round(Math.max(...r)),
    '首发>3050m且<12s',far.length,'其中命中',hits.length,'掉44',hits.filter(v=>v.dmg===44).length,
    '每次远射平均扣血',far.length?(total/far.length).toFixed(2):'-')
  console.log('远射中位数 s/m',median(far.map(v=>v.first.t)),median(far.map(v=>v.first.d)),
    '命中时刻/飞行时长 s',median(hits.map(v=>v.hit)),median(hits.map(v=>v.hit-v.first.t)),
    '远射后<17s再发',far.filter(v=>v.second?.t<17).length)
  console.log('结束≤15s / <25s',rows.filter(v=>v.end<=15).length,rows.filter(v=>v.end<25).length,
    '受测席<25s被击落',died.length,'其中两弹+机炮',died.filter(v=>v.hits===2&&v.gunHits>0).length)
}

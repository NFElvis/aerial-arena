// Post-event paired films. Read only the just-produced tapes, never pilot code.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {plot} from '../raid/r15b-film.mjs'
import {sharedTrack} from '../../src/raid/sharedTrack15b.ts'

const template=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const data=x=>JSON.stringify(x).replaceAll('<','\\u003c')
const snap=n=>Math.round(n*100)/100
function readFlight(sim,out,row){
 const bytes=readFileSync(join(out,row.file))
 if(createHash('sha256').update(bytes).digest('hex')!==row.sha256)throw Error('录像已变更')
 const tape=JSON.parse(bytes.toString('utf8')),replay=new sim.Projection(tape)
 const frames=[],events=[]
 for(let i=1;i<=tape.ticks;i++){
  const end=replay.index(1),s=replay.state
  if(s.tick!==i||end!==(i===tape.ticks))throw Error('录像步数异常')
  if(i===1||i%15===0||end||s.events.some(e=>['kill','crash'].includes(e.type))){
   const planes=s.p.map((p,j)=>[p.x,p.y,p.z,p.life,p.speed,p.yaw*100,p.lock>0&&sharedTrack(s,j)>0?s.target[j]:-1].map(Math.round))
   const missiles=s.projectiles.filter(p=>p.kind==='chaser'&&s.p[p.target]).map(p=>[p.owner,Math.round(p.x),Math.round(p.z),p.target])
   frames.push([snap(i/60),planes,missiles])
  }
  for(const e of s.events)if(['launch','hit','kill','crash','flare','request'].includes(e.type))
   events.push([snap(i/60),e.type,e.actor,e.target,e.weapon||e.detail||'',snap(e.value||0)])
 }
 const c=tape.config
 c.roster??=[{name:'蓝 1'},{name:'蓝 2'}];c.redRoster??=[{name:'红 1'},{name:'红 2'}]
 return {tape,frames,events,result:{win:replay.state.winner}}
}

export async function pairedScreen(api,out,r){
 const sim=await api.loadEngine(await api.buildEngine())
 const pairs=r.pairs.map(p=>{
   const a=readFlight(sim,out,p.early),b=readFlight(sim,out,p.late)
   const plates=[a,b].map((f,j)=>{
     const plate=plot({...f,frames:a.frames.concat(b.frames)},j?'晚版':'早版')
     return {...plate,frames:f.frames,end:f.frames.at(-1)[0]}
   })
   return {plates,seed:p.seed,side:p.side,bonus:p.bonus,delta:p.delta,score:[p.early.score,p.late.score]}
 })
 const panel=template('../raid/r15b-film.html').replace('</style>',
   'html,body,main{background:none;margin:0;padding:0;width:100%;overflow:hidden}header,.bar,.plate,.note,aside{display:none}.grid{display:block}.map{border:0;border-radius:0}#field{max-height:none;width:100%}</style>')
 const info={seat:r.seat,rival:r.rival,versions:[r.early.tag.slice(0,12),r.late.tag.slice(0,12)],demo:r.demo,experiment:r.experiment}
 const page=template('screen.html').replace('/*PAIRS*/null',()=>data({info,pairs,panel}))
 writeFileSync(join(out,'双屏复飞.html'),page,{flag:'wx'})
}

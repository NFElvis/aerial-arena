// A controlled tactical exercise, separate from normal-start win rates.
// Same energy, position and aim on both passes. Delay only the cobra option.
import {buildEngine,loadEngine,settings} from './train.mjs'
import {openPilot} from './pilot.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const engine=await loadEngine(process.env.SNAPSHOT?readFileSync(process.env.SNAPSHOT):await buildEngine()),rows=[]
const round=x=>Math.round(x*100)/100
const program=process.argv.slice(3).find(x=>x!=='--extended')??'examples/raid/flight.js'
const extended=process.argv.includes('--extended')
const heading=p=>[-Math.sin(p.yaw)*Math.cos(p.pitch),Math.sin(p.pitch),-Math.cos(p.yaw)*Math.cos(p.pitch)]
const dot=(v,w)=>v[0]*w[0]+v[1]*w[1]+v[2]*w[2]
function angleShot(p,q){
  const v=[q.x-p.x,q.y-p.y,q.z-p.z]
  return dot(heading(p),v)/Math.hypot(...v)
}
function set(p,x,y,z,speed,yaw=0){
  Object.assign(p,{x,y,z,speed,yaw,vx:-speed*Math.sin(yaw),vy:0,vz:-speed*Math.cos(yaw),pitch:0,bank:0,throttle:.7,lever:.7})
}
async function run(opt,wait) {
  const {speed,gap,closing,wing,seed,offset}=opt
  const {config,pilots}=await settings(['--team',wing?'2':'1','--rules',process.env.RULES??'R11','--boss',process.env.BOSS??'elite',
    '--seed',String(seed),'--kit1','raven:laser:RRRRSSFF:comet','--pilot1',program,...(wing?['--kit2','raven:laser:RRRRSSFF:comet','--pilot2',program]:[])])
  const s=engine.createRaid(config),[a,b,c]=s.p,vm=[]
  set(a,0,1920,0,speed);set(b,offset,1920,gap,speed+closing,Math.atan2(offset,gap))
  if(wing)set(c,665,1902,253,202,Math.atan2(665,253))
  s.tick=1799;s.phase={index:1,since:1190,merge:996};a.stage=2;a.sweep=.55
  // Wait for one full sensor refresh, fly exactly five seconds after it.
  engine.stepRaid(s,s.p.map(()=>({thrust:.7})))
  const out={lost:0,given:0,peak:0,slowest:999,tail:0,arc:0,gun:0,ahead:0,actions:[],clear:0,speed:0}
  if(wait)a.tactics.cobraUntil=s.tick+320
  const hp=a.life,cmds=[]
  try{
    for(const {id,source} of pilots)vm[id]=await openPilot(source,seed,id,config.rules)
    while(!s.winner&&s.tick<2100){
      if(s.tick%6===0)for(let i=1;i<s.p.length;i++)cmds[i]=s.p[i].life?vm[i].tick(engine.senseRaid(s,i)):undefined
      engine.stepRaid(s,cmds)
      const line=angleShot(b,a),back=angleShot(a,b),gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      if(process.env.TRACE&&!wait&&s.tick%15===0)console.log(s.tick-1800,a.tactics.mode,...[a.speed,b.speed,a.x,a.y-1920,a.z,b.x,b.y-1920,b.z,a.yaw*57.3,a.pitch*57.3,a.bank*57.3,a.alpha*57.3,back*100,line*100,a.life].map(Math.round))
      if(b.life&&a.life&&gap<950&&line>.94&&back<-.67)out.tail++
      if(!out.clear&&line<.94)out.clear=s.tick-1800
      if(b.life&&a.life&&line>.995&&gap<1050)out.gun++
      if(b.life&&a.life&&back>.94&&gap<1050)out.arc++
      if((b.x-a.x)*a.vx+(b.y-a.y)*a.vy+(b.z-a.z)*a.vz>0)out.ahead++
      out.peak=Math.max(out.peak,round(a.alpha*180/Math.PI))
      out.slowest=Math.min(out.slowest,round(a.speed))
      for(const e of s.events)if(!e.actor&&['maneuver','launch','crash'].includes(e.type))out.actions.push([s.tick-1800,e.detail])
    }
    out.speed=round(a.speed);out.lost=round(hp-a.life);out.given=round(s.damage[0])
    return out
  }finally{for(const x of vm)if(x)x.dispose()}
}
let seed=extended?7304401:860001
const [gaps,speeds,closure,offsets]=extended?
  [[143,203,237,288],[155,178,201],[33,51,68,79,99],[-23,23]]:
  [[185,315,515],[163,198],[0,42,85],[-18,18]]
for(const wing of extended?[false]:[false,true])for(const gap of gaps)for(const speed of speeds)for(const closing of closure)for(const offset of offsets){
  const opt={seed:seed++,gap,speed,closing,wing,offset}
  if(process.env.TRACE&&opt.seed!==Number(process.env.TRACE))continue
  const base=await run(opt,false),used=base.actions.some(e=>e[1]==='眼镜蛇反咬')
  const alt=used?await run(opt,true):base
  rows.push({...opt,used,base,alt})
}
writeFileSync(process.argv[2]??'.cache/lead11/lab.json',JSON.stringify(rows,null,1))
for(const sel of extended?[()=>true,r=>r.used,r=>r.closing<60,r=>r.closing>=60]:[r=>r.used,r=>!r.wing&&r.closing===0,r=>!r.wing&&r.closing===85,r=>r.wing]){
  const a=rows.filter(sel),avg=(key,tag)=>round(a.reduce((x,r)=>x+r[tag][key],0)/Math.max(1,a.length))
  console.log(a.length,'cobra',a.filter(r=>r.used).length,'90+',a.filter(r=>r.base.peak>=90).length,'cut',a.filter(r=>r.base.actions.some(e=>e[1]==='矢量斜切')).length,
    ...['lost','given','gun','tail','arc','speed'].map(k=>k+' '+avg(k,'base')+'/'+avg(k,'alt')))
}

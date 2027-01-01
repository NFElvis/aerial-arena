// Compare camera choices on the same verified frames, not on two runs with
// different pilots. The imported tapes stay untouched. No UI or file writes.
import {readdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {Director13,clipLens13,clipSpeed13,picks13,playlist13,ending13} from '../../src/raid/show13Plan.ts'
import {Director15,guide15,highlightEnd15,openClip15} from '../../src/raid/director15.ts'
import {story141} from '../../src/raid/story141.ts'
import {Bearings141} from '../../src/raid/bearings141.ts'

const folder=process.argv[2]
if(!folder)throw Error('传入包含 .raid.json 的录像目录')
const reference=process.argv.includes('--reference')
const files=(await readdir(folder)).filter(f=>f.endsWith('.raid.json')&&(!reference||/^0[123]-/.test(f))).sort()
if(reference&&files.length!==3)throw Error('需按编号 01、02、03 提供三份原 R14.1 精选')
if(!files.length)throw Error('没有可复核的录像')
const engine=await loadEngine(await buildEngine())

const subject=(c,i)=>c.mode!=='wide'&&c.mode!=='missile'&&(i===c.focus||c.mode==='track'&&i===c.partner)
const initial=b=>({
  focus:b.orphan?b.target:b.actor,
  mode:b.kind==='decision'?'wide':b.kind==='crash'||b.kind==='maneuver'?'portrait':'track',
  partner:b.kind==='decision'||b.kind==='crash'||b.kind==='maneuver'||b.orphan?undefined:b.target
})
const stats=()=>({segments:0,cuts:0,early:0,short:0,rides:0,direct:0,orphanShots:0,losses:0,atImpact:0,kept:0,holds:[]})
const runs={}
for(const file of files){
  const tape=JSON.parse((await readFile(join(folder,file),'utf8')).replace(/^\uFEFF/,''))
  if(reference&&tape.signature!==['323491219','-1902255885','651665528'][files.indexOf(file)])
    throw Error('历史精选版本不匹配 '+file)
  if(!tape.config.rivals)continue
  const p=new engine.Projection(tape),frames=[],hits=new Map(),bearings=new Bearings141()
  let done=false
  while(!done){
    done=p.index(1)
    const s=p.state
    bearings.record(s)
    for(const h of s.contacts)if(h.kind==='chaser'&&h.part&&!h.splash&&h.power>0&&h.target>=0)
      hits.set(h.id,{tick:s.tick,actor:h.owner,target:h.target})
    frames[s.tick]={tick:s.tick,config:s.config,winner:s.winner,sides:s.sides,network:true,
      events:s.events,target:[...s.target],p:s.p.map(({x,y,z,life,flash,lock,hitAge})=>({x,y,z,life,flash,lock,hitAge})),
      projectiles:s.projectiles.filter(q=>q.kind==='chaser').map(q=>({...q}))}
  }
  const final=p.state,guide=guide15(p.events,hits),end=ending13(final,p.events)
  const picks=picks13(final,p.events),story=story141(final,p.events,bearings)
  // Deliberately fix the R14.1 segment boundaries for both directors.
  // Skip the independent classic finale and hard cuts between segments.
  const sets={full:[null],live:[null],story:story.beats.filter(b=>!b.terminal),
    playlist:playlist13(picks,end).filter(b=>!b.terminal),highlights:picks}
  const table={}
  const release=process.argv.includes('--release')
  for(const [kind,beats] of Object.entries(sets))for(const newer of [false,true]){
    const key=kind+(newer?'15':'14'),row=table[key]=stats(),total=runs[key]??=stats()
    for(const beat of beats){
      const desk=newer?new Director15():new Director13()
      let cam=!beat?{focus:1,mode:'track'}:newer?openClip15(beat,guide):initial(beat)
      let clock=0,start=0,previous='',lastCut=-1
      const pending=[]
      row.segments++
      const until=release&&newer&&beat&&kind!=='story'?highlightEnd15(beat,guide):beat?.last??final.tick-1
      for(let t=Math.max(1,beat?.first??1);t<=until;t++){
        const s=frames[t],rate=beat?clipSpeed13(beat,t):1
        const lens=newer?desk.cut(s,cam,rate,kind==='live'?undefined:guide,beat??undefined):
          beat?clipLens13(s,beat,'director'):desk.cut(s,cam)
        cam=lens??cam
        const sig=[cam.focus,cam.mode,cam.partner,cam.projectile].join('/')
        if(sig!==previous){
          if(previous){
            row.cuts++
            if(clock-start<1-1e-6)row.short++
            if(t<2400)row.early++
          }
          if(cam.mode==='missile'){
            row.rides++
            const q=s.projectiles.find(q=>q.id===cam.projectile&&!q.passed)
            const hit=hits.get(cam.projectile)
            if(!q)row.orphanShots++
            if(q&&hit&&hit.actor===q.owner&&hit.target===q.target&&hit.tick>t)row.direct++
          }
          lastCut=t;previous=sig;start=clock
        }
        for(const e of s.events)if((e.type==='kill'||e.type==='crash')&&t!==final.tick)
          pending.push({hold:0,cut:lastCut,seat:e.target,shown:subject(cam,e.target)})
        const dt=1/(60*rate)
        for(const v of pending)if(v.cut===lastCut&&v.shown)v.hold+=dt
        clock+=dt
      }
      for(const m of pending){
        row.losses++
        if(m.shown)row.atImpact++
        if(m.hold>=1.3-1e-6)row.kept++
        row.holds.push(+m.hold.toFixed(2))
      }
    }
    for(const k of Object.keys(row))if(k==='holds')total.holds.push(...row.holds)
    else total[k]+=row[k]
  }
  console.log(JSON.stringify({file,ticks:final.tick,table}))
}
console.log(JSON.stringify({total:runs}))

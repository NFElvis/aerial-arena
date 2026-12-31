// Controlled handling survey. Branch one captured warning before applying
// each input. Both sides remain subject to the normal force/terrain solver.
import {FlightControls} from '../../src/controls.ts'
import {jetIds} from '../../src/fleet.ts'
import {trimAngle} from '../../src/e2/model.ts'
import {buildEngine,loadEngine,settings} from './train.mjs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {writeFile} from 'node:fs/promises'

export function intercept(engine,config,{speed=170,y=1700,descent=0,bank=0}={}){
  const s=engine.createRaid(config),[boss]=s.p
  s.phase.index=2
  boss.stage=3
  boss.powerUnit.lance=boss.powerUnit.salvo=0
  for(const [i,a] of s.p.entries()){
    const v=i?speed:168,pitch=i?descent:0
    Object.assign(a,{x:0,y:i?y:y+125,z:i?-2300:-880,speed:v,vx:0,vy:v*Math.sin(pitch),vz:-v*Math.cos(pitch),
      yaw:0,bank:i?bank:0,spin:0,horizon:i?bank:0,throttle:.55,lever:.55})
    a.pitch=pitch+trimAngle(a,v)
  }
  for(let n=0;n<12&&!boss.arsenal;n++)engine.stepRaid(s,[{thrust:.55},{thrust:.55}])
  if(boss.arsenal?.kind!=='fence')throw Error('No armed fence in handling fixture')
  return s
}

const options={straight:[0,0],pull:'pull',left:[-260,0],right:[260,0],up:[0,-200],brake:'powerDown'}
export function react(engine,sample,mode,delay=30){
  const s=structuredClone(sample),p=s.p[1],start=s.tick
  const controls=new FlightControls()
  controls.resumePower(p)
  const input=options[mode]
  let damage=0,direct=0,pops=0,minGap=Infinity,clock=0,firstHit=null
  for(let i=0;i<215&&!s.winner;i++){
    if(i===delay&&typeof input==='string')controls.down(input,false)
    if(Array.isArray(input)&&i>=delay&&i<delay+10)
      controls.pointer(p,input[0]/10,input[1]/10,720,1,0,false,true,1280)
    const command=controls.steer(p,false,[0,0])
    engine.stepRaid(s,[{thrust:.55},command])
    for(const hit of s.contacts)if(hit.special==='fence'){
      if(hit.airburst){
        clock=s.tick-start
        pops++
        minGap=Math.min(minGap,Math.hypot(p.x-hit.x,p.y-hit.y,p.z-hit.z)-hit.radius)
      }
      if(hit.target===1){
        firstHit??=s.tick-start
        damage+=hit.power||0
        if(!hit.splash)direct++
      }
    }
    if(!s.p[0].arsenal&&!s.projectiles.some(q=>q.special==='fence'))break
  }
  return {clear:pops>0&&p.life>0&&!damage,damage,direct,firstHit,pops,clock,minGap:Math.round(minGap*10)/10,alive:p.life>0}
}

async function survey(){
  const engine=await loadEngine(await buildEngine())
  const rows=[]
  for(const rules of ['R5','R6','R7','R8'])for(const jet of jetIds){
    const {config}=await settings(['--rules',rules,'--team','1','--seed','7100','--kit1',jet+':classic:MMMMSSLB'])
    for(const profile of [{y:1700,descent:0},{y:118,descent:-.09}])for(const speed of [110,170,240]){
      const sample=intercept(engine,config,{...profile,speed})
      const outcomes=Object.fromEntries(Object.keys(options).map(k=>[k,react(engine,sample,k)]))
      rows.push({rules,jet,speed,...profile,outcomes})
    }
  }
  for(const rules of ['R5','R6','R7','R8']){
    const group=rows.filter(r=>r.rules===rules)
    console.log(rules,group.length,Object.fromEntries(Object.keys(options).map(k=>[k,group.filter(r=>r.outcomes[k].clear).length])))
  }
  if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(rows,null,2))
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url))await survey()

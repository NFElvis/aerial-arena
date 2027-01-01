// Isolate a straight acceleration and a banked turn in clear air.
// Give each aircraft the same speed, airspace, throttle and six seconds
// of stick input. This is a control response sample, not a max-G rating.
import {buildEngine,loadEngine} from './train.mjs'
import {jets15,kit15} from './r15-study.mjs'
import {writeFile} from 'node:fs/promises'
const e=await loadEngine(await buildEngine()),out=[]
const dec=n=>Math.round(n*10)/10
for(const jet of jets15)for(const fit of ['MMMMSSLB','PPDDSSFF'])for(const turn of [false,true]){
  const s=e.createRaid({rules:'R15',team:[kit15(jet,'classic',fit)],rivals:[kit15()],seed:150507,boss:'spar',map:'coast',limit:14400})
  const a=s.p[1]
  Object.assign(a,{x:0,z:1600,y:2100,yaw:0,pitch:0,bank:0,vx:0,vy:0,vz:-200,speed:200})
  const energy=()=>a.y+(a.vx*a.vx+a.vy*a.vy+a.vz*a.vz)/(2*9.80665)
  const before=energy()
  let yaw=0,peak=0
  for(let tick=0;tick<360;tick++){
    const heading=Math.atan2(-a.vx,-a.vz)
    e.stepRaid(s,[{thrust:.5},{right:turn?1:0,up:0,thrust:1,boost:true,flaps:false}])
    const d=Math.atan2(-a.vx,-a.vz)-heading
    yaw+=Math.atan2(Math.sin(d),Math.cos(d))
    peak=Math.max(peak,a.normalG)
    if(s.winner||a.returnDive||a.returnTurn||a.life<100)throw Error('Invalid probe '+jet)
  }
  out.push({jet,fit,turn,angle:dec(Math.abs(yaw)*180/Math.PI),speed:dec(a.speed),climb:dec(a.y-2100),energy:dec(energy()-before),peak:dec(peak)})
}
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(out,null,2))
console.table(out)

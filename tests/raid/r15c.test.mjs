import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,buildEngine,loadEngine,play} from '../../tools/raid/train.mjs'
import {arenaIds} from '../../src/catalog.ts'
import {playDraw} from '../../src/approaches.ts'
import {ground,obstacle} from '../../src/terrain.ts'
import {roof} from '../../src/regions.ts'
import {deployments} from '../../src/raid/rules.ts'
import {buildPilotView} from '../../src/raid/coop.ts'
const validate=tape=>new engine.Projection(tape)
import {secondPass} from '../../src/raid/secondPass15c.ts'
import {readFileSync} from 'node:fs'

const engine=await loadEngine(await buildEngine())
const config=async(...a)=>(await settings(['--rules','R15C',...a])).config
const pair=await config('--red','2')
const pilot=readFileSync('examples/raid/pass15c.js','utf8')
test('R15C 队形不得串到旧局、单机或王牌。不可通过设置对方获取隐藏轨迹',async()=>{
 assert.equal(pair.limit,9000)
 for(const bad of [{rules:'R15B',entry:'mask'},{redEntry:'__proto__'},{team:pair.team.slice(0,1),entry:'left'},{rivals:undefined,redEntry:'mask'}])
    assert.throws(()=>engine.createRaid({...pair,...bad}))
 await assert.rejects(settings(['--rules','R15B','--red','2','--entry','mask']))
 await assert.rejects(config('--entry','left'))
 const s=engine.createRaid({...pair,map:'pillars',entry:'mask'})
 for(const i of [1,2,0,3]){
    const view=buildPilotView(engine.senseRaid(s,i),'R15C')
    assert('sharedTrack' in view)
    for(const key of ['seed','entry','redEntry','config','secondPass'])assert(!(key in view||key in view.self))
    for(const v of view.enemies.filter(e=>!e.visible))assert(!('x' in v||'range' in v))
 }
})
test('六图四条跑道、两个起始端、七种队形。双机三机独立入场，前五秒有净空',async()=>{
 const seeds=[]
 for(let i=0;i<8;i++){
   let n=95000
   while((playDraw(n)[0]>>>24&7)!==i)n++
   seeds.push(n)
 }
 for(const n of [2,3]){
   const c=await config('--team',String(n),'--red',String(n),'--kit1','volt:classic:MMMMSSLB','--redKit2','orca:classic:MMMMSSLB')
   for(const map of arenaIds)for(const seed of seeds)for(const entry of Object.keys(deployments)){
     const cfg={...c,map,entry,seed,redEntry:entry}
     const s=engine.createRaid(cfg)
     if(n===2){
      const alt=engine.createRaid({...cfg,redEntry:entry==='mask'?'left':'mask'})
      for(const i of [1,2])for(const k of ['x','y','z','yaw','vx','vy','vz'])assert.equal(s.p[i][k],alt.p[i][k])
     }
     for(const [i,a] of s.p.entries()){
       for(const b of s.p.slice(0,i))assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>90)
       for(let k=0;k<=300;k+=3){
         const x=a.x+a.vx*k/60,z=a.z+a.vz*k/60
         assert(a.y-Math.max(ground(x,z,map),map==='city'?roof(x,z,12):0)>=149.9,map+' '+entry+' '+seed)
         assert(!obstacle(x,a.y,z,map))
       }
     }
   }
 }
})
test('真人和外部脚本不套内置机动。多人、单机、非对称与余烬的掠阵录像可重算',async()=>{
 for(const [k,[blue,red]] of [[1,1],[1,3],[2,1],[2,2],[2,3],[3,1],[3,2],[3,3],[1,2],[2,0]].entries()){
   const c=await config('--team',String(blue),'--seconds','28','--seed',String(27216+k),
     ...(red?['--red',String(red),'--map',arenaIds[k%6]]:[]),...(red&&blue>1?['--entry','mask']:[]),...(red>1?['--redEntry','left']:[]))
   const pilots=Array.from({length:blue+red},(_,i)=>({id:red?i:i+1,source:pilot}))
   const {tape,row}=await play(engine,c,pilots,true)
   assert.equal(tape.format,'AA-R15C')
   validate(tape);assert.throws(()=>validate({...tape,format:'AA-R15B'}))
   assert(row.planes.every(p=>Number.isFinite(p.life)))
 }
})
test('二次切入需持续双目视。来弹、丢失目视、手动命令、开火时退出',()=>{
 const s=engine.createRaid({...pair,rivals:pair.rivals.slice(0,1)})
 const v=engine.senseRaid(s,2),a=v.self
 Object.assign(a,{x:0,y:1200,z:0,vy:0,speed:182,boost:15,yaw:0})
 Object.assign(v.allies[0],{x:600,y:1200,z:0})
 Object.assign(v.other,{x:650,y:1200,z:-380})
 Object.assign(v.allyStates[0],{visible:true,targetId:v.targetId})
 Object.assign(v,{time:0,visible:true,edge:3000,clearance:1000,terrainAhead:0,terrainFan:undefined,
  target:{range:750,right:.9,up:0},incomingTime:null,obstacleAhead:false})
 const base={thrust:.7},state={until:0,ready:0,heading:0}
 assert.equal(secondPass(v,base,state),base)
 v.time=5
 assert.equal(secondPass(v,base,state).radio?.tag,'二次切入')
 for(const risk of [{incomingTime:1.1},{order:'cover'},{visible:false},{clearance:100},{requests:[{kind:'help'}]}])
   assert.equal(secondPass({...v,...risk},base,{...state}),base)
 const shot={fire:true}
 assert.equal(secondPass(v,shot,state),shot)
})

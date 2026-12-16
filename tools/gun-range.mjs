// Deterministic four-gun range bench: tail-chase 400 / 700 / 1000 m against
// 1 / 3 / 6 G sustained target turns, comparing HUD lead tracking (previewFrame)
// and Ace AI with or without fine pointing limits over a 2.0-second burst. Reports hit rate and 2s damage.
// Usage (repo root):
//   node tools/gun-range.mjs [--mode=all|lead|bot|human|steady|loose] [--guns=classic,stream,heavy,laser]
import {gunAim,aimModes,phases} from './gun-aim.mjs'
import {parseArgs} from 'node:util'
import {create,step,sense,bot,relative,clamp,HZ,BRAIN} from '../src/core.ts'
import {trimStart,aimRequest} from '../src/aero.ts'
import {previewFrame} from '../src/lead.ts'
import {guns,gunIds} from '../src/catalog.ts'
import {travel} from '../src/projectiles.ts'

const {values:o}=parseArgs({options:{
  mode:{type:'string',default:'all'},
  guns:{type:'string',default:gunIds.join(',')}
}})
const selectedGuns=o.guns.split(',')
for(const id of selectedGuns)if(!Object.hasOwn(guns,id))throw Error('Unknown gun '+id)
const modes=o.mode==='all'?['lead','bot','human']:[o.mode]
for(const mode of modes)if(!['lead',...aimModes].includes(mode))throw Error('Unknown mode '+mode)

const profiles=[
  {name:'直飞(1G)',targetCmd:()=>({thrust:0})},
  {name:'3G转弯',targetCmd:()=>({right:0.35,up:0.02,thrust:0.35})},
  {name:'6G转弯',targetCmd:()=>({right:0.78,up:0.08,thrust:1.0,boost:true})},
]

function runCase(gunId,dist,profile,mode,phase){
  const aim=mode==='lead'?null:gunAim(mode,phase)
  const s=create(false,41,{
    physics:'realistic',map:'coast',
    blue:{jet:'falcon',gun:gunId,missile:'standard'},
    red:{jet:'falcon',gun:'classic',missile:'standard'}
  })
  const [a,b]=s.p
  // 2250 m is above coast cloud layer and below falconFlight's 2520 m ceiling dive.
  Object.assign(a,{x:0,y:2250,z:2000,yaw:0,speed:200})
  Object.assign(b,{x:0,y:2250,z:2000-dist,yaw:0,speed:200})
  trimStart(a);trimStart(b)
  let botCmd={}
  const burstTicks=2*HZ
  for(let t=0;t<burstTicks;t++){
    const tCmd=profile.targetCmd(t)
    let sCmd
    if(mode==='lead'){
      const leadPt=previewFrame(a,b)
      const rel=leadPt?relative(a,leadPt):relative(a,b)
      const req=aimRequest(a,clamp(rel.right,-0.83,0.83),clamp(rel.up,-0.35,0.35),true)
      sCmd={...req,thrust:0.4,fire:true}
    }else{
      if(t%BRAIN===0){
        const obs=sense(s,0),raw=aim(obs,bot(obs,'ace'))
        botCmd={...raw,missile:false,flare:false}
      }
      sCmd={...botCmd,fire:true}
    }
    step(s,[sCmd,tCmd])
  }
  for(let t=0;t<80&&s.projectiles.length;t++){
    step(s,[{thrust:0},profile.targetCmd(burstTicks+t)])
  }
  return {shots:a.shots,hits:a.hits,dmg:100-b.life}
}

for(const mode of modes){
  const n=mode==='lead'||mode==='bot'?1:phases
  const name=mode==='lead'?'预瞄跟随 (previewFrame)':mode==='bot'?'电脑夜枭 (bot ace)':`类人 ${mode} · ${n} 相位合计命中/发射，伤害取均值`
  console.log(`\n================ 瞄准模式: ${name} ================`)
  for(const gunId of selectedGuns){
    const g=guns[gunId]
    console.log(`\n【${g.name} ${gunId}】 伤=${g.damage} 间隔=${g.beat} 弹速=${travel[gunId]} 弹匣=${g.clip} 装填=${g.reload} 射程=${g.range}m`)
    console.log('  距离    直飞(1G)                 3G转弯                   6G转弯')
    let total=0,turns=0
    for(const dist of [400,700,1000]){
      const cells=profiles.map((p,i)=>{
        let hits=0,shots=0,dmg=0
        for(let phase=0;phase<n;phase++){
          const r=runCase(gunId,dist,p,mode,phase)
          hits+=r.hits;shots+=r.shots;dmg+=r.dmg
        }
        total+=dmg
        if(i)turns+=dmg
        return `${String(hits).padStart(3)}/${String(shots).padEnd(3)} ${(100*hits/shots).toFixed(1).padStart(5)}% ${(dmg/n).toFixed(1).padStart(5)}伤`
      })
      console.log(`  ${String(dist+'m').padEnd(6)}  ${cells.join('  |  ')}`)
    }
    console.log(`  平均伤害 ${(total/(9*n)).toFixed(2)} · 转弯靶 ${(turns/(6*n)).toFixed(2)}`)
  }
}

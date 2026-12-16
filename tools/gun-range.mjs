// Deterministic four-gun range bench: tail-chase 400 / 700 / 1000 m against
// 1 / 3 / 6 G sustained target turns, comparing HUD lead tracking (previewFrame)
// and Ace AI (bot ace) over a 2.0-second burst. Reports hit rate and 2s damage.
// Usage (repo root):
//   node tools/gun-range.mjs [--mode=all|lead|bot] [--guns=classic,stream,heavy,laser]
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
const modes=o.mode==='all'?['lead','bot']:[o.mode]

const profiles=[
  {name:'直飞(1G)',targetCmd:()=>({thrust:0})},
  {name:'3G转弯',targetCmd:()=>({right:0.35,up:0.02,thrust:0.35})},
  {name:'6G转弯',targetCmd:()=>({right:0.78,up:0.08,thrust:1.0,boost:true})},
]

function runCase(gunId,dist,profile,mode){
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
        const raw=bot(sense(s,0),'ace')
        botCmd={...raw,missile:false,flare:false}
      }
      sCmd={...botCmd,fire:true}
    }
    step(s,[sCmd,tCmd])
  }
  for(let t=0;t<80&&s.projectiles.length;t++){
    step(s,[{thrust:0},profile.targetCmd(burstTicks+t)])
  }
  const hits=a.hits,shots=a.shots,dmg=+(100-b.life).toFixed(1)
  return {shots,hits,hitRate:+(100*hits/Math.max(1,shots)).toFixed(1),dmg}
}

for(const mode of modes){
  console.log(`\n================ 瞄准模式: ${mode==='lead'?'预瞄跟随 (previewFrame)':'电脑夜枭 (bot ace)'} ================`)
  for(const gunId of selectedGuns){
    const g=guns[gunId]
    console.log(`\n【${g.name} ${gunId}】 伤=${g.damage} 间隔=${g.beat} 弹速=${travel[gunId]} 弹匣=${g.clip} 装填=${g.reload} 射程=${g.range}m`)
    console.log('  距离    直飞(1G)              3G转弯                6G转弯')
    for(const dist of [400,700,1000]){
      const cells=profiles.map(p=>{
        const r=runCase(gunId,dist,p,mode)
        return `${String(r.hits).padStart(2)}/${String(r.shots).padEnd(2)} ${String(r.hitRate+'%').padStart(6)} ${String(r.dmg+'伤').padStart(5)}`
      })
      console.log(`  ${String(dist+'m').padEnd(6)}  ${cells.join('  |  ')}`)
    }
  }
}

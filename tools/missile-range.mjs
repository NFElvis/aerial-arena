// Deterministic missile tracking range bench: tests active missiles across
// tail and 90-degree beam launches against 1/3/6/9 G sustained target turns,
// plus a shared-distance head-to-head turn-authority comparison (swift vs standard).
// Usage (repo root):
//   node tools/missile-range.mjs           (runs per-missile ranges + shared comparison)
//   node tools/missile-range.mjs --shared  (runs shared-distance comparison only)
import {create,step,HZ} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {missiles,minimumRange,seekerCone} from '../src/catalog.ts'

const sharedOnly=process.argv.includes('--shared')

const maneuvers=[
  {name:'1G直飞',cmd:()=>({thrust:0}),spd:200},
  {name:'3G转弯',cmd:()=>({right:0.35,up:0.02,thrust:0.4}),spd:200},
  {name:'6G转弯',cmd:()=>({right:0.78,up:0.08,thrust:1.0,boost:true}),spd:200},
  {name:'9G急转',cmd:()=>({right:1.0,up:0.75,thrust:1.0,boost:true}),spd:245},
]

function shot(missileId,range,aspect,man,delay=10){
  const s=create(false,41,{
    physics:'realistic',map:'coast',
    blue:{jet:'falcon',gun:'classic',missile:missileId},
    red:{jet:'falcon',gun:'classic',missile:missileId}
  })
  const [a,b]=s.p
  Object.assign(a,{x:0,y:3000,z:2000,yaw:0,speed:200})
  if(aspect==='tail'){
    Object.assign(b,{x:0,y:3000,z:2000-range,yaw:0,speed:man.spd})
  }else{
    // Beam 90 deg crossing from left to right (yaw = -PI/2 -> +x direction)
    Object.assign(b,{x:-60,y:3000,z:2000-range,yaw:-Math.PI/2,speed:man.spd})
  }
  trimStart(a);trimStart(b)
  a.lock=missiles[missileId].lock-1
  step(s,[{missile:true,thrust:0.4},{thrust:0.4}])
  if(!s.projectiles.length)return {launched:false}
  let ticks=0
  while(s.projectiles.length&&ticks<missiles[missileId].flight+5){
    const tCmd=ticks>=delay?man.cmd(ticks):{thrust:0.4}
    step(s,[{thrust:0.4},tCmd])
    ticks++
  }
  return {launched:true,hit:a.rocketHits>0,ticks}
}

const rangeSets={
  swift:[700,900,1100,1300,1500],
  standard:[900,1100,1300,1500,1800],
  horizon:[1300,1800,2400,3000,3600],
}
const sharedRanges=[900,1100,1300,1500]

if(!sharedOnly){
  console.log('=== 导弹确定性靶场：各弹种有效射程段命中率 (尾后 / 侧向90°) ===')
  for(const m of ['swift','standard','horizon']){
    const sp=missiles[m]
    console.log(`\n【${sp.name} ${m}】 伤害=${sp.damage} 锁定=${sp.lock}步(${(sp.lock/HZ).toFixed(2)}s) 冷却=${sp.cycle}步 捕获锥=${seekerCone(m)}rad 射程=${minimumRange(m)}-${sp.range}m 寿命=${sp.flight}步`)
    console.log(`  测试距离: ${rangeSets[m].join('/')}m (反应延迟 10 步 = 0.17s)`)
    for(const aspect of ['tail','beam']){
      const row=[]
      for(const man of maneuvers){
        let hits=0,valid=0
        const detail=[]
        for(const r of rangeSets[m]){
          const res=shot(m,r,aspect,man)
          if(!res.launched){detail.push('X');continue}
          valid++
          if(res.hit)hits++
          detail.push(res.hit?'●':'○')
        }
        row.push(`${man.name}:${hits}/${valid}(${Math.round(100*hits/Math.max(1,valid))}%,${detail.join('')})`)
      }
      console.log(`  ${aspect==='tail'?'尾后':'侧向'}: ${row.join(' | ')}`)
    }
  }
}

console.log('\n=== 同距直比 (900/1100/1300/1500m, 反应延迟 5 步): 雨燕 vs 青隼 过载追转能力 ===')
for(const m of ['swift','standard']){
  for(const aspect of ['tail','beam']){
    const row=[]
    for(const man of maneuvers){
      let hits=0
      const detail=[]
      for(const r of sharedRanges){
        const res=shot(m,r,aspect,man,5)
        if(res.hit)hits++
        detail.push(res.hit?'●':'○')
      }
      row.push(`${man.name}:${hits}/${sharedRanges.length}(${detail.join('')})`)
    }
    console.log(`  ${missiles[m].name}(${aspect==='tail'?'尾后':'侧向'}): ${row.join(' | ')}`)
  }
}

// 苍穹竞技场 R11 · 双翼。把同一份文件放入任一机位。
// v.id 是队内机号。对方的 0、4、5 是稳定的目标编号，不能用数组下标代替。
// 电台 data = [目标编号, 已发射, 机况, 剩余导弹]，队内使用相同约定。
let dodgeTo=0, turn=0, requestTo=0, shotAt=-10, lastId=-1, previous=null
const clip=x=>Math.max(-1,Math.min(1,x))
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
function pilot(v){
  const a=v.self, mates=v.allies, contacts=v.enemies||[], id=v.id
  const lead=id===1, wing=id===2?-1:1
  const t=v.time, danger=v.incomingTime??99, w=v.warning
  const near=Math.min(v.clearance,a.y-v.terrainAhead)
  const help=mates.find(b=>b.underThreat||b.radio?.intent==='evade'&&t-(b.radio.sentAt??b.radio.tick)/60<1.5)
  const leader=mates.find(b=>b.id===1)
  // 一秒内保留已发的求援。优先看射界与锁定成本，同队不会因电台而反复换目标。
  let score=-Infinity, chosen=v.targetId
  for(const e of contacts){
    let q=e.visible?6-Math.min(3,e.range/1400)-Math.hypot(e.right*Math.cos(a.pitch),e.up):e.shared?1:-1
    if(e.id===v.targetId)q+=v.locked?1.45:.58
    if(e.life<=30)q+=.73
    if(help&&help.radio?.data?.[0]===e.id)q+=.95
    if(!lead&&leader?.radio?.data?.[0]===e.id)q+=v.order==='split'?-.38:.58
    if(e.visible&&e.range<960&&Math.abs(e.right)<.45)q+=.92
    if(q>score){score=q;chosen=e.id}
  }
  if(lastId!==v.targetId||!v.visible)previous=null
  lastId=v.targetId
  const switching=chosen!==v.targetId
  const r=v.target,d=r.range, b=v.other, boss=v.boss
  const burst=v.bursts?.some(q=>{
    const sec=q.ticks/60
    return Math.hypot(q.x-a.x-a.vx*sec,q.y-a.y-a.vy*sec,q.z-a.z-a.vz*sec)<q.radius+18
  })
  const beam=w?.kind==='lance'&&w.ticks<44
  const fan=w?.kind==='salvo'&&w.ticks<47
  if(burst||beam||fan||danger<1.1||w?.kind==='frost'&&w.ticks<25){
    if(t>=dodgeTo)turn=Math.abs(a.bank)>.31?-Math.sign(a.bank):wing
    dodgeTo=t+(beam?.75:burst?.49:.27);requestTo=t+1.9
  }
  const order=lead&&mates.length?(t<requestTo?'cover':d>2050?'split':'attack'):undefined
  const msg=(intent,tag,launch=0)=>({intent,tag,data:[chosen,launch,Math.ceil(a.life),a.rockets]})
  const c={targetId:v.mode==='battle'?chosen:undefined,order,thrust:.85,flare:danger<.62&&a.flares>0&&!a.flareCD}
  if(near<220+Math.max(0,-a.vy)*2||v.obstacleAhead)return {...c,up:1,thrust:1,radio:msg('evade','拉起避障')}
  if(t<dodgeTo)return {...c,right:turn,up:(a.vy<0&&near>680?-.38:.52)-a.pitch,boost:a.speed<230&&a.boost>12,radio:msg('evade','规避中，请掩护')}
  if(!v.visible){
    const data=v.allySight||v.lastSeen
    if(data){
      const dx=data.x-a.x,dy=data.y-a.y,dz=data.z-a.z
      return {...c,right:wrap(a.yaw-Math.atan2(-dx,-dz))*1.4,up:Math.atan2(dy,Math.hypot(dx,dz))-a.pitch,
        radio:msg('regroup',v.allySight?'按友机航迹接敌':'重接目视')}
    }
    return {...c,right:wing*(t<19?.1:.46),up:(t<19?.38:.12)-a.pitch,radio:msg('regroup','搜索空域')}
  }
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const blocking=mates.some(p=>{
    const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z,f=(x*dx+y*dy+z*dz)/Math.max(1,d*d)
    return f>0&&f<1.08&&Math.hypot(x-f*dx,y-f*dy,z-f*dz)<52
  })
  const escort=boss?.charging&&boss.aimingAt&&boss.aimingAt!==id
  const offset=Math.abs(r.right)>.72
  const goal=d>1700?(lead?173:211):offset?152:Math.max(138,Math.min(260,b.speed+(d-(help||escort?260:388))*.17))
  c.thrust=clip(.35+.028*(goal-a.speed)+.34*a.load)
  c.boost=a.speed<goal-21&&a.boost>17
  if(!lead&&leader&&v.order==='split'&&d>2300&&Math.hypot(leader.x-a.x,leader.z-a.z)<790)
    return {...c,right:.59*wing,up:dy/960-a.pitch*1.5,radio:msg('flank',wing<0?'左路分进':'右路分进')}
  if(offset||d<98||mates.some(p=>p.id<id&&Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)<86))
    return {...c,right:offset?r.right*2:wing,up:dy/750-a.pitch*1.48,radio:msg('clear','让开射线')}
  // 以相对速度估算提前量。光束只补偿操纵延迟，不加弹丸飞行时间。
  const speed=v.muzzleSpeed||Infinity
  let dt=d/speed,x=dx,y=dy,z=dz
  const target=boss?.ventTicks?v.subsystems?.find(p=>p.id==='engine'):null
  const sample=previous&&t-previous.t<.16?previous:null
  for(let k=0;k<3;k++){
    const sec=dt+.137,curve=sample?.2*sec*sec/Math.max(.08,t-sample.t):0
    x=(target?target.x-a.x:dx)+(b.vx-a.vx)*sec+curve*(b.vx-(sample?.x??b.vx))
    y=(target?target.y-a.y:dy)+(b.vy-a.vy)*sec+curve*(b.vy-(sample?.y??b.vy))
    z=(target?target.z-a.z:dz)+(b.vz-a.vz)*sec+curve*(b.vz-(sample?.z??b.vz))
    dt=Math.hypot(x,y,z)/speed
  }
  previous={t,x:b.vx,y:b.vy,z:b.vz}
  const yaw=wrap(a.yaw-Math.atan2(-x,-z)),up=Math.atan2(y,Math.hypot(x,z))-a.pitch
  const otherShot=mates.some(p=>p.radio?.data?.[0]===chosen&&p.radio?.data?.[1]===1)
  const missile=!switching&&!blocking&&v.locked&&d>160&&d<(lead?3020:2490)&&!a.recycle&&t-shotAt>1.1&&(!otherShot||d<1000)
  if(missile)shotAt=t
  return {...c,pointer:{right:yaw*1.65,up:up*1.65},missile,
    fire:!blocking&&!switching&&d<(a.gun==='heavy'?1350:1050)&&Math.hypot(yaw*Math.cos(a.pitch),up)<.073+6/d,
    reload:a.gun!=='laser'&&a.ammo<6&&d>1620,
    radio:msg(escort||help?'cover':'engage',escort?'掩护，打断蓄力':help?'正在接应':missile?'导弹离架':'进入攻击',missile?1:0)}
}

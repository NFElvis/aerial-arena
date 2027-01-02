// 越岭 · 双机分层突入。将 layered 改为 false 即可跳过分层，用同一套交战程序做对照。
// 两机建议飞萤、猎隼、PPDDSSFF，首选叠羽。只读取公开观察和队友请求。
const layered=true
const {hypot,atan2,sin,cos,abs,min,max,sign}=Math
const limit=(v,lo=-1,hi=1)=>min(hi,max(lo,v))
const angle=r=>atan2(sin(r),cos(r))
const steer=(p,x,z)=>angle(p.yaw+atan2(x,-z))
const distance=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const miss=(p,r,u)=>hypot(r*max(.22,cos(p.pitch)),u)
const glyph={twin:'D',swift:'S',standard:'M',horizon:'L',comet:'R',nova:'N'}
const reach={twin:2400,swift:1490,standard:2810,horizon:4000,comet:2660,nova:1640}
let startYaw,startHeight,merged=false,old,bankSide=0,avoidSide=0,avoidUntil=-5
let cold=false,lastHelp=-10,dodgeAt=-12,dodgeDir=0

// 两机选同一个有利目标，已经获得开火窗口时可以自行转换。
// side 的正方向是右侧。公开观察里队友和敌人的目标编号范围不同。
function choose(v){
  const p=v.self
  let top=-100,victim,cover=false,rear=false
  for(const b of v.enemies){
    if(!b.visible){
      const rating=b.shared?-3:-10
      if(rating>top){victim=b;top=rating}
      continue
    }
    const cone=miss(p,b.right,b.up)
    const points=(m,d)=>((m.x-b.x)*b.vx+(m.y-b.y)*b.vy+(m.z-b.z)*b.vz)/max(1,d*b.speed)
    if(b.range<1100&&points(p,b.range)>.87&&cone>1.91)rear=true
    const direct=b.range<1150&&cone<.18
    let score=10-.001*min(5000,b.range)-1.6*cone+3.8*(1-b.life/b.maxLife)
    if(v.targetId===b.id)score+=v.locked?1.19:.47
    if(direct)score+=3
    if(b.range<130&&cone>1)score-=2
    let assist=0
    for(const m of v.allies){
      const d=distance(m,b),tracking=m.targetId===b.id&&m.visible
      const tail=(m.x-b.x)*m.vx+(m.y-b.y)*m.vy+(m.z-b.z)*m.vz
      if(d<1750&&tail>0&&points(m,d)>.76)assist=max(assist,2.33)
      if(tracking)assist=max(assist,m.locked ? .97:.48)
    }
    for(const q of v.requests||[])if(q.targetId===b.id)assist=max(assist,q.kind==='focus'?2:1.1)
    score+=assist
    if(score>top){victim=b;top=score;cover=assist>2}
  }
  return {victim,cover,rear}
}

function clear(v,b){
  const p=v.self
  let open=true
  for(const m of [...v.allies,...v.enemies]){
    const ally=m.id>=1&&m.id<=3
    if(!ally&&!m.visible)continue
    const x=m.x-p.x,y=m.y-p.y,z=m.z-p.z,u=m.vx-p.vx,w=m.vy-p.vy,s=m.vz-p.vz
    const t=-(x*u+y*w+z*s)/max(1,u*u+w*w+s*s)
    if(t>0&&t<.69&&(!ally||m.id<v.id)&&hypot(x+u*t,y+w*t,z+s*t)<(ally?42:26)){
      if(v.time>=avoidUntil)avoidSide=ally&&x*cos(p.yaw)-z*sin(p.yaw)>0?-1:1
      avoidUntil=v.time+.4
    }
    if(ally&&b?.visible){
      const dx=-sin(p.yaw)*cos(p.pitch),dy=sin(p.pitch),dz=-cos(p.yaw)*cos(p.pitch)
      const along=x*dx+y*dy+z*dz
      if(along<0||along>max(1380,b.range+40))continue
      const dt=along/(v.muzzleSpeed||1410)
      for(const k of [0,dt])if(hypot(x+u*k-dx*along,y+w*k-dy*along,z+s*k-dz*along)<43)open=false
    }
  }
  return open
}

// 使用前后两次目视的速度差，按弹丸自己的相对初速解飞行时间。
function follow(v,b){
  const p=v.self,t=v.time,dt=old&&b.id===old.id?t-old.t:1
  const a=dt>.16?0:1/max(.05,dt)
  const ax=a?(b.vx-old.x)*a:0,ay=a?(b.vy-old.y)*a:0,az=a?(b.vz-old.z)*a:0
  old={t,id:b.id,x:b.vx,y:b.vy,z:b.vz}
  let x=b.x-p.x,y=b.y-p.y,z=b.z-p.z
  const speed=v.muzzleSpeed||Infinity
  for(let i=0;i<3;i++){
    const tau=.125+hypot(x,y,z)/speed
    const correction=.41*tau*tau/(1+.33*tau*tau)
    x=b.x-p.x+(b.vx-p.vx)*tau+correction*ax
    y=b.y-p.y+(b.vy-p.vy)*tau+correction*ay
    z=b.z-p.z+(b.vz-p.vz)*tau+correction*az
  }
  const r=steer(p,x,z),u=atan2(y,hypot(x,z))-p.pitch
  return {r,u,err:miss(p,r,u)}
}

function flySection(v){
  const {self:p,time:t,id,allies,terrainFan:fan}=v
  if(startYaw===undefined){startYaw=p.yaw;startHeight=p.y}
  const {victim:b,cover,rear}=choose(v),open=clear(v,b)
  const seen=b?.visible,d=seen?b.range:Infinity
  // 看见逼近的敌机就解除分层。局部丢失目视时不重复飞起始航线。
  if(d<4080||t>=11||v.enemies.some(o=>o.visible&&o.range<2230))merged=true
  const high=id===2,side=high?-1:1,slope=p.pitch
  const eta=v.incomingTime??100
  const c={thrust:1,flare:eta<(v.incomingType==='twin' ? .81:.57)&&p.flares>0&&!p.flareCD}
  if(v.mode==='battle'&&b)c.targetId=b.id
  const report=(intent,tag)=>{
    if(allies.length)c.radio={intent,tag,data:[b?.id??v.targetId,c.missile?1:0,p.life,p.rockets]}
    return c
  }
  if(allies.length&&t-lastHelp>5&&v.requests){
    if(rear)c.request='help'
    else if(seen&&b.life<50&&d<1550)c.request='focus'
    if(c.request)lastHelp=t
  }
  const near=max(v.terrainLanes?.center||0,fan?.center.near??v.terrainAhead)
  const room=min(v.clearance,p.y-near)
  const sink=max(0,-p.vy)
  if(v.obstacleAhead||room<115+sink*1.92||p.y-v.terrainAhead<82+sink||fan?.center.eta&&fan.center.eta<2.62){
    c.up=1
    if(fan&&abs(fan.right.near-fan.left.near)>180)c.right=fan.right.near>fan.left.near?-.35:.35
    return report('regroup','越障')
  }
  if(t<avoidUntil){
    c.up=.78;c.right=avoidSide
    return report('clear','避让')
  }

  if(seen&&b.id===v.targetId&&open&&p.rockets){
    if(p.stock&&!p.lock&&!p.salvo){
      const list=d>2600?['horizon','comet','standard']:d>1650?['twin','standard','comet']:['swift','twin','nova']
      const choice=list.find(k=>p.stock.includes(glyph[k]))
      if(choice&&choice!==p.missile)c.select=choice
    }
    if(!c.select&&!p.recycle&&(v.locked||p.lock>=31)&&d>105&&d<reach[p.missile])c.missile=!allies.some(m=>distance(m,b)<94)
  }
  const alert=v.warning&&v.warning.ticks<38
  if(eta<1.34||alert){
    if(t>=dodgeAt+.35)dodgeDir=abs(p.bank)>.24?-sign(p.bank):side
    dodgeAt=t
  }
  if(t<dodgeAt+.31){
    c.right=dodgeDir;c.up=room>580&&p.vy<4?-.56:.76
    c.boost=p.boost>9&&p.speed<200
    return report('evade','摆脱来弹')
  }

  // 低位机循谷加速，在前方三条扫描航迹中选择较低的一条。
  // 高位机错后一小段，取得俯冲余量。接近后解除队形，按当前局势接战。
  const mark=seen?b:b?.shared||v.allySight||v.lastSeen
  if(layered&&!merged&&allies.length){
    let r=mark?steer(p,mark.x-p.x,mark.z-p.z):angle(p.yaw-startYaw)
    const crest=fan?.center.crest??v.terrainAhead
    let wanted=max(crest+215,startHeight+710)
    if(!high){
      if(fan&&crest>p.y-120){
        const delta=fan.left.crest-fan.right.crest
        if(min(fan.left.crest,fan.right.crest)+75<crest)r+=limit(delta*.0013,-.58,.58)
      }
      wanted=max(near+195,crest+134,p.y-v.clearance+200)
    }
    c.right=1.94*r
    c.up=limit((wanted-p.y)*.00182-1.62*slope,-.48,.84)
    c.thrust=high?1:limit(.43+(230-p.speed)*.03)
    c.boost=high&&p.speed<178&&p.boost>16
    return report(high?'flank':'bait',high?'高位接应':'低空突入')
  }
  if(!seen){
    c.right=mark?1.8*steer(p,mark.x-p.x,mark.z-p.z):t<17?1.5*angle(p.yaw-startYaw):.8*side
    c.up=mark?limit((mark.y-p.y)/1050-1.67*slope,-.4,.59):.29-1.6*slope
    return report('regroup','搜索')
  }

  if(rear&&p.hitAge<.5&&p.speed>105){
    c.right=abs(p.bank)>.18?-sign(p.bank):side
    c.up=room>480&&p.vy>0?-.9:.87
    c.boost=p.boost>10&&p.speed<180
    return report('evade','反切')
  }
  const diff=miss(p,b.right,b.up),turn=abs(b.right)>.79||d<95
  const closing=-((b.x-p.x)*(b.vx-p.vx)+(b.y-p.y)*(b.vy-p.vy)+(b.z-p.z)*(b.vz-p.vz))/max(1,d)
  const goal=turn?142:closing>190&&d>1100?184:limit(b.speed+(d-305)*.18,140,265)
  c.thrust=limit(.43+(goal-p.speed)*.029+.35*p.load)
  c.boost=p.boost>9&&p.speed<goal-20
  c.flaps=diff>.38&&p.speed>123&&p.speed<212
  if(turn){
    if(abs(b.right)<2.54||!bankSide)bankSide=sign(b.right)||side
    c.right=abs(b.right)<2.54?b.right*1.95:bankSide
    c.up=limit((b.y-p.y)/920-1.38*slope,-.54,.63)
    return report(rear?'evade':'engage',rear?'拖带':'转入')
  }
  const aim=follow(v,b)
  c.pointer={right:aim.r*1.78,up:aim.u*1.78}
  const beam=p.gun==='laser',spin=p.gun==='stream'
  cold=p.heat>=(beam?94:89)||cold&&p.heat>(beam?73:50)
  const tol=spin&&p.spinUp<12 ? .2:beam ? .051:.062
  c.fire=open&&!cold&&b.id===v.targetId&&d<(beam?1110:spin?1050:1320)&&aim.err<tol+7/d
  c.pod=open&&!!v.loadout.pod&&d<970
  c.reload=!beam&&d>1470&&p.ammo<v.loadout.clip*.3
  const dive=p.y-b.y>310&&slope<-.12
  return report(cover?'cover':'engage',cover?'清尾':dive?'俯冲截击':c.missile?'发射':'压近')
}

// 低速缠斗落后时主动承担一次风险。甩开同一圆周，加速转回。
// 有僚机时更早换位。全部条件来自本机的公开观察。
const breakOrbit=true
let extendUntil=0,nextPass=0,arcStart=0
function pilot(v){
  const c=flySection(v),a=v.self,t=v.time,e=v.other
  if(!breakOrbit||v.mode!=='battle'||!v.visible||v.target.range>1150){
    arcStart=t
    return c
  }
  const unsafe=v.obstacleAhead||v.edge<1750||a.stalled||v.clearance<190||
    a.y-Math.max(v.terrainAhead,v.terrainFan?.center.crest??0)<205||a.y>3700||(v.incomingTime??20)<1.75
  if(unsafe){extendUntil=0;return c}
  if(Math.abs(a.bank)<.6||Math.abs(a.vy)>45||a.speed>172)arcStart=t
  const losing=a.life<=e.life||v.allies.length>0
  if(t>nextPass&&t-arcStart>(losing?7:17)&&e.hitAge>7&&a.hitAge>3&&Math.abs(v.target.right)>.51&&!c.fire&&!c.missile){
    extendUntil=t+(v.allies.length?2.4:1.9)
    nextPass=t+10
  }
  if(t<extendUntil){
    const low=v.clearance<390||a.y-v.terrainAhead<360
    return {right:-.27*Math.sign(a.bank),up:(low?.32:-.34)-a.pitch*1.65,thrust:1,boost:a.boost>5,
     flaps:false,targetId:v.targetId,flare:c.flare,
     ...(v.allies.length?{request:'help',radio:{intent:'bait',tag:'脱圈接应'}}:{})}
  }
  return c
}

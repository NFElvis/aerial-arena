// 疾矢 · R14 / R15 公开程序。各机位独立运行，普通对战和余烬共用。
// 成对比较时工具只切换下列预先定义的打法，不读种子、不共享内存。
const tactic='press'
const {sin,cos,atan2,hypot,abs,min,max,sign}=Math
const clamp=(x,a=-1,b=1)=>max(a,min(b,x))
const wrap=x=>atan2(sin(x),cos(x))
const heading=(a,x,z)=>wrap(a.yaw-atan2(-x,-z))
const error=(a,r,u)=>hypot(r*max(.25,cos(a.pitch)),u)
const cards={standard:'M',swift:'S',horizon:'L',comet:'R',twin:'D',nova:'N'}
let course,previous,heatPause=false,breakUntil=0,breakSide=1,turnSide=0
let lastCall=-8,lastShot=-5,firstSeen,formUntil=0,opposition=0,orbitSide=0
let crossing=0,crossSide=1,duck=false,arcEnd=0,arcSide=0

// 用双方公开地速与相对方位判断尾后威胁。区分追兵和迎面交会。
function danger(e,m){
  const x=m.x-e.x,y=m.y-e.y,z=m.z-e.z,d=max(1,hypot(x,y,z))
  const nose=(x*e.vx+y*e.vy+z*e.vz)/(d*max(1,e.speed))
  const tail=(x*m.vx+y*m.vy+z*m.vz)/(d*max(1,m.speed))
  return clamp((nose-.7)*3.5,0,1)*clamp((tail+.18)*1.6,0,1)*clamp((2050-d)/1030,0,1)
}
function pick(v){
  const a=v.self,team=v.allies
  let target,score=-Infinity,threat=0,support=false,focus=false
  for(const e of v.enemies){
    const same=e.id===v.targetId
    if(!e.visible){
      const q=(same?.15:0)+(e.shared?1:0)
      if(q>score){target=e;score=q;support=focus=false}
      continue
    }
    const off=error(a,e.right,e.up),d=e.range,ready=d<1100&&off<.22
    const behind=danger(e,a)
    threat=max(threat,behind)
    let q=10-1.57*off-min(d/1160,4)+(same?v.locked?1.04:.54:0)+
      (ready?2.7:0)+2.25*(1-e.life/e.maxLife)+(d<120&&off>.7?-2:0)
    let cover=0,call=0,others=0
    for(const m of team){
      const task=v.requests?.find(p=>p.from===m.id)
      const risk=danger(e,m)
      const help=task?.kind==='help'||m.underThreat||m.radio?.intent==='evade'
      const assist=task?.kind==='focus'&&task.targetId===e.id
      const aimed=m.visible&&m.targetId===e.id
      if(aimed)others++
      const wing=m.id===v.leaderId&&v.order==='cover'
      cover=max(cover,risk*(help||wing?3.5:2.35)+(help&&(task?.targetId===e.id||aimed)?.73:0))
      call=max(call,assist?2.55:aimed&&m.locked&&v.order!=='split'?.78:0)
    }
    q+=max(cover,call)
    if(others>=2&&!ready)q-=2
    if(others===1&&v.order==='split'&&d>1850&&!cover&&!call)q-=.7
    if(q>score){score=q;target=e;support=cover>.7;focus=call>2}
  }
  return {target,threat,support,focus}
}

// 交会时按相对航迹预测最小间距。友机让高序号先闪，迎面相遇各向右让。
function lanes(v,e){
  const a=v.self
  let free=true
  for(const m of [...v.allies,...v.enemies.filter(o=>o.visible)]){
    const friend=m.id>=1&&m.id<=3
    const x=m.x-a.x,y=m.y-a.y,z=m.z-a.z,vx=m.vx-a.vx,vy=m.vy-a.vy,vz=m.vz-a.vz
    const vv=max(1,vx*vx+vy*vy+vz*vz),time=-(x*vx+y*vy+z*vz)/vv
    if(time>0&&time<(friend?.72:.54)&&(!friend||v.id>m.id)&&
        hypot(x+vx*time,y+vy*time,z+vz*time)<(friend?42:25)){
      if(crossing<=v.time){
        crossSide=friend&&x*cos(a.yaw)-z*sin(a.yaw)>0?-1:1
        duck=friend&&y>0&&v.clearance>460&&a.y-v.terrainAhead>415
      }
      crossing=v.time+min(.46,time+.12)
    }
    if(!friend||!e?.visible)continue
    const dx=e.x-a.x,dy=e.y-a.y,dz=e.z-a.z
    const along=(x*dx+y*dy+z*dz)/max(e.range,1)
    if(along<-25||along>max(1380,e.range+35))continue
    const lag=v.muzzleSpeed?along/v.muzzleSpeed:0
    for(const dt of [.05,.05+lag]){
      const px=x+dt*vx,py=y+dt*vy,pz=z+dt*vz
      const prop=(px*dx+py*dy+pz*dz)/max(1,e.range**2)
      if(hypot(px-dx*prop,py-dy*prop,pz-dz*prop)<44)free=false
    }
  }
  return free
}

// 仅使用连续两帧目视估算转弯加速度，远距时衰减外推。
// 每轮重新估计相对位移，包含飞机传给弹丸的初速度。
function track(a,e,hit,speed,t){
  const sample=previous&&previous.id===e.id&&t-previous.t<.16?previous:null
  previous={id:e.id,t,x:e.vx,y:e.vy,z:e.vz}
  const tau=speed===Infinity?.14:.137
  let flight=e.range/speed,x,y,z
  for(let i=0;i<3;i++){
    const dt=tau+flight
    const gain=sample?.35*dt*dt/((1+dt*dt*.43)*max(t-sample.t,.08)):0
    x=hit.x-a.x+dt*(e.vx-a.vx)+(sample?gain*(e.vx-sample.x):0)
    y=hit.y-a.y+dt*(e.vy-a.vy)+(sample?gain*(e.vy-sample.y):0)
    z=hit.z-a.z+dt*(e.vz-a.vz)+(sample?gain*(e.vz-sample.z):0)
    flight=hypot(x,y,z)/speed
  }
  const r=heading(a,x,z),u=atan2(y,hypot(x,z))-a.pitch
  return {r,u,off:error(a,r,u)}
}

// 稳定的远距离锁定留给长空。近距离优先用雨燕、叠羽。
// 是否能发射和实际命中均由游戏判定。
function rails(v,e,cmd,free){
  const a=v.self,d=e.range
  if(!a.rockets||!a.stock||v.targetId!==e.id)return
  if(!a.lock&&!a.salvo){
    const order=d>3150?['horizon','comet']:d<1420?['swift','twin','nova']:['comet','standard','twin']
    const select=order.find(c=>a.stock.includes(cards[c]))
    if(select&&select!==a.missile){cmd.select=select;return}
  }
  if(!free||(!v.locked&&a.lock<30)||a.recycle||v.time-lastShot<.8)return
  const since=v.allies.some(m=>m.radio?.data?.[0]===e.id&&m.radio.data[1]===1&&
      v.time-(m.radio.sentAt??m.radio.tick)/60<.25)
  const reach={standard:2860,swift:1760,nova:1680,comet:3330,horizon:4650,twin:2280}[a.missile]||2600
  if(d>107&&d<reach&&(!since||d<1020||v.boss)){
    cmd.missile=true
    lastShot=v.time
  }
}

function pilot(v){
  const {self:a,id,time:t,allies,warning,boss}=v,lead=id===(v.leaderId??1)
  const wing=id===2?-1:1
  const {target:e,threat,support,focus}=pick(v),free=lanes(v,e)
  opposition=max(opposition,v.enemies.length)
  const desired=e?.id??v.targetId
  const eta=v.incomingTime??99,terrain=v.terrainFan?.center
  const close=min(v.clearance,a.y-(terrain?.near??v.terrainAhead))
  if(course===undefined)course=a.yaw
  if(e?.visible&&firstSeen===undefined){firstSeen=t;formUntil=t+8}
  const c={thrust:.94,flare:eta<(v.incomingType==='twin'?.85:.57)&&a.flares>0&&!a.flareCD}
  if(v.mode==='battle')c.targetId=desired
  const reply=(intent,tag)=>{
    if(allies.length)c.radio={intent,tag,data:[desired,c.missile?1:0,Math.ceil(a.life),a.rockets]}
    return c
  }
  const pressured=threat>.57||eta<1.1
  if(allies.length){
    if(lead&&t-lastCall>=4){
      const order=pressured?'cover':!e?.visible||t<formUntil&&e.range>1950?'split':'attack'
      if(order!==v.order)c.order=order
    }
    if(v.requests&&t-lastCall>5.4){
      if(pressured)c.request='help'
      else if(lead&&e?.visible&&e.range<1680&&(e.life<53||e.right**2+e.up**2<.1))c.request='focus'
      if(c.request)lastCall=t
    }
  }
  const burst=v.bursts?.some(b=>{
    const sec=b.ticks/60
    return hypot(b.x-a.x-a.vx*sec,b.y-a.y-a.vy*sec,b.z-a.z-a.vz*sec)<b.radius+25
  })
  const emergency=burst||warning?.kind==='lance'&&warning.ticks<46||
    warning?.kind==='salvo'&&warning.ticks<34||warning?.kind==='frost'&&warning.ticks<20
  if(eta<(tactic==='brace'?1.36:1.05)||emergency){
    if(breakUntil<=t)breakSide=abs(a.bank)>.23?-sign(a.bank):wing
    breakUntil=t+(emergency?.5:.28)
  }
  if(v.obstacleAhead||v.clearance<122+1.9*max(0,-a.vy)||close+min(42,a.vy)<118||
     terrain?.eta&&terrain.eta<2.6&&a.vy<5){
    c.thrust=1;c.up=1
    return reply('regroup','避障拉起')
  }
  if(crossing>t){
    c.right=crossSide;c.up=duck?-.8:.96
    return reply('clear','错开')
  }
  if(e?.visible)rails(v,e,c,free)
  if(t<breakUntil){
    c.right=breakSide;c.up=(a.vy<0&&close>620?-.59:.72)-a.pitch
    c.boost=a.speed<219&&a.boost>11
    return reply('evade','规避中')
  }
  // 尝试把领先转成脱离机会。倒计时依旧由游戏按双方剩余机况结算。
  if(tactic==='kite'&&v.mode==='battle'&&opposition){
    const margin=(a.life+allies.reduce((s,m)=>s+m.life,0))/v.teamSize-
      v.enemies.reduce((s,m)=>s+m.life,0)/opposition
    if(margin>=8&&(!e?.visible||e.range>1150||abs(e.right)>.61)){
      const center=heading(a,-a.x,-a.z)
      if(!orbitSide)orbitSide=sign(center)||wing
      const angle=orbitSide*clamp(1.55+(v.edge-3100)*.00037,.4,2.15)
      c.right=wrap(center-angle)*1.55
      c.up=clamp((2120-a.y)/850-a.pitch*1.8,-.38,.51)
      c.thrust=1;c.boost=a.boost>12&&a.speed<340
      return reply('bait','拉开距离')
    }
  }
  if(!e?.visible){
    const b=e?.shared||v.allySight||v.lastSeen
    if(b){
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
      c.right=1.65*heading(a,x,z);c.up=.14+1.6*(atan2(y,hypot(x,z))-a.pitch)
    }else{
      c.right=firstSeen===undefined&&t<18?wrap(a.yaw-course)+(lead?0:wing*.053):wing*.71
      c.up=(a.y<1540?.37:.03)-1.67*a.pitch
    }
    return reply('regroup',b?'重接敌':'搜索')
  }
  const d=e.range,off=error(a,e.right,e.up)
  const fast=tactic==='rush',brace=tactic==='brace',long=tactic==='long'
  const curve=tactic==='curve',hook=tactic==='hook'
  const dx=e.x-a.x,dy=e.y-a.y,dz=e.z-a.z
  const closure=-((e.vx-a.vx)*dx+(e.vy-a.vy)*dy+(e.vz-a.vz)*dz)/max(1,d)
  const head=closure>185&&off<.57
  const captain=allies.find(m=>m.id===(v.leaderId??1))
  if(captain&&!support&&!focus&&v.order==='split'&&d>2540&&
      hypot(a.x-captain.x,a.z-captain.z)<815&&t<formUntil){
    c.right=.47*wing;c.up=dy/1260+.13*wing-a.pitch*1.46
    return reply('flank',wing<0?'左分进':'右分进')
  }

  // 有高度和速度才侧切退出。边界或来弹打断时将控制权交给上方的安全逻辑。
  if(tactic==='long'&&head&&d>1850&&d<2980&&a.recycle>64&&v.edge>2100&&t>=arcEnd+6){
    arcSide=wing;arcEnd=t+2.3
  }
  if(brace&&head&&d>950&&d<1440&&v.edge>1300&&t>=arcEnd+6){
    arcSide=abs(a.bank)>.21?-sign(a.bank):wing
    arcEnd=t+.9
  }
  if(t<arcEnd){
    c.right=arcSide;c.up=(a.vy>0&&close>575?-.52:.46)-a.pitch;c.boost=a.boost>14
    return reply('bait','侧切转入')
  }
  if(tactic==='cut'&&d>1400&&closure<140&&v.edge>1300){
    const dt=clamp((d-850)/max(a.speed,150),.8,5.2)
    c.thrust=1;c.boost=a.boost>12&&a.speed<305
    const x=dx+e.vx*dt,y=dy+e.vy*dt,z=dz+e.vz*dt
    c.pointer={right:heading(a,x,z)*1.57,up:1.5*(atan2(y,hypot(x,z))-a.pitch)}
    return reply('engage','提前截击')
  }
  // 大半径保速和抢内圈两种对照。分开记录，避免把飞行员偏好当成机体性能。
  const entry=curve?225:hook?153:fast?281:long?214:lead?187:163
  const inTurn=abs(e.right)>.79||d<88
  const turnSpeed=curve?184:hook?128:fast?190:brace?151:139
  const chase=clamp(e.speed+(d-(support?276:353))*.18,curve?177:hook?127:fast?182:141,fast?319:254)
  const goal=inTurn?turnSpeed:head&&d>1030?entry:chase
  c.thrust=clamp(.41+.029*(goal-a.speed)+.36*a.load)
  c.boost=a.speed<goal-21&&a.boost>10
  c.flaps=off>.38&&a.speed>128&&a.speed<211
  if(curve)c.flaps=false
  if(hook&&d<1360&&a.speed>120)c.flaps=true
  if(inTurn){
    if(abs(e.right)<2.65||!turnSide)turnSide=sign(e.right)||wing
    c.right=abs(e.right)>2.65?turnSide:e.right*1.86
    c.up=clamp(dy/1130-a.pitch*1.39,-.56,.53)
    if(curve){c.right=.82*clamp(c.right);c.up=clamp(c.up,-.36,.34)}
    return reply(pressured?'evade':'engage',pressured?'摆脱追击':'抢弯')
  }
  const part=boss?.ventTicks&&v.subsystems?.find(p=>p.id==='engine'&&p.exposed)
  const point=track(a,e,part||e,v.muzzleSpeed||Infinity,t)
  const intercept=clamp(.12*dy/max(d,1),-.08,.08)
  c.pointer={right:1.68*point.r,up:1.68*point.u+(d>1550?intercept:0)}
  const laser=a.gun==='laser',stream=a.gun==='stream'
  if(laser)heatPause=a.heat>=95||heatPause&&a.heat>79
  if(stream)heatPause=a.heat>=88||heatPause&&a.heat>50
  const reach=laser?1090:stream?980:a.gun==='heavy'?1360:1160
  const warm=stream&&(a.spinUp??0)<14
  const cone=warm?.19:laser?.053:a.gun==='heavy'?.05:.064
  c.fire=free&&e.id===v.targetId&&!heatPause&&d<reach&&point.off<cone+7/d
  c.pod=!!v.loadout.pod&&free&&d<940
  c.reload=!laser&&a.ammo<v.loadout.clip*.3&&d>1530
  return reply(support?'cover':pressured?'evade':'engage',
    c.missile?'准备发射':support?'切入掩护':focus?'合击':pressured?'请求掩护':'追射')
}

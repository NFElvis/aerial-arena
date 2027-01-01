// 雁阵 · 普通空战、余烬通用。一队每个机位都可装这份程序。
// 每个机位独立运行。共享电台沿用双翼的 [目标号, 发射, 机况, 导弹数]。
// 距离为米，时间为秒，角度为弧度。未目视时只做导航。
const {abs,min,max,hypot,sin,cos,atan2,sign}=Math
const cap=(v,l=-1,h=1)=>max(l,min(v,h))
const wrap=v=>atan2(sin(v),cos(v))
const distance=(a,b)=>hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const az=(a,x,z)=>wrap(a.yaw-atan2(-x,-z))
const offset=(a,r,u)=>hypot(r*max(.3,cos(a.pitch)),u)
let firstContact,origin,seen,evade=0,evadeSide=1,giveWay=0,away=1,pass=0,hot=false
let lastMark=-10,lastHelp=-10,lastOrder=-10,joined=false

// 对方在后半球、飞向友机且仍在靠近航线才是威胁。功率、锁定和操纵均未知。
function threat(p,e){
  const x=p.x-e.x,y=p.y-e.y,z=p.z-e.z,d=max(1,hypot(x,y,z))
  if(d>2100)return 0
  const toward=(x*e.vx+y*e.vy+z*e.vz)/(d*max(e.speed,1))
  const tail=(x*p.vx+y*p.vy+z*p.vz)/(d*max(p.speed,1))
  return cap((toward-.73)*4,0,1)*cap((tail+.35)*1.2,0,1)*cap((2100-d)/1100,0,1)
}

// 同样收到请求时，按各机位置、航向、来弹选一个接应者，避免三个机位全挤在一起。
function coverCost(p,e,incoming=p.incomingTime){
  const x=e.x-p.x,y=e.y-p.y,z=e.z-p.z,d=max(1,hypot(x,y,z))
  const front=(x*p.vx+y*p.vy+z*p.vz)/(d*max(p.speed,1))
  return d+1080*(1-front)+((incoming??99)<1.2?2400:0)
}
function choose(v){
  const {self:a,allies:mates,time:t,id}=v
  const tasks=v.requests||[]
  let pick,pursuer,top=-Infinity,rear=0
  for(const e of v.enemies){
    const same=e.id===v.targetId
    if(!e.visible){
      const value=(e.shared?1:-2)+(same?.5:0)
      if(value>top){top=value;pick={e}}
      continue
    }
    const d=e.range,off=offset(a,e.right,e.up)
    const riskToMe=threat(a,e)
    if(riskToMe>rear){rear=riskToMe;pursuer=e}
    const shot=off<.15&&d<1100
    let score=8-min(4,d/1100)-1.42*off+(same?(v.locked?1.2:.62):0)
    if(shot)score+=1.85
    else if(d<180&&off>.8)score-=1
    score+=1.8*(1-e.life/e.maxLife)
    let benefit=0,help=false,focus=false
    for(const p of mates){
      const task=tasks.find(r=>r.from===p.id)
      const radio=p.radio,active=radio&&t-(radio.sentAt??radio.tick)/60<1.6
      const distress=task?task.kind==='help':p.underThreat||active&&radio.intent==='evade'
      const order=task?task.kind==='focus'&&task.targetId===e.id:
        active&&radio.intent==='engage'&&radio.data?.[0]===e.id
      const risk=threat(p,e)
      if(v.order==='cover'&&p.id===(v.leaderId??1))score+=risk*1.7
      const rescue=risk>.24||distress&&(p.targetId===e.id||task?.targetId===e.id)
      if(!rescue&&!order)continue
      const cost=coverCost(a,e,v.incomingTime)+id*.01
      if(mates.some(q=>q!==p&&coverCost(q,e)+q.id*.01<cost))continue
      if(rescue){
        benefit=max(benefit,1.4+2.2*risk+(distress?1.7:0));help=true
      }else{
        benefit=max(benefit,task?2.95:v.order==='split'?.12:.55);focus=focus||!!task
      }
    }
    if(mates.length>1&&mates.every(p=>p.visible&&p.targetId===e.id)&&!shot&&!help)score-=1.35
    score+=benefit*(same||!v.visible||offset(a,v.target.right,v.target.up)>.21||v.target.range>1150?1:.14)
    if(score>top){top=score;pick={e,help,focus}}
  }
  return {...pick,rear,pursuer}
}

// 在友机穿过弹道时错开发射。让编号靠后的飞机先让路。
function clearLane(v,e){
  const a=v.self,t=v.time
  let safe=true
  for(const m of v.allies){
    const x=m.x-a.x,y=m.y-a.y,z=m.z-a.z,u=m.vx-a.vx,w=m.vy-a.vy,q=m.vz-a.vz
    const dt=cap(-(x*u+y*w+z*q)/max(1,u*u+w*w+q*q),0,.7)
    if(m.id<v.id&&hypot(x+u*dt,y+w*dt,z+q*dt)<43){
      if(t>=giveWay)away=x*cos(a.yaw)-z*sin(a.yaw)>0?-1:1
      giveWay=t+.32
    }
    if(!e?.visible)continue
    for(const sec of [0,.13]){
      const X=e.x-a.x+(e.vx-a.vx)*sec,Y=e.y-a.y+(e.vy-a.vy)*sec,Z=e.z-a.z+(e.vz-a.vz)*sec
      const r=x+u*sec,h=y+w*sec,l=z+q*sec,k=(X*r+Y*h+Z*l)/max(1,X*X+Y*Y+Z*Z)
      if(k>-.02&&k*e.range<max(1260,e.range+40)&&hypot(r-X*k,h-Y*k,l-Z*k)<46)safe=false
      // 实弹飞行期间队友仍会移动。额外检查当前机炮轴线与队友航线的最近距离。
      const yaw=a.yaw+a.yawVelocity*sec,pitch=a.pitch+a.pitchVelocity*sec
      const dx=-sin(yaw)*cos(pitch),dy=sin(pitch),dz=-cos(yaw)*cos(pitch)
      const reach=r*dx+h*dy+l*dz
      if(reach>0&&reach<1390){
        const lag=v.muzzleSpeed?reach/v.muzzleSpeed:0
        if(hypot(r+u*lag-dx*reach,h+w*lag-dy*reach,l+q*lag-dz*reach)<31)safe=false
      }
    }
  }
  return safe
}

// 基于最近两次目视估计加速度。弹丸继承本机速度，光束只需补偿舵面延迟。
function aim(a,e,t,point,speed){
  const last=seen?.id===e.id&&t-seen.t<.16?seen:null
  seen={...e,t}
  const dx=point.x-a.x,dy=point.y-a.y,dz=point.z-a.z
  let flight=e.range/speed,x,y,z
  for(let n=0;n<3;n++){
    const dt=flight+.14,k=last?.31*dt*dt/(1+.4*dt*dt)/max(.08,t-last.t):0
    x=dx+(e.vx-a.vx)*dt+(last?k*(e.vx-last.vx):0)
    y=dy+(e.vy-a.vy)*dt+(last?k*(e.vy-last.vy):0)
    z=dz+(e.vz-a.vz)*dt+(last?k*(e.vz-last.vz):0)
    flight=hypot(x,y,z)/speed
  }
  const r=az(a,x,z),u=atan2(y,hypot(x,z))-a.pitch
  return {r,u,error:offset(a,r,u)}
}

function pilot(v){
  const {self:a,time:t,id,allies:mates,boss,warning}=v
  const leader=v.leaderId??1,lead=id===leader,wing=id%2?1:-1
  const danger=v.incomingTime??99,near=min(v.clearance,a.y-v.terrainAhead)
  if(!origin)origin={yaw:a.yaw}
  const {e,help,focus,rear,pursuer}=choose(v)
  const selected=e?.id??v.targetId
  const cmd={thrust:.87,flare:a.flares>0&&!a.flareCD&&danger<(v.incomingType==='twin'?.99:.61)}
  if(v.mode==='battle')cmd.targetId=selected
  if(v.loadout?.pod)cmd.pod=true
  const safe=clearLane(v,e)
  const trouble=danger<1.35||rear>.49
  const call=(intent,tag,fired=false)=>{
    if(mates.length)cmd.radio={intent,tag,data:[selected,+fired,Math.ceil(a.life),a.rockets]}
    return cmd
  }
  if(mates.length){
    if(lead&&t-lastOrder>3.5){
      const next=trouble?'cover':!joined?'split':'attack'
      if(v.order!==next){cmd.order=next;lastOrder=t}
    }
    if(v.requests){
      if(trouble&&t-lastHelp>5){cmd.request='help';lastHelp=t}
      else if(!trouble&&lead&&e?.visible&&!help&&e.range<2400&&t-lastMark>8&&
        (e.life<55||e.range<1650&&offset(a,e.right,e.up)<.48)){
        cmd.request='focus';lastMark=t
      }
    }
  }
  const beam=warning?.kind==='lance'&&warning.ticks<48
  const fan=warning?.kind==='salvo'&&warning.ticks<34
  const burst=v.bursts?.some(b=>{
    const f=b.ticks/60
    return hypot(b.x-a.x-a.vx*f,b.y-a.y-a.vy*f,b.z-a.z-a.vz*f)<b.radius+22
  })
  if(beam||fan||burst||danger<1.08||warning?.kind==='frost'&&warning.ticks<23){
    if(t>=evade)evadeSide=abs(a.bank)>.26?-sign(a.bank):wing
    evade=t+(beam?.58:burst?.46:.26)
  }
  const ridge=a.y-(v.terrainFan?.center.near??v.terrainAhead)
  if(v.clearance<105+max(0,-a.vy)*1.95||ridge+min(a.vy,45)<103||v.obstacleAhead){
    cmd.thrust=1;cmd.up=cap(1.18-a.pitch*.93,.42,1)
    return call('regroup','向上避障')
  }
  if(t<giveWay){
    cmd.right=away;cmd.up=.49-a.pitch
    return call('clear','错开航线')
  }
  if(t<evade){
    cmd.right=evadeSide;cmd.up=(a.vy<0&&near>620?-.5:.68)-a.pitch
    cmd.boost=a.speed<218&&a.boost>9
    return call('evade','脱离，请掩护')
  }
  if(!e?.visible){
    const mark=e?.shared||v.allySight||v.lastSeen
    if(mark){
      const x=mark.x-a.x,y=mark.y-a.y,z=mark.z-a.z
      cmd.right=1.7*az(a,x,z);cmd.up=1.4*(atan2(y,hypot(x,z))-a.pitch)+.1
    }else{
      cmd.right=t<18&&!joined?wrap(a.yaw-origin.yaw)+(!lead?.041*wing:0):.68*wing
      cmd.up=(a.y<1540?.34:.04)-a.pitch*1.75
    }
    return call('regroup',mark?'重接目视':'搜索')
  }
  const d=e.range,off=offset(a,e.right,e.up),switching=selected!==v.targetId
  firstContact??=t
  if(d<1250||t-firstContact>13)joined=true
  const intercept=help||boss?.charging&&boss.aimingAt!==id
  const goal=!joined&&d>920?(lead?(boss?274:180):161):off>.8?141:cap(e.speed+.18*(d-(intercept?254:374)),137,235)
  cmd.thrust=cap(.42+.029*(goal-a.speed)+.38*a.load)
  cmd.boost=a.speed<goal-23&&a.boost>14
  const captain=mates.find(p=>p.id===leader)
  // 侧带追兵，让已有交叉角的友机截击。不为接应放弃眼前的短射窗。
  if(!boss&&rear>.62&&off>.48&&pursuer.range<1150&&pursuer.range>280&&near>430){
    const escort=mates.find(p=>p.visible&&p.targetId===pursuer.id&&!p.underThreat&&distance(a,p)<1900)
    if(escort){
      const dx=escort.x-a.x,dz=escort.z-a.z
      const bearing=az(a,dx,dz)
      if(abs(bearing)>.39&&abs(bearing)<2.38){
        cmd.right=sign(bearing);cmd.up=cap((escort.y-a.y)/850-a.pitch*1.6,-.57,.55)
        cmd.thrust=1;cmd.boost=a.speed<210&&a.boost>8
        return call('bait','带离追兵')
      }
    }
  }
  if(!boss&&!lead&&captain&&v.order==='split'&&!help&&d>2520&&distance(a,captain)<880){
    cmd.right=.5*wing;cmd.up=(e.y-a.y)/1200+.11*wing-a.pitch*1.44
    return call('flank',wing<0?'左侧分进':'右侧分进')
  }
  if(abs(e.right)>.83||d<90){
    if(abs(e.right)<2.6||!pass)pass=sign(e.right)||wing
    cmd.right=abs(e.right)>2.6?pass:1.88*e.right
    cmd.up=cap((e.y-a.y)/1330-a.pitch*1.42,-.58,.48)
    cmd.flaps=a.speed>128&&a.speed<205
    return call(trouble?'evade':'engage',trouble?'甩尾，请掩护':'转入')
  }
  const engine=boss?.ventTicks&&v.subsystems?.find(p=>p.id==='engine'&&p.exposed)
  const mark=aim(a,e,t,engine||e,v.muzzleSpeed||Infinity)
  const level=!lead&&!joined&&d>1900?.08:0
  cmd.pointer={right:mark.r*1.7,up:(mark.u+level)*1.7}
  const laser=a.gun==='laser'
  cmd.flaps=off>.37&&a.speed>128&&a.speed<205
  if(laser)hot=a.heat>95||hot&&a.heat>82
  const reach=laser?1190:a.gun==='heavy'?1360:1140
  cmd.fire=safe&&!switching&&!hot&&d<reach&&mark.error<.073+7/d
  cmd.reload=!laser&&a.ammo<v.loadout.clip*.35&&d>1300
  const otherShot=mates.some(m=>m.radio?.data?.[0]===selected&&m.radio.data[1]===1&&
    t-(m.radio.sentAt??m.radio.tick)/60<.45)
  const outnumber=!boss&&mates.length+1>v.enemies.length
  const range=a.missile==='comet'?3460:lead?2920:2480
  cmd.missile=safe&&!switching&&v.locked&&!a.recycle&&d>142&&d<range&&(!otherShot||d<880||!!boss)
  if(outnumber&&!lead&&a.rockets<=2&&d>1540&&e.life<36&&mates.some(p=>p.targetId===selected&&p.locked))cmd.missile=false
  return call(intercept?'cover':trouble?'evade':'engage',
    cmd.missile?'导弹离架':intercept?'接应':focus?'合击':trouble?'请掩护':'攻击',cmd.missile)
}

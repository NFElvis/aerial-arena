// 回钩 · 双机同用。改为 false，保留单机飞法、火控、基础观察和友机防误伤。
const cooperate=true
const abs=Math.abs, min=Math.min, max=Math.max, len=Math.hypot
const cap=(x,lo=-1,hi=1)=>max(lo,min(hi,x))
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
const range=(a,b)=>len(b.x-a.x,b.y-a.y,b.z-a.z)
const aspect=(a,b)=>((b.x-a.x)*a.vx+(b.z-a.z)*a.vz+(b.y-a.y)*a.vy)/
  max(1,range(a,b)*len(a.vx,a.vy,a.vz))
function look(a,x,y,z){
  return {right:wrap(a.yaw-Math.atan2(-x,-z)),up:Math.atan2(y,len(x,z))-a.pitch}
}
const bearing=(a,b)=>look(a,b.x-a.x,b.y-a.y,b.z-a.z)
const offset=p=>len(p.right,p.up)
const memory={}
let entry,flank=0,passed=false,dragUntil=0,dragRest=0,dragId=-1,sent=-10
// 仅从最近两次目视或队友报告估算加速度。短暂断视时沿末次航向搜索。
function contact(v,e){
  const p=e.visible?e:e.shared, old=memory[e.id]
  if(!p){
    if(!old||v.time-old.t>6)return null
    const age=min(v.time-old.t,2)
    return {...old,x:old.x+old.vx*age,y:old.y+old.vy*age,z:old.z+old.vz*age,visible:false}
  }
  const dt=old?v.time-old.t:0
  const gain=dt>0&&dt<.3?1/dt:0
  const delta=k=>gain?cap((p[k]-old[k])*gain,-100,100):0
  return memory[e.id]={...p,id:e.id,t:v.time,visible:e.visible,life:e.life,
    ax:delta('vx'),ay:delta('vy'),az:delta('vz')}
}
// 先算弹道交点，再留少量转动余量给指向器。
function sight(a,b,d,muzzle){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  const dx=b.vx-a.vx,dy=b.vy-a.vy,dz=b.vz-a.vz
  let t=0
  if(muzzle){
    t=d/muzzle
    for(let i=0;i<2;i++)t=len(x+t*dx,y+t*dy,z+t*dz)/muzzle
  }
  t=min(.98,t)
  const lead=.5*t*t
  function ray(h){
    return look(a,x+dx*(t+h)+b.ax*lead,y+dy*(t+h)+(b.ay+9.8)*lead,z+dz*(t+h)+b.az*lead)
  }
  return {gun:ray(0),aim:ray(.055)}
}
function clear(a,allies,d,muzzle){
  const sx=-Math.sin(a.yaw)*Math.cos(a.pitch),sy=Math.sin(a.pitch),sz=-Math.cos(a.yaw)*Math.cos(a.pitch)
  for(const m of allies){
    const x=m.x-a.x,y=m.y-a.y,z=m.z-a.z,u=x*sx+y*sy+z*sz
    if(u<0||u>d+70)continue
    const t=muzzle?u/muzzle:0
    if(len(x-u*sx+(m.vx-a.vx)*t,y-u*sy+(m.vy-a.vy)*t,z-u*sz+(m.vz-a.vz)*t)<31+.018*u)return false
  }
  return true
}
function choose(v,d){
  const r=v.loadout.remaining
  if(!r||!v.self.rockets)return
  if(d<1680&&r.swift)return 'swift'
  if(d<2350&&r.twin)return 'twin'
  if(d<2250&&r.nova)return 'nova'
  if(d>3200&&r.horizon)return 'horizon'
  if(r.standard)return 'standard'
  if(r.comet)return 'comet'
  if(r.twin)return 'twin'
  if(r.swift)return 'swift'
  if(r.nova)return 'nova'
  if(r.horizon)return 'horizon'
}
function flySection(v){
  const a=v.self,t=v.time,eta=v.incomingTime??99
  const m=cooperate?v.allies[0]:null
  if(!flank){
    const side=m?(a.x-m.x)*Math.cos(a.yaw)-(a.z-m.z)*Math.sin(a.yaw):0
    flank=side<0?-1:1
    entry=a.yaw
  }
  const cmd={flare:eta<.62&&a.flares>0&&!a.flareCD,pod:true}
  let p={right:0,up:.17-a.pitch},speed=199,closest=1e5
  let b=null,score=-1e5,chaser=null,danger=0,rescue=false
  for(const e of v.enemies){
    const q=contact(v,e)
    if(!q)continue
    const d=range(a,q),ang=offset(bearing(a,q))
    closest=min(closest,d)
    const tail=aspect(q,a)-.00017*d
    if(tail>danger){chaser=q;danger=tail}
    const hunt=m&&aspect(q,m)>.74&&range(q,m)<1850
    const request=m&&v.requests?.find(r=>r.targetId===e.id&&r.age<3)
    const value=(q.visible?2:0)-.00072*d-min(2.5,ang)*1.38+
      (v.targetId===e.id?.68:0)-.007*e.life+(hunt?.94:0)+
      (request?.kind==='help'?.92:request?.kind==='focus'?.42:0)+
      (m?.targetId===e.id?.75:0)+(ang<.19&&d<1100?1.3:0)
    if(value>score){score=value;b=q;rescue=hunt||request?.kind==='help'}
  }
  if(closest<2360||t>27)passed=true
  if(!b){
    if(t>9||v.edge<2100)p=bearing(a,{x:0,y:max(a.y,1400),z:0})
    else p.right=wrap(a.yaw-entry+(m?flank*.125:0))
  }else{
    const d=range(a,b),los=bearing(a,b),ang=offset(los)
    const {gun,aim}=sight(a,b,d,v.muzzleSpeed)
    const cone=offset(gun),aligned=cone<.085
    const safe=clear(a,v.allies,d,v.muzzleSpeed)
    const fighter=v.mode==='battle'
    const dangerClose=danger>.61&&chaser&&range(a,chaser)<1250
    if(fighter)cmd.targetId=b.id
    cmd.select=choose(v,d)
    cmd.fire=b.visible&&b.id===v.targetId&&safe&&d<(a.gun==='stream'?950:1250)&&
      cone<(a.gun==='stream'?.13:a.gun==='heavy'?.009:.049)+9/max(45,d)
    cmd.reload=!cmd.fire&&a.ammo<v.loadout.clip*.38&&(ang>1.1||d>1700)
    cmd.missile=b.visible&&b.id===v.targetId&&safe&&v.locked&&
      !a.recycle&&a.rockets>0&&d>90&&ang<(a.missile==='swift'?.54:.29)
    p=aim
    if(d<1900){
      speed=d<600||ang>1.1?157:d<1150?178:192
      if(abs(los.right)>2.9){
        // 正后方接缝固定向右，避免 -π 和 +π 之间来回翻转。
        p={right:1,up:cap(los.up*.45,-.17,.29)}
      }
    }
    let role='engage'
    // 拉开横向与前后距离，前机吸引追击，后机从侧后方切入。
    if(m&&!passed&&d>2550){
      const spread=range(a,m)
      role=v.id===v.leaderId?'bait':'flank'
      speed=role==='bait'?222:165
      p={right:los.right+flank*cap((1320-spread)/2400,0,.28),
        up:los.up+(role==='bait'?.012:.086)}
    }else if(m){
      const drag=dangerClose&&ang>1.05&&range(a,m)<2300&&aspect(m,chaser)>.12
      if(drag&&t>dragRest){
        dragUntil=t+2.5;dragRest=t+7;dragId=chaser.id
      }
      if(t<dragUntil&&!aligned&&v.enemies.some(e=>e.id===dragId)){
        role='bait'
        const path=bearing(a,m)
        p={right:path.right+.46*flank,up:cap(path.up,-.21,.21)}
        speed=212
        if(fighter){cmd.targetId=dragId;cmd.fire=false;cmd.missile=false}
      }else if(rescue)role='cover'
    }
    if(m&&t-sent>1.6){
      const id=cmd.targetId??b.id
      const text={bait:'我拉开',flank:'侧翼切入',cover:'我来掩护',engage:'我来接敌'}
      cmd.radio={intent:role,tag:text[role],data:[id,cmd.missile?1:0]}
      if(role==='bait'&&passed)cmd.request='help'
      if(role==='engage'&&aligned&&d<1950)cmd.request='focus'
      sent=t
    }
    // 来弹和正面炮线均主动横切。脱离时沿当前坡度继续滚转。
    if(eta<.83||v.warning?.kind==='lance'||
      dangerClose&&ang<.21&&d<1140&&aspect(b,a)>.93&&d>470){
      const sign=abs(a.bank)>.22?-Math.sign(a.bank):flank
      p={right:sign*.84,up:-.04-a.pitch}
      speed=191
    }
  }
  if(v.edge<1220&&a.x*a.vx+a.z*a.vz>0){
    p=bearing(a,{x:0,y:max(1400,a.y),z:0})
    speed=178
  }
  // 扇区预测按准备转向的一侧和当前惯性取较高的山脊。
  const fan=v.terrainFan,near=fan?(p.right<-.14?fan.left:p.right>.14?fan.right:fan.center):null
  const h=max(v.terrainAhead,near?.near??0,fan?.center.near??0,a.y-v.clearance)
  const margin=a.y-h+min(0,a.vy*1.8)
  if(v.mode==='battle'&&(margin<165||v.obstacleAhead||fan?.center.eta&&fan.center.eta<2.9||a.stalled)){
    // Keep the wing level and command positive load before the ridge.
    return {up:a.stalled&&margin>130?0:1,right:0,thrust:1,boost:a.boost>5,flare:cmd.flare}
  }
  if(margin<121||v.obstacleAhead||a.stalled){
    p={right:cap(p.right,-.16,.16),up:(a.stalled?.01:.48)-a.pitch}
    speed=211
  }else if(near&&near.crest>a.y+90&&a.vy<52){
    p.up=max(p.up,.24-a.pitch)
  }
  cmd.pointer=p
  cmd.thrust=cap(.88+(speed-a.speed)*.042)
  cmd.boost=(speed>a.speed+16||a.speed<137)&&a.boost>4
  cmd.flaps=abs(p.right)>.25&&a.speed<201&&a.speed>80
  return cmd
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
  if(Math.abs(a.vy)>60||a.speed>194||v.target.range>910)arcStart=t
  const losing=a.life<=e.life||(cooperate&&v.allies.length>0)
  if(t>nextPass&&t-arcStart>(losing?7:14)&&e.hitAge>7&&a.hitAge>3&&!c.missile){
    extendUntil=t+(cooperate&&v.allies.length?3.3:2.8)
    nextPass=t+10
  }
  if(t<extendUntil){
    const low=v.clearance<390||a.y-v.terrainAhead<360
    return {right:-.12*Math.sign(a.bank),up:(low?.32:-.34)-a.pitch*1.65,thrust:1,boost:a.boost>5,
     flaps:false,targetId:v.targetId,flare:c.flare,
     ...(cooperate&&v.allies.length?{request:'help',radio:{intent:'bait',tag:'脱圈接应'}}:{})}
  }
  return c
}

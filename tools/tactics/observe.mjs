// Read-only post-frame observer. Blue slots [1,2], red [0,3].
import {sharedTrack} from '../../src/raid/sharedTrack15b.ts'
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const looks=(a,b)=>((b.x-a.x)*a.vx+(b.y-a.y)*a.vy+(b.z-a.z)*a.vz)/Math.max(1,a.speed*d(a,b))
const snap=n=>Math.round(n*100)/100,blue=i=>+(i===1||i===2)
const seats=[[0,3],[1,2]],mate=[3,2,1,0]
export function observe(detail=false){
 const info=()=>({hide:0,pop:0,flank:0,drag:0,assist:0,cross:0,extend:0,again:0,first:null,killed:null,crash:0,ground:0,hit:0,dmg:0,launch:0,peak:0})
 const a=[info(),info()],m={a,seen:0,face:0,contact:null,shoot:null,first:null,front:false,early:0,head:0,damage:0,last:0,circle:0,stall:0,after:0,firstOut:null,crashes:0,ground:0,shot10:0}
 const marks=[]
 const frames=[],events=[],weaponAt=new Map(),past=[],covered=[],revealed=[],prev=[],turn=[],lift=[],drag=[],vis=[],after=[],chase=[],pull=[]
 function frame(s){
  const ps=s.p,t=s.tick,n=t/60
  if(t%15===0||t===1||s.winner){
   const now=s.network.lines
   let flat=false
   for(const [i,p] of ps.entries()){
    if(!p.life)continue
    const side=blue(i),friends=a[side]
    if(s.comms[i]?.tag==='二次切入')friends.reentry=1
    if(s.comms[i]?.tag==='能接应')friends.offer=1
    if(s.comms[i]?.tag==='带过来')friends.accept=1
    lift[i]??=p.y
    if(n<18)friends.peak=Math.max(friends.peak,Math.round(p.y-lift[i]))
    let close=false
    for(const j of seats[1-side]){
     const b=ps[j]
     if(!b.life)continue
     const id=4*i+j,r=d(p,b),l=now[i][j],shown=l.sight?.tick===t
     if(shown){
       if(m.contact===null)m.contact=snap(n)
       if(!t&&!side){m.seen++;if(looks(p,b)>.866&&looks(b,p)>.866)m.face++}
       if(r<950)close=true
     }
     // A masking opportunity needs two continuous seconds within optical range.
     // A cloud, stale track, or departure beyond 8 km is not counted as terrain.
     if(!shown&&!l.clouded&&r<=8000){
       covered[id]??=n
       if(n-covered[id]>=2)friends.hide=1
       revealed[id]=null
     }else{
       if(shown&&covered[id]!=null&&n-covered[id]>=2){
         revealed[id]=n
         if(detail)marks.push([snap(n),'rise',i,j,snap(n-covered[id])])
       }
       covered[id]=null
     }
     if(shown&&s.target[j]===i&&r<1700&&looks(b,p)>.866&&looks(p,b)<-.4){
       chase[id]??=n
       if(n-chase[id]>=1){
         drag[id]=n
         if(ps[mate[i]].life){
           friends.drag=1
           if(detail&&n-chase[id]===1)marks.push([snap(n),'tail',i,j,snap(r)])
         }
       }
     }else chase[id]=null
     if(shown&&r<800)pull[id]=n
     if(pull[id]!=null&&n-pull[id]<12&&r>1500&&after[id]==null&&looks(p,b)<-.25){
       after[id]=n;friends.extend=1
       if(detail)marks.push([snap(n),'out',i,j,snap(r)])
     }
     if(after[id]!=null&&n-after[id]>16)after[id]=null
     vis[id]=shown
    }
    if(!t)continue
    const b=turn[i]??={yaw:p.yaw,dir:0,duration:0}
    const z=p.yaw-b.yaw,delta=Math.atan2(Math.sin(z),Math.cos(z))
    const dir=close&&Math.abs(p.vy)<40&&Math.abs(delta)>.04?Math.sign(delta):0
    b.duration=dir&&dir===b.dir?b.duration+.25:0
    b.yaw=p.yaw;b.dir=dir
    if(t)m.circle=Math.max(m.circle,b.duration)
    if(b.duration>=15){
      m.turnStart=Math.min(m.turnStart??Infinity,snap(n-b.duration))
      if(n-b.duration>=10)m.lateOrbit=true
    }
    if(b.duration>=10)flat=true
   }
   if(flat)m.stall+=.25
   if(detail)frames.push([snap(n),ps.map((p,i)=>[p.x,p.y,p.z,p.life,p.speed,p.yaw*100,p.life&&p.lock>0&&sharedTrack(s,i)>0?s.target[i]:-1].map(Math.round)),s.projectiles.filter(p=>p.kind==='chaser'&&ps[p.target]).map(p=>[p.owner,Math.round(p.x),Math.round(p.z),p.target]),ps.map((p,i)=>[...seats[1-blue(i)].map(j=>!ps[j].life?0:vis[i*4+j]?1:covered[i*4+j]!=null?-1:0),s.target[i],s.comms[i]?.intent||''])])
  }
  if(!t)return
  for(const e of s.events){
   const {actor:i,target:j,type,weapon,value}=e
   const k=blue(i),f=a[k],p=ps[i],b=ps[j]
   if(detail&&['launch','hit','kill','crash','flare','request'].includes(type))events.push([snap(n),type,i,j,weapon||e.detail||'',snap(value||0)])
   if(type==='launch'){
     weaponAt.set(i*4+j+':'+weapon,n)
     m.shoot??=snap(n);f.launch++
     if(n<=10){
       m.shot10++;f.opening=true
       if(looks(p,b)>.8660254&&looks(b,p)>.8660254)f.headOnLaunch=true
     }
   }
   if(type==='kill'||type==='crash'){
     m.firstOut??=snap(n);a[blue(j)].killed??=snap(n)
     if(type==='crash'){a[blue(j)].crash++;m.crashes++;if(b.crashed){m.ground++;a[blue(j)].ground++}}
   }
   if(type!=='hit'||k===blue(j)||!(value>0))continue
   const id=i*4+j,head=p.life>0&&looks(p,b)>.8660254&&looks(b,p)>.8660254
   if(m.first==null){m.first=snap(n);m.front=head}
   if(head)m.head+=value
   m.last=snap(n);m.damage+=value
   if(n<=20)m.early+=value
   f.first??=snap(n);f.dmg+=value
   const buddy=mate[i]
   if(ps[buddy].life&&n-(drag[buddy*4+j]??-999)<3){f.assist+=value;if(detail)marks.push([snap(n),'rescue',i,j,buddy])}
   if(revealed[id]!=null&&n-revealed[id]<6&&n>revealed[id]&&vis[id]&&p.life&&(!past[j*4+i]||past[j*4+i]<revealed[id])){
     f.pop+=value
     if(looks(b,p)<.5&&(['classic','stream','heavy','pod','laser'].includes(weapon)||weaponAt.get(i*4+j+':'+weapon)>=revealed[id]-.25)){f.flank+=value;if(detail)marks.push([snap(n),'pop',i,j,weapon])}
   }
   if(after[id]!=null&&vis[id]&&looks(p,b)>.5){f.again+=value;if(detail)marks.push([snap(n),'back',i,j,weapon])}
   const xyz=[p.x-b.x,p.y-b.y,p.z-b.z],h=prev[buddy],r=d(p,b)
   if(h&&h.j===j&&n-h.n<5&&r&&h.r&&xyz.reduce((s,x,l)=>s+x*h.xyz[l],0)<.5*r*h.r)f.cross+=value
   prev[i]={j,n,xyz,r};past[id]=n
   m.after=Math.max(m.after,snap(n-(m.firstOut??n)))
  }
  if(t%900===0&&n>=60){
   const hp=seats.map(side=>side.reduce((n,i)=>n+ps[i].life,0))
   ;(m.checkpoints??=[]).push([n,Math.round(hp[1]-hp[0]),m.damage,m.last,ps.filter(x=>x.life>0).length])
  }
  if(s.winner){
   m.time=snap(n);m.winner=s.winner;m.limit=t===s.config.limit;m.quiet=snap(n-m.last)
   m.left=ps.map(p=>Math.round(p.life))
   if(m.firstOut!==null)m.tail=snap(n-m.firstOut)
  }
 }
 return {m,frame,frames,events,marks}
}

// Research-only controller extensions. Each pilot sees a single ordinary v.
// No identity of the other team, clock seed, terrain mesh or input peeking.
let experimentState
function pilot(v){
 const a=v.self,t=v.time,b=v.allies[0],wing=v.id===2,flag=n=>options.includes(n)
 const dist=(o,p=a)=>Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z)
 const aimed=(p,q)=>((q.x-p.x)*p.vx+(q.y-p.y)*p.vy+(q.z-p.z)*p.vz)/Math.max(1,p.speed*dist(p,q))
 const angle=(x,z)=>Math.atan2(Math.sin(Math.atan2(x,-z)+a.yaw),Math.cos(Math.atan2(x,-z)+a.yaw))
 const lim=(n,m=1)=>Math.max(-m,Math.min(m,n))
 const s=experimentState??={yaw:a.yaw,height:a.y,lastFire:0,turn:0,sign:0,prior:a.yaw,until:-1,next:0,escape:0,lure:0}
 const foes=v.enemies.filter(o=>o.visible).sort((a,b)=>a.range-b.range)
 const e=foes[0],r=e?.range??1e5
 const fan=v.terrainFan?.center,eta=fan?.eta??20
 const pursuer=b&&foes.find(o=>dist(o,b)<1900&&aimed(o,b)>.76&&aimed(b,o)<-.22)
 const support=(flag('link')||flag('lead'))&&pursuer&&pursuer.range<3400&&Math.abs(pursuer.right)<1.45&&r>475
 let cmd=basicPilot(support?{...v,enemies:[pursuer]}:v)
 const risk=v.incomingTime??100
 const turn=Math.atan2(Math.sin(a.yaw-s.prior),Math.cos(a.yaw-s.prior))
 s.prior=a.yaw
 if(cmd.fire||cmd.missile)s.lastFire=t
 const dir=r<1250&&Math.abs(turn)>.014?Math.sign(turn):0
 s.turn=dir&&dir===s.sign?s.turn+.1:0;s.sign=dir
 if(cmd.fire||cmd.missile||risk<1.35||v.obstacleAhead||v.clearance<145||eta<2.35||v.edge<950||a.stalled)return cmd
 function head(yaw,up,power,boost,intent){
   const c={pointer:{right:lim(yaw),up:lim(up-a.pitch)},thrust:power,boost:!!boost,flare:!!cmd.flare}
   if(cmd.select)c.select=cmd.select
   if(cmd.targetId!=null)c.targetId=cmd.targetId
   if(intent&&b)c.radio={intent,data:[v.targetId]}
   return c
 }
 // One airplane probes while the other approaches on an oblique line.
 // The front aircraft can trade the initiative for spacing, not permanent flight.
 if(flag('lead')&&b&&t>8&&e&&v.clearance>270&&r>320){
   if(t>s.next&&t<22&&!wing&&r<2900&&r>1800&&dist(b)>440&&v.edge>1550){
     s.next=t+14;s.lure=t+4.7;s.side=(b.x-a.x)*Math.cos(a.yaw)-(b.z-a.z)*Math.sin(a.yaw)>0?-1:1
     s.mark=e.id
   }
   if(t<s.lure){
     const c=head(s.side*.98,.15,1,a.boost>6,'bait')
     c.request='help';return c
   }
   if(t>s.next&&t>19&&b.radio?.intent!=='bait'&&dist(b)>620){
     const threat=foes.find(o=>o.range>650&&o.range<1820&&aimed(o,a)>.65&&aimed(a,o)<-.28&&dist(o,b)<2700&&aimed(b,o)>.1)
     if(threat){
       s.next=t+14;s.lure=t+4.2;s.side=lim(angle(b.x-a.x,b.z-a.z),.44);s.mark=threat.id
     }
   }
 }
 if(flag('cut')&&b&&wing&&t<10&&r>2450&&!cmd.missile){
   const range=dist(b)
   const bend=(a.x-b.x)*Math.cos(s.yaw)-(a.z-b.z)*Math.sin(s.yaw)>0?1:-1
   const target=s.yaw-bend*(range<1250&&t<4?.38:t<7?.10:-.23)
   const az=angle(-Math.sin(target),-Math.cos(target))
   const level=Math.max((fan?.near??0)+220,s.height-170,(fan?.crest??0)-100)
   if(risk>3&&v.clearance>260&&eta>3.6)return head(az,lim((level-a.y)/800,.34),1,a.speed<250,'flank')
 }
 if(flag('shade')&&wing&&b&&t<14&&!e&&(fan?.crest??0)<a.y+420){
    const floor=Math.max(a.y-v.clearance+198,(fan?.near??0)+182,(fan?.crest??0)-50)
    const az=angle(-Math.sin(s.yaw),-Math.cos(s.yaw))
    return head(az,lim((Math.max(s.height-120,floor)-a.y)/590,.31),1,a.speed<245,'flank')
 }
 if(flag('link')&&b&&e&&t>9&&dist(b)>510&&r>205){
    const hunter=foes.find(o=>o.range<1650&&aimed(o,a)>.72&&aimed(a,o)<-.25)
    if(hunter&&b.radio?.intent!=='bait'&&dist(b,hunter)<2900&&t>s.next&&aimed(b,hunter)>.22&&hunter.range>510){
      s.lure=t+2.95;s.next=t+10;s.mark=hunter.id;s.way=a.yaw
    }
    if(t<s.lure&&r>300){
      const turn=angle(b.x-a.x+b.vx*.9,b.z-a.z+b.vz*.9)
      const c=head(lim(turn,.39),lim((b.y-a.y+(wing?-150:150))/750,.38),1,a.boost>6,'bait')
      if(foes.some(o=>o.id===s.mark)){c.targetId=s.mark;c.request='help';c.radio.data=[s.mark]}
      return c
    }
 }
 if(flag('mask')&&wing&&b&&t<13&&r>2350&&t-s.lastFire>.05){
    const ceiling=Math.max((fan?.near??0)+155,(fan?.crest??0)-170,a.y-v.clearance+165)
    const height=Math.max(ceiling,s.height-280)
    if(!e||t<6.8){
      const az=angle(-Math.sin(s.yaw),-Math.cos(s.yaw))
      return head(az,lim((height-a.y)/630,.39),1,a.speed<260,'flank')
    }
 }
 if(flag('wide')&&wing&&b&&t<8.2&&r>2400&&risk>2){
   const side=(a.x-b.x)*Math.cos(a.yaw)-(a.z-b.z)*Math.sin(a.yaw)
   const yaw=s.yaw-(side>0?1:-1)*(t<5.6?.55:-.17)
   return head(angle(-Math.sin(yaw),-Math.cos(yaw)),lim((s.height+80-a.y)/800,.4),1,a.speed<275,'flank')
 }
 if(flag('bait')&&b&&e&&t>9){
    const hunter=foes.find(o=>o.range<1900&&aimed(o,a)>.8&&aimed(a,o)<-.2)
    if(hunter&&b.radio?.intent!=='bait'&&dist(b,hunter)<3200&&dist(b)>390&&t>s.next&&aimed(b,hunter)>.15){
      s.lure=t+3.4;s.next=t+8;s.mark=hunter.id
    }
    if(t<s.lure&&dist(b)>320&&r>165){
      const right=angle(b.x-a.x+b.vx*1.6,b.z-a.z+b.vz*1.6)
      const tilt=lim((b.y-a.y+(wing?-180:180))/900,.38)
      const c=head(lim(right,.75),tilt,1,a.boost>6,'bait')
      if(foes.some(o=>o.id===s.mark)){c.targetId=s.mark;c.request='help';c.radio.data=[s.mark]}
      return c
    }
    const chaser=foes.find(o=>dist(o,b)<1750&&aimed(o,b)>.81&&aimed(b,o)<-.3)
    if(chaser&&chaser.id!==v.targetId&&Math.abs(chaser.right)<1.4&&r>540&&t-s.lastFire>1){
      const c=head(chaser.right,chaser.up+a.pitch,1,a.speed<165,'cover')
      c.targetId=chaser.id;return c
    }
 }
 const losing=a.life+(b?.life||0)<v.enemies.reduce((q,p)=>q+p.life,0)
 if((flag('hook')||flag('recover'))&&t>18){
    if(s.turn>7&&t-s.lastFire>4&&t>s.next&&r>280&&r<980&&a.boost>8&&risk>3&&v.clearance>220&&(flag('recover')?losing&&t>34&&aimed(e,a)<.62:(losing||b&&aimed(b,e)>.12))){
      s.until=t+4.5;s.next=t+16;s.opening=a.yaw;s.signBreak=s.sign
    }
    if(t<s.until&&t-s.lastFire>.6&&eta>2.9&&r>180){
      const outward=s.until-t>1.65
      const away=angle(-Math.sin(s.opening),-Math.cos(s.opening))
      return head(outward?away+.15*s.signBreak:s.signBreak, outward?.13:.48,1,true,'bait')
    }
 }
 if((flag('chase')||flag('reverse')||flag('return'))&&t>16){
   if(t>s.next&&s.turn>6.4&&t-s.lastFire>5&&r<1050&&risk>2.7&&a.boost>6&&(losing||support||flag('return')&&b&&aimed(b,e)>.38)){
     s.until=t+(flag('reverse')?3:4.85)
     s.next=t+13;s.escape=s.sign;s.breakYaw=a.yaw
   }
   if(t<s.until&&t-s.lastFire>.45){
     if(flag('reverse'))return head(s.escape*.92,.62,1,true,'flank')
     return head(angle(-Math.sin(s.breakYaw),-Math.cos(s.breakYaw))+.09*s.escape,.18,1,true,'bait')
   }
 }
 if((flag('reset')||flag('lift')||flag('arc'))&&t>15){
   if(t>s.next&&s.turn>6.5&&t-s.lastFire>4.8&&r<1050&&risk>3&&a.boost>8){
     s.until=t+(flag('reset')?5.8:2.9)
     s.next=t+15;s.escape=s.sign;s.breakYaw=a.yaw
   }
   if(t<s.until&&t-s.lastFire>.65){
     if(flag('lift'))return head(s.escape*.27,.72,1,true,'flank')
     if(flag('arc'))return head(s.escape*.98,.58,1,true,'flank')
     return head(angle(-Math.sin(s.breakYaw),-Math.cos(s.breakYaw)),.065,1,true,'bait')
   }
 }
 return cmd
}

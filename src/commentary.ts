import {HZ,LIMIT,relative,skyDist,type Match,type Slot} from './core.ts'
import {sides,inWindow,nearScore,type Pair} from './contestRules.ts'
import {behindTarget} from './pursuit.ts'
import {finishingHit,zoneName} from './hitFeedback.ts'
import {availableThrust,components,partName} from './damage.ts'
import {missiles} from './catalog.ts'
import {arenas} from './venues.ts'

type Topic='开场'|'接敌'|'发射'|'规避'|'交会'|'反超'|'战损'|'尾追'|'反咬'|'能量'|'高度'|'局势'|'加时'|'终场'
type Evidence={tick:number,topic:Topic,text:string,side?:Slot,weight:number}
export type Line={tick:number,stop:number,topic:Topic,text:string,side?:Slot}
export type Script={full:Line[],edited:Line[],closing?:Line}
const other=(i:Slot):Slot=>i?0:1
const round10=(n:number)=>Math.round(n/10)*10
const offset=(s:Match,i:Slot)=>{
  const a=relative(s.p[i],s.p[other(i)])
  return Math.hypot(a.right,a.up)
}
function pilots(names:string[]){
  const short=names.map(n=>n.trim().replace(/[·（]初代）?$/,''))
  return sides.map(i=>short[i]&&short[i]!==short[1-i]&&Array.from(short[i]).length<=6?short[i]:i?'红方':'蓝方')
}

// No look-ahead in the words. Each candidate can be explained by the
// recording up to and including its own tick. Editing only chooses airtime.
export function evidence(frames:Match[],from:number,names:string[],prior?:Pair<number>){
  const first=frames[from],name=pilots(names),events:Evidence[]=[]
  const rematch=!!prior&&prior.some(n=>n>0)
  function offer(tick:number,topic:Topic,weight:number,text:string,side?:Slot){
    events.push({tick,topic,weight,text,side})
  }
  if(!first||first.free)return events
  if(from===0&&first.winner===null){
    const behind=prior&&prior[0]!==prior[1]?(prior[0]<prior[1]?0:1):undefined
    offer(0,'开场',90,behind===undefined?
      arenas[first.p[0].map].name+'上空，'+name[0]+'对阵'+name[1]+'。':
      '换边再战，'+name[behind]+'在本组暂时落后。',behind)
  }
  const launch=[-Infinity,-Infinity],evade=[-Infinity,-Infinity],hitAt=[-Infinity,-Infinity]
  const trailing=[-Infinity,-Infinity],fired=['',''],banked=[0,0]
  const reversals=[0,0]
  let tail:Slot|undefined,held=0,opening=from===0
  for(let t=from+1;t<frames.length;t++){
    const s=frames[t],prev=frames[t-1]
    if(!prev||!s||s.winner!==null)continue
    const [a,b]=s.p,gap=a.life-b.life,d=skyDist(a,b)
    const lead:Slot=gap<0?1:0
    const clock=s.court
    if(clock&&clock.end>LIMIT&&prev.court?.end===LIMIT){
      offer(t,'加时',145,'末段双方都有命中，机况'+(gap?'只差'+Math.abs(gap)+'点':'持平')+'。加时三十秒！')
    }else if(clock&&t===LIMIT-10*HZ&&nearScore(s)){
      const [blue,red]=clock.last.map(inWindow)
      offer(t,'局势',84,blue&&red?'末段双方都有命中，按现在的机况会进加时。':
        blue||red?name[blue?1:0]+'还差一次有效命中，才有机会进加时。':
        '末段双方都还没打出有效命中。')
    }else if(clock&&clock.end>LIMIT&&clock.end-t===10*HZ){
      offer(t,'局势',116,gap?'加时还剩十秒，'+name[other(lead)]+'还落后'+Math.abs(gap)+'点。':
        '加时只剩十秒，双方机况持平！')
    }
    for(const m of s.projectiles){
      if(m.kind!=='chaser'||m.born!==t||m.beat===2)continue
      const i=m.owner,j=other(i)
      fired[i]=missiles[m.card??'standard'].name
      launch[i]=t
      if(t-launch[j]<HZ*.78){
        offer(t,'发射',73,rematch&&t>launch[j]?name[j]+'抢先出手，'+name[i]+'马上还击！':
          fired[i]===fired[j]?'双方几乎同时发射了'+fired[i]+'！':
          fired[j]+'对'+fired[i]+'，双方都出手了！')
      }else{
        const words=d<600?'距离不到六百米，'+name[i]+'打出了'+fired[i]+'！':
          behindTarget(s)===i?name[i]+'从后方发射'+fired[i]+'，目标是'+name[j]+'。':
          name[i]+'发射'+fired[i]+'，看'+name[j]+'怎么躲。'
        offer(t,'发射',d<600?63:39,words,i)
      }
    }
    for(const i of sides){
      const j=other(i),p=s.p[i],old=prev.p[i],r=s.p[j]
      // Wait a second after impact and check the *current* condition.
      // Repeated hits share one receipt, so test the actual wear transition.
      if(p.realistic&&t>from+HZ){
        const impact=frames[t-HZ],prior=frames[t-HZ-1]
        if(impact?.strikes?.[j]?.tick===t-HZ&&prior){
          const damaged=components.filter(k=>prior.p[i][k]<.42&&impact.p[i][k]>=.42&&p[k]>=.42)
          const k=damaged.sort((u,v)=>p[v]-p[u])[0]
          if(k){
            const cost=k==='engine'?'可用推力只剩'+availableThrust(p)+'%':
              k==='tail'?'拉起和转向都会变慢':k==='hull'?'能承受的过载降低了':'滚转会比之前更慢'
            offer(t,'战损',72,name[i]+'的'+partName[k]+'受损，'+cost+'。',i)
          }
        }
      }
      banked[i]=Math.abs(p.bank)>.73&&Math.abs(p.turn)>.06?banked[i]+1:0
      // Count the resolution of a whole salvo. A flare alone says nothing
      // about a miss, and a second missile might still be guiding.
      const dodged=p.dodges>old.dodges
      const lured=p.evadeAge===0&&old.evadeAge!==0&&p.evadeKind===2
      if((dodged||lured)&&r.flight===0&&!r.salvo&&!r.waveHits){
        evade[i]=t
        const start=frames[Math.max(from,t-3*HZ,launch[j])]
        const loss=round10((start.p[i].speed-p.speed)*3.6)
        const both=t-evade[j]<HZ*.8
        const text=both?'这一轮导弹，双方都躲过去了！':
          loss>=100?name[i]+'躲过去了，时速也掉了约'+loss+'公里。':
          lured?name[i]+'的诱饵奏效，来弹脱靶！':name[i]+'躲过了这轮导弹！'
        offer(t,'规避',both?85:67,text,both?undefined:i)
      }
      const shot=s.strikes?.[i]
      if(!shot||shot.tick!==t||shot.loss<=0)continue
      const missile=s.contacts.find(m=>m.owner===i&&m.kind==='chaser'&&m.part&&m.power)
      const weapon=shot.gun?'机炮':missile?.card?missiles[missile.card].name:'导弹'
      const turnaround=p.life>r.life&&old.life<prev.p[j].life
      const part=zoneName(shot)
      if(turnaround){
        reversals[i]++
        offer(t,'反超',125,rematch?weapon+'命中！'+name[i]+'反超了！':
          name[i]+'靠'+weapon+(reversals[i]>1?'再度':'')+'反超了！',i)
      }else if(p.life===r.life&&t-hitAt[j]<HZ*.9){
        offer(t,'战损',88,'双方互相命中，机况持平！')
      }else if(shot.loss>=15||shot.critical||missile){
        offer(t,'战损',shot.loss>=25?74:59,shot.graze?weapon+'擦过'+name[j]+'的'+part+'。':
          name[i]+'的'+weapon+'打中了'+name[j]+'的'+part+'！',i)
      }else if(p.life>r.life&&old.life===prev.p[j].life){
        offer(t,'战损',45,name[i]+'命中'+part+'，取得领先。',i)
      }
      hitAt[i]=t
    }
    // Confirm closest approach on the next frame, once separation increases.
    const near=skyDist(...prev.p)
    if(t>from+HZ*.6&&near<175&&d>near&&near<=skyDist(...frames[t-2].p)&&
      skyDist(...frames[t-36].p)>near+60&&s.collision?.tick!==t&&prev.collision?.tick!==t-1)
      offer(t,'交会',near<80?78:53,'刚才交错的瞬间，两机只隔了'+Math.round(near)+'米！')
    const pursuit=behindTarget(s)
    if(pursuit!==tail){held=t;tail=pursuit}
    if(tail!==undefined&&t-held>=HZ*.65){
      const j=other(tail)
      if(t-held===HZ*.65&&t-trailing[j]<9*HZ){
        offer(t,'反咬',107,'攻守互换！'+name[tail]+'绕到了'+name[j]+'身后。',tail)
      }else if(t-held===HZ*1.5){
        offer(t,'尾追',58,name[tail]+'咬住了尾巴，两机相距约'+round10(d)+'米。',tail)
      }
      trailing[tail]=t
    }
    if((t-from)%HZ||t-from<3*HZ)continue
    const closing=skyDist(...frames[t-HZ].p)-d
    if(opening&&t-from>=5*HZ&&d>1500&&closing>250&&offset(s,0)<.44&&offset(s,1)<.44){
      opening=false
      offer(t,'接敌',31,'迎头接近，刚才一秒就拉近了'+round10(closing)+'米。')
    }
    const old=frames[t-3*HZ]
    for(const i of sides){
      const p=s.p[i],climb=p.y-old.p[i].y,loss=round10((old.p[i].speed-p.speed)*3.6)
      const height=p.y-s.p[1-i].y
      if(climb>150&&loss>=65){
        offer(t,'能量',55,name[i]+'用速度换高度，三秒爬升了约'+round10(climb)+'米。',i)
      }else if(banked[i]>=HZ*2&&loss>=100){
        offer(t,'能量',47,rematch?'这轮转弯，'+name[i]+'的时速已经降到'+Math.round(p.speed*3.6)+'公里。':
          name[i]+'连续转弯，三秒内时速掉了约'+loss+'公里。',i)
      }else if(height>410&&d>800&&height-old.p[i].y+old.p[1-i].y>110){
        offer(t,'高度',34,name[i]+'占住高位，高度差已经拉到'+round10(height)+'米。',i)
      }
    }
    if(t-from>10*HZ&&Math.abs(a.speed-b.speed)*3.6>165&&closing< -60&&d<1800){
      const fast:Slot=a.speed>b.speed?0:1
      offer(t,'能量',35,'两机正在拉开，'+name[fast]+'的时速快了约'+round10(Math.abs(a.speed-b.speed)*3.6)+'公里。',fast)
    }
  }
  return events
}

// Reserve space in viewer seconds, including stretches of automatic slow
// motion. A fast-forward must not squeeze a whole paragraph into a second.
function arrange(events:Evidence[],from:number,end:number,beats?:Float32Array){
  const time=new Float64Array(end+1)
  for(let t=from;t<end;t++)time[t+1]=time[t]+1/(HZ*(beats?.[t]||1))
  // An evasion belongs to the preceding exchange. Leave it out when
  // there is no time to read it before the next salvo leaves the rails.
  const launches=events.filter(e=>e.topic==='发射').map(e=>time[e.tick])
  const lines:Line[]=[]
  for(const e of events){
    const {tick,topic,text,side}=e
    const at=time[tick],chars=Array.from(text).length
    const length=Math.min(5,Math.max(2.35,.38+chars*.172))
    if(at+length>time[end]-.45)continue
    if(topic==='规避'&&launches.some(t=>t>=at&&t<at+length))continue
    if(lines.some(c=>{
      const after=tick>c.tick
      const gap=after?at-time[c.stop]:time[c.tick]-at-length
      const pause=e.weight>=80 ? .75 : e.weight>=70 ? 1.05 : 2.15
      return gap<pause||
        c.topic===topic&&Math.abs(time[c.tick]-at)<(topic==='发射'||topic==='战损'?10:17)
    }))continue
    let stop=tick+1
    while(stop<end&&time[stop]<at+length)stop++
    lines.push({tick,stop,topic,text,side})
  }
  return lines.sort((a,b)=>a.tick-b.tick)
}

function closeMatch(last:Match,names:string[]):Line|undefined{
  const i=last.winner
  if(i===null)return
  const name=pilots(names),label=i===2?'':name[i]
  const verdict=last.court?.verdict
  const hit=finishingHit(last)
  const text=verdict==='doubleFault'?'双方程序违规，本局各记零分。':
    verdict==='forfeit'?'裁判判罚，'+label+'获胜。':
    i===2?last.reason+'，本局战平。':
    verdict==='extra'?'加时结束，'+label+'凭剩余机况取胜。':
    verdict==='lead'||verdict==='oneSide'?'时间到，'+label+'凭剩余机况取胜。':
    hit?(last.court&&last.tick>LIMIT?'加时绝杀！':'')+'最后一击命中'+zoneName(hit)+'，'+label+'拿下本局！':
    last.reason==='空中相撞'?'两机相撞，'+label+'赢得这一局。':
    label+'赢得这一局。'
  return {tick:last.tick,stop:last.tick+5*HZ,topic:'终场',text,side:i===2?undefined:i}
}
export function callMatch(frames:Match[],from:number,names:string[],beats:Float32Array,prior?:Pair<number>):Script{
  const events=evidence(frames,from,names,prior).sort((a,b)=>b.weight-a.weight||a.tick-b.tick)
  const end=frames.length-1
  return {full:arrange(events,from,end),edited:arrange(events,from,end,beats),closing:closeMatch(frames[end],names)}
}

export function lineAt(list:Line[],tick:number):Line|undefined{
  let lo=0,hi=list.length
  while(lo<hi){
    const i=(lo+hi)>>1
    if(list[i].tick<=tick)lo=i+1
    else hi=i
  }
  if(lo&&tick<list[lo-1].stop)return list[lo-1]
}

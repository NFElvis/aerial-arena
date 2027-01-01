import {conciseHud} from '../hudCanvas.ts'
import {clamp,skyDist} from '../core.ts'
import {since} from './rules.ts'
import {fleet} from '../fleet.ts'
import {relicZones} from './mission.ts'
import {maxLife} from './ace.ts'
import {tag} from './formation.ts'
import {drawWing14} from './tactics14.ts'
import {drawBossVitals,type EmberTheaterSnapshot} from './emberTheater.ts'
import type {Raid} from './types.ts'

const ice='#8fe5fb',fire='#ff805f',gold='#ffd298',paper='#f4f8ff'
const unit=(v:number)=>clamp(v,0,1)
const clock=(t:number)=>[Math.floor(t/3600),Math.floor(t/60)%60].map(n=>String(n).padStart(2,'0')).join(':')
function type(c:CanvasRenderingContext2D,str:string,x:number,y:number,size:number,color=paper,align:CanvasTextAlign='left',width=900){
  c.font='650 '+size+'px "Microsoft YaHei",system-ui'
  c.textAlign=align;c.textBaseline='middle';c.fillStyle=color
  c.fillText(str,x,y,width)
}
function shape(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,skew:number,fill:string|CanvasGradient){
  c.beginPath();c.moveTo(x+skew,y);c.lineTo(x+w,y);c.lineTo(x+w-skew,y+h);c.lineTo(x,y+h);c.closePath()
  c.fillStyle=fill;c.fill()
}
function meter(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,t:number,color:string,segments:number){
  shape(c,x-2,y-2,w+4,h+4,h*.44,'#000817cf')
  shape(c,x,y,w,h,h*.4,'#526175aa')
  if(t>0){
    const g=c.createLinearGradient(x,y,x+w,y)
    g.addColorStop(0,color);g.addColorStop(1,color===fire?'#ffd491':'#dcfff9')
    shape(c,x,y,Math.max(4,w*unit(t)),h,h*.4,g)
    c.fillStyle='#ffffff80';c.fillRect(x+h*.38,y,w*unit(t)-1,1)
  }
  for(let j=1;j<segments;j++)shape(c,x+w*j/segments-1,y,2+h*.38,h,h*.38,'#0a1a2bda')
}
function crew(c:CanvasRenderingContext2D,s:Raid,i:number,x:number,y:number,w:number){
  const p=s.p[i],red=s.sides?.[i]===0,col=!p.life?'#91a1b2':red?fire:ice
  const leg=s.network?tag(s,i):['','长机','僚机','三号'][i]
  const roster=(red?s.config.redRoster:s.config.roster)?.[red?i?i-s.config.team.length:0:i-1]?.name
  const name=roster&&!['玩家','初训僚机','内置标杆'].includes(roster)?roster:fleet[p.jet].name
  const hot=s.projectiles.some(q=>q.kind==='chaser'&&q.target===i&&!q.passed)
  shape(c,x,y,w,31,6,'#061322b5')
  c.fillStyle=col;c.fillRect(x+3,y+5,2,19)
  type(c,leg,x+11,y+12,11,col)
  type(c,name,x+46,y+12,12,p.life?paper:col,'left',w-98)
  type(c,p.life?(hot?'! ':'')+Math.ceil(p.life)+'%':'出局',x+w-9,y+12,12,hot||p.life<28?fire:col,'right')
  meter(c,x+10,y+22,w-21,3,p.life/100,col,4)
}
export function ribbon(c:CanvasRenderingContext2D,s:Raid,focus:number,piloting:boolean,theater?:EmberTheaterSnapshot,outroSec=0,radio=true){
  const tactical=since(s.config.rules,14)
  const w=innerWidth,h=innerHeight,m=w/2,compact=w<910||h<530,narrow=w<620
  c.save()
  const g=c.createLinearGradient(0,0,0,compact?85:133)
  g.addColorStop(0,'#040b1ae3');g.addColorStop(1,'#04122400')
  c.fillStyle=g;c.fillRect(0,0,w,compact?85:133)
  const time=clock(s.config.limit-s.tick)
  if(s.network){
    const teams=[s.p.map((_,i)=>i).filter(i=>s.sides![i]),s.p.map((_,i)=>i).filter(i=>!s.sides![i])]
    const single=teams[0].length===1&&teams[1].length===1
    const x=w<1180?8:18,y=compact?51:13
    for(let side=0;side<2;side++){
      const ids=teams[side],color=side?fire:ice,sum=ids.reduce((n,i)=>n+s.p[i].life,0)
      const width=narrow?Math.min(151,m-51):161
      const xx=narrow?side?w-width-8:8:m+(side?47:-208)
      const count=ids.filter(i=>s.p[i].life).length
      type(c,single?(side?'红  ':'蓝  ')+fleet[s.p[ids[0]].jet].name:(side?'红队':'蓝队')+(narrow?'  '+count+'/'+ids.length:'   '+count+' / '+ids.length),xx,y+9,narrow?12:13,color)
      type(c,Math.round(sum/ids.length)+'%',xx+width,y+9,13,paper,'right')
      meter(c,xx,y+21,width,5,sum/ids.length/100,color,ids.length)
      if(!tactical&&!compact&&!single){
        const size=Math.min(173,Math.floor((m-226-x)/2)-4)
        if(size>=137)ids.forEach((i,k)=>crew(c,s,i,x+side*(size+4),13+34*k,size))
        else ids.forEach((i,k)=>type(c,tag(s,i)+'    '+(s.p[i].life?Math.ceil(s.p[i].life)+'%':'出局'),x+side*90,18+21*k,12,color))
      }
    }
    type(c,time,m,y+13,16,gold,'center')
    if(tactical)drawWing14(c,s,focus,piloting,true,radio)
    else if(piloting&&teams[s.sides![focus]].length>1)type(c,'当前目标   '+tag(s,s.target[focus])+'  '+fleet[s.p[s.target[focus]].jet].name,m,y+47,13,gold,'center')
    c.restore();return
  }
  const boss=s.p[0],phase=s.phase?.index??0
  const y=compact?47:10,bw=Math.min(compact?404:564,w*(narrow?.9:compact?.67:.44)),x=m-bw/2
  const percent=boss.life/maxLife(s.config,0),red=boss.vent?'#5eebd4':fire
  const finalAct=since(s.config.rules,12)&&boss.relic
  const stage=s.phase?['Ⅰ   高速交会','Ⅱ   近距缠斗',finalAct?'Ⅲ   余烬燃尽':'Ⅲ   迎头截击'][phase]:'自由陪练'
  shape(c,x-13,y-3,bw+26,compact?36:44,13,'#101a2bc9')
  type(c,boss.relic?'余 烬':'逆 翎',x+7,y+13,compact?16:19,paper)
  if(bw>432&&boss.relic)type(c,'XF-01   /   '+(s.config.boss==='elite'?'极限':'王牌'),x+65,y+14,11,gold)
  type(c,stage,m,y+13,compact?12:15,gold,'center')
  type(c,Math.ceil(boss.life)+' / '+maxLife(s.config,0),x+bw-7,y+13,compact?13:16,paper,'right')
  const bar=y+(compact?26:30)
  meter(c,x,bar,bw,compact?6:9,percent,red,10)
  if(!compact&&boss.relic){
    // Paint the fins and twin exhausts as part of the airframe name plate.
    for(const side of [-1,1]){
      c.save();c.translate(m,y);c.scale(side,1)
      const edge=bw/2+11
      shape(c,edge-2,0,7,21,5,'#c6a576c4')
      shape(c,edge+7,0,6,14,4,'#d0ad7776')
      shape(c,edge-7,30,9,9,4,red)
      c.restore()
    }
  }
  if(!compact&&boss.modules){
    const list=[['radar','雷达'],['vector','喷口'],['control','尾舵']] as const
    list.forEach(([key,name],i)=>{
      const p=boss.modules![key],x0=m-104+i*74
      const color=p.disabled?'#fd8a68':p.damage?'#ffd398':'#a9cbdc'
      shape(c,x0,bar+13,65,19,6,'#071525ad')
      type(c,(p.disabled?'× ':p.damage?'◩ ':'◇ ')+name,x0+32,bar+22,11,color,'center')
      const intact=p.disabled?0:unit(1-p.damage/relicZones[key].capacity)
      shape(c,x0+8,bar+30,48,2,1,'#1e2e3ced')
      if(intact)shape(c,x0+8,bar+30,48*intact,2,1,color)
    })
    type(c,time,x+bw-5,bar+22,13,paper,'right')
    if(boss.vent&&(!conciseHud||!piloting))type(c,'散热中',x+8,bar+22,12,'#88ffe5')
  }else if(tactical&&compact&&s.p.length>2){
    if(!narrow)type(c,time,12,63,13,gold)
  }else type(c,time,compact?12:x+bw-3,compact?21:bar+23,13,gold,compact?'left':'right')
  let row=0
  if(tactical)drawWing14(c,s,focus,piloting,true,radio)
  else for(let i=1;i<s.p.length;i++)if(i!==focus||!piloting){
    if(!compact)crew(c,s,i,16,13+row++*34,Math.min(205,w*.212))
    else{
      const count=s.p.length-1-(piloting?1:0)
      const label=['','长机','僚机','三号'][i]+'  '+(s.p[i].life?Math.ceil(s.p[i].life)+'%':'出局')
      if(!narrow)type(c,label,12,53+row*18,11,ice)
      else if(h>460)type(c,label,m+Math.min(100,w/3.2)*(row-(count-1)*.5),97,11,ice,'center')
      row++
    }
  }
  if(theater?.active)drawBossVitals(c,s,x,y,bw,bar,compact,theater,outroSec)
  c.restore()
}

// Keep the reticle clear. Show the state of actual rounds rather than
// replaying a fixed countdown when the volley was interrupted.
export function tideAlert(c:CanvasRenderingContext2D,s:Raid,id:number){
  const a=s.p[0],r=a.arsenal
  const armed=r?.kind==='salvo'&&(r.target===id||r.spread?.some(x=>x.id===id))?r:undefined
  const shots=s.projectiles.filter(q=>q.special==='salvo'&&q.target===id&&!q.passed)
  if(!shots.length&&(!armed||armed.fired>=(armed.spread?6:4)))return false
  const left=armed?Math.max(0,armed.charge-armed.age):0
  const cold=shots.length&&shots.every(q=>s.tick-q.born<(q.ignite??0)+5)
  const w=innerWidth,h=innerHeight,m=w/2,small=h<550||w<730,y=Math.max(small?114:135,h*.216),width=Math.min(330,w*.75)
  const pulse=.5+.5*Math.sin(s.tick*.22)
  const urgent=shots.some(q=>s.tick-q.born>(q.ignite??0)&&skyDist(q,s.p[id])<q.pace*60*.97)
  c.save()
  const edge=c.createLinearGradient(0,0,w,0)
  edge.addColorStop(0,'rgba(251,62,30,'+(.12+.18*pulse)+')');edge.addColorStop(.105,'#ff310000')
  edge.addColorStop(.895,'#ff310000');edge.addColorStop(1,'rgba(251,62,30,'+(.12+.18*pulse)+')')
  c.fillStyle=edge;c.fillRect(0,0,w,h)
  c.translate(m,y);if(small)c.scale(.85,.85)
  shape(c,-width/2,-25,width,48,11,'#351018e6')
  if(conciseHud){
    // A second wave may be armed before another round is actually airborne.
    // Count only shots pursuing this pilot and never report "× 0".
    const state=left?'开舱  '+(Math.ceil(left/6)/10).toFixed(1)+' s':
      !shots.length?'发射中':cold?'弹射分离':urgent?'逼近':'来袭'
    type(c,'赤 潮   /   '+state,0,shots.length?-10:0,18,'#ffb286','center')
    if(shots.length){
      const nearest=Math.min(...shots.map(q=>skyDist(q,s.p[id])))
      type(c,shots.length+' 枚　·　最近 '+Math.round(nearest)+' m',0,10,13,paper,'center',width-24)
    }
  }else{
    const stage=left?'开舱  '+(left/60).toFixed(1)+' s':cold?'弹射分离':armed&&armed.fired<4?'连续点火':'来袭  × '+shots.length
    const info=left?'现在横切，离开原航线':cold?'保持侧向机动':!urgent?'拉开角度　留住诱饵':
      s.p[id].flares&&!s.p[id].flareCD?'现在按 G 放诱饵　继续转向':'保持转向　拉开角度'
    type(c,'赤 潮   /   '+stage,0,-10,17,'#ffb286','center')
    type(c,info,0,10,13,paper,'center',width-24)
  }
  for(const side of [-1,1]){
    c.save();c.scale(side,1)
    c.strokeStyle='#ff8962';c.lineWidth=3
    for(let k=0;k<3;k++){
      const x=width*.5+5+k*9+pulse*4
      c.globalAlpha=1-k*.25
      c.beginPath();c.moveTo(x+8,-10);c.lineTo(x,0);c.lineTo(x+8,10);c.stroke()
    }
    c.restore()
  }
  if(left)meter(c,-width*.46,23,width*.92,3,1-left/armed!.charge,fire,6)
  c.restore()
  return true
}

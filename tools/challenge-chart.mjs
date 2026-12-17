// Render the archived eight-pilot tournament without bundling the results
// in the game. All colors and insignia come from the flight roster.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {badge} from '../src/acePaint.ts'
import {crew,roster} from '../src/challengers.ts'
import {fleet} from '../src/fleet.ts'

const {pilots,league,version}=JSON.parse(await readFile(new URL('../docs/reports/aces-v32-4.json',import.meta.url),'utf8'))
const ids=[...roster].sort((a,b)=>pilots[b].wins-pilots[a].wins)
const seats=2*league.games/ids.length, n=seats/(ids.length-1)
assert.equal(ids.length,8)
assert.equal(league.games,ids.reduce((t,id)=>t+pilots[id].wins,league.draws))
const fmt=x=>x.toLocaleString('en-US')
const pct=(v,total)=>(v*100/total).toFixed(1)+'%'
const paper='#f2f6f9',muted='#adbfcd',hot='#ffab70'
const tones=['#8a443b','#663f39','#493735','#273643','#1f494e','#155f62','#107267']
const shade=r=>tones[r<.20?0:r<.35?1:r<.45?2:r<.55?3:r<.65?4:r<.8?5:6]
const ink=[]
const rect=(x,y,w,h,c,r=0)=>ink.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`)
const label=(x,y,t,size=20,c=paper,anchor='start',weight=500)=>
  ink.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" fill="${c}" font-weight="${weight}">${t}</text>`)
const crest=(id,x,y,k)=>ink.push(`<g transform="translate(${x} ${y}) scale(${k})">${badge(id).replace(/<\/?svg[^>]*>/g,'').replaceAll('currentColor',paper)}</g>`)
const H=1000,W=1480,start=290,step=114,rh=80,first=250
ink.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title desc" font-family="Arial,Microsoft YaHei,Noto Sans CJK SC,sans-serif">
<title id="title">苍穹竞技场 ${version} · 王牌对位胜率</title>
<desc id="desc">每格是左侧王牌挑战上方对手时的获胜比例。每对 ${n} 场，每人 ${seats} 场，合计 ${league.games} 场。</desc>`)
rect(0,0,W,H,'#0b1621')
rect(50,43,38,4,hot)
label(104,53,'苍穹竞技场   /   '+version+'    ·    王牌挑战',21,hot)
label(48,116,'王牌对位胜率',47,paper,'start',700)
label(49,159,'从左往右读，每格是左侧王牌对上方对手的胜率。',22,muted)
label(1428,55,fmt(league.games)+' 场内战     /     6 张地图     /     每组 '+n+' 场',22,paper,'end',600)
for(let j=0;j<7;j++)rect(974+j*54,107,51,15,tones[j],1)
label(965,121,'低',19,muted,'end')
label(1361,121,'高',19,muted)
label(1161,156,'50%',18,muted,'middle')
rect(50,182,1380,1,'#40525f')
label(61,226,'飞行员',21,muted)
label(204,226,'专机',21,muted)
label(1251,226,'总胜率',21,muted)
label(1421,226,'胜场',21,muted,'end')
for(const [i,id] of ids.entries()){
  const p=pilots[id],a=crew[id],y=first+i*rh
  assert.equal(p.games,seats)
  assert.equal(Object.values(p.relative).reduce((t,x)=>t+x[0],0),p.wins)
  label(start+(i+.5)*step-2,227,a.callsign,24,paper,'middle',600)
  crest(id,79,y+37,1.14)
  label(123,y+46,a.callsign,25,paper,'start',700)
  label(204,y+45,fleet[a.jet].name,20,muted)
  rect(50,y+rh-4,start-65,1,'#20323f')
  for(const [j,opponent] of ids.entries()){
    const x=start+j*step
    if(i===j){
      rect(x,y,step-5,rh-6,'#142330',4)
      rect(x+44,y+36,21,2,'#52697a')
      continue
    }
    const [w,games]=p.relative[opponent]
    assert.equal(games,n)
    assert.ok(w+pilots[opponent].relative[id][0]<=n)
    rect(x,y,step-5,rh-6,shade(w/n),4)
    label(x+54,y+46,pct(w,n),24,paper,'middle',600)
  }
  label(1251,y+39,pct(p.wins,seats),25,paper,'start',600)
  label(1421,y+38,fmt(p.wins),22,muted,'end')
  rect(1251,y+54,170,5,'#253849',2)
  rect(1251,y+54,170*p.wins/seats,a.paint[2],2)
}
rect(50,910,1380,1,'#40525f')
label(50,957,'每人 '+fmt(seats)+' 场，双方交换座位。平局不计胜。',21,muted)
label(1428,957,'仅统计现役王牌内战',21,muted,'end')
ink.push('</svg>')
process.stdout.write(ink.join('\n')+'\n')

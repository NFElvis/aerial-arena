import {height,sight,section} from './survey.mjs'
import {arenas} from '../../../src/catalog.ts'
const $=id=>document.getElementById(id),map=$('map'),g=map.getContext('2d'),pg=$('profile').getContext('2d')
const bg=document.createElement('canvas'),c=bg.getContext('2d'),size=map.width,width=16000
bg.width=bg.height=size
let arena='pillars',a=[-550,3050],b=[250,-3600],first=true
const X=m=>size*(.5+m/width),M=p=>Math.round((p/size-.5)*width)
function chart(){
 const n=320,base=new Float32Array(n*n),z=height
 let max=1
 for(let i=0;i<n*n;i++){
   const h=z(arena,(i%n-n/2)*50,(Math.floor(i/n)-n/2)*50).floor
   max=Math.max(h,max);base[i]=h
 }
 for(let i=0;i<n*n;i++){
   const h=base[i],shade=Math.max(-19,Math.min(21,(h-(base[i-n-1]??h))*.45))
   const ramp=[[10,66,90],[54,119,104],[136,132,90],[162,101,75],[237,227,203]]
   const t=h/max*4,k=Math.min(3,Math.floor(t))
   const rgb=ramp[k].map((x,j)=>Math.round(x+(ramp[k+1][j]-x)*(t-k)+shade))
   c.fillStyle=h?'rgb('+rgb.join(',')+')':'#0a3654'
   c.fillRect(i%n*3,Math.floor(i/n)*3,3,3)
 }
 c.strokeStyle='#d3edff36';c.lineWidth=1
 for(let i=0;i<=size;i+=60){
   c.beginPath();c.moveTo(0,i);c.lineTo(size,i);c.moveTo(i,0);c.lineTo(i,size);c.stroke()
 }
 c.fillStyle='#dcebf590';c.font='17px Consolas'
 for(let i=-6;i<=6;i+=2){c.fillText(String(i),X(i*1000)+3,24);c.fillText(String(i),7,X(i*1000)-3)}
 $('top').textContent=Math.round(max)+' m'
 $('name').textContent=arenas[arena].name;$('kind').textContent=arenas[arena].tag;$('note').textContent=arenas[arena].note
}
function draw(){
 const alt=id=>Math.max(0,Math.min(6500,Number($(id).value)||0))
 const start=[a[0],alt('a'),a[1]],end=[b[0],alt('b'),b[1]],r=section(arena,[start,end],10)
 const ok=sight(arena,start,end),peak=Math.max(...r.points.map(p=>p.floor))
 $('distance').textContent=Math.round(r.length)+' m';$('clear').textContent=Math.round(r.minClearance)+' m'
 $('peak').textContent=Math.round(peak)+' m';$('block').textContent=r.firstBlock===null?'—':Math.round(r.firstBlock)+' m'
 $('line').textContent=ok?'地形通视':'地形遮挡';$('line').style.color=ok?'#81e3c2':'#ffad87'
 $('point').textContent=first?'下次点选起点':'下次点选终点'
 $('coord').textContent=arena+'  [x, y, z]\nA  '+JSON.stringify(start)+'\nB  '+JSON.stringify(end)
 g.drawImage(bg,0,0);g.lineWidth=5;g.strokeStyle='#ffd88d'
 g.beginPath();g.moveTo(X(a[0]),X(a[1]));g.lineTo(X(b[0]),X(b[1]));g.stroke()
 for(const p of [a,b]){
   const x=X(p[0]),y=X(p[1])
   g.fillStyle='#072033';g.beginPath();g.arc(x,y,17,0,2*Math.PI);g.fill();g.stroke()
   g.fillStyle='white';g.font='bold 22px Arial';g.fillText(p===a?'A':'B',x-8,y+8)
 }
 const y=h=>232-189*h/Math.max(peak,alt('a'),alt('b'),100)
 pg.fillStyle='#071c2b';pg.fillRect(0,0,720,260)
 pg.fillStyle='#357268';pg.beginPath();pg.moveTo(0,232)
 for(const [i,p] of r.points.entries())pg.lineTo(720*i/(r.points.length-1),y(p.floor))
 pg.lineTo(720,232);pg.fill();pg.lineWidth=4;pg.strokeStyle='#ffd88d'
 pg.beginPath();pg.moveTo(0,y(start[1]));pg.lineTo(720,y(end[1]));pg.stroke()
 pg.font='20px Consolas';pg.fillStyle='#d4ebf9';pg.fillText('A   '+start[1]+' m',10,27);pg.fillText(end[1]+' m   B',583,27)
}
for(const k of Object.keys(arenas)){
 const btn=document.createElement('button')
 btn.textContent=arenas[k].name;btn.dataset.map=k
 btn.onclick=()=>{
   for(const e of $('maps').children)e.classList.toggle('on',btn===e)
   arena=k;first=true;chart();draw()
 }
 $('maps').append(btn)
}
function coord(e){
 const r=map.getBoundingClientRect()
 return [M((e.clientX-r.left)*size/r.width),M((e.clientY-r.top)*size/r.height)]
}
map.onpointermove=e=>{const [x,z]=coord(e);$('pos').textContent='x '+x+'  z '+z+'  '+Math.round(height(arena,x,z).floor)+' m'}
map.onclick=e=>{if(first)a=coord(e);else b=coord(e);first=!first;draw()}
$('swap').onclick=()=>{[a,b]=[b,a];const x=$('a').value;$('a').value=$('b').value;$('b').value=x;first=true;draw()}
for(const id of ['a','b'])$(id).oninput=draw
document.querySelector('[data-map="pillars"]').click()

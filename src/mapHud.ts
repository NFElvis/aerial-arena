import {fleet} from './fleet.ts'
import {skyDist,type Match,type Slot,HZ} from './core.ts'
import {kitName} from './catalog.ts'
import {arenas} from './venues.ts'
import {mapTrail,type Overhead} from './overhead.ts'
import {boundaryLabel,boundaryState,drawPerimeter} from './boundary.ts'
import {closingTime} from './duelHud.ts'
import {reviewLayers,type ReviewLayers} from './reviewInterface.ts'

const colors=['#9ebdff','#ff8266']
const ink='#101621'
const white='#fafaff'
const tau=Math.PI*2
const distance=(meters:number)=>meters>=1000?(meters/1000).toFixed(meters%1000?2:0)+' km':Math.round(meters)+' m'
export function drawMap(g:CanvasRenderingContext2D,s:Match,history:Match[],map:Overhead,focus:Slot,names:string[],replay:boolean,time:string,fps:number,layers:ReviewLayers=reviewLayers()){
  const {points,labels,length,width:w,height:h,compact}=map
  const x0=w/2,y0=compact?28:43,mono='Consolas, monospace'
  g.save()
  g.lineCap='round';g.lineJoin='round'
  function text(t:string,x:number,y:number,size:number,color=white,align:CanvasTextAlign='left',digits=false){
    g.textAlign=align;g.textBaseline='middle';g.fillStyle=color
    g.font='bold '+size+'px '+(digits?mono:'"Microsoft YaHei UI", sans-serif')
    g.fillText(t,x,y)
  }
  function line(x:number,y:number,x2:number,y2:number,c:string,width=1.5){
    g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()
  }
  function dot(x:number,y:number,r:number,c:string){
    g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()
  }
  function panel(x:number,y:number,b:number,d:number,outline='#e2edff4a'){
    g.beginPath();g.roundRect(x,y,b,d,5);g.fillStyle='#0e1524c9';g.fill()
    g.strokeStyle=outline;g.lineWidth=1;g.stroke()
  }
  const ids:Slot[]=s.free?[0]:focus===0?[1,0]:[0,1]
  const edge=boundaryState(s.p[focus]),edgeColor=edge.urgent?'#ff925d':'#ffd276'
  const center=map.project({x:0,z:0})
  if(layers.guides)drawPerimeter(g,center.x,center.y,1/map.mpp,Math.max(w,h),edgeColor)
  // Render each past path under both labels. Short segments fade with age.
  if(layers.guides)for(const k of ids){
    const route=mapTrail(s,history,k,map),c=colors[k],p=points[k]
    g.save()
    g.shadowBlur=0;g.shadowOffsetY=0
    for(let j=1;j<route.length;j++){
      const a=route[j-1],b=route[j],f=(1-j/94)**1.3
      if(Math.hypot(a.x-p.x,a.y-p.y)<length*.47&&j<13)continue
      g.globalAlpha=.53*f;line(a.x,a.y,b.x,b.y,ink,4.5)
      g.globalAlpha=.93*f;line(a.x,a.y,b.x,b.y,c,2.15)
      if(b.tick%HZ===0)dot(b.x,b.y,2.9,c)
    }
    g.restore()
  }
  for(const k of ids){
    const p=points[k],{x,y,w:boxW,h:boxH,side}=labels[k]
    const plane=s.p[k],c=colors[k],selected=focus===k
    const markX=side===1?x:x+boxW,markY=y+boxH*.5
    const from=p.x+side*length*.28
    const health=!s.free&&!compact&&(selected?layers.status:layers.health)
    const info=layers.name||health||layers.flight
    if(info){line(from,p.y,markX,markY,ink,3);line(from,p.y,markX,markY,c,1.25)}
    if(layers.frame){
      g.save();g.translate(p.x,p.y)
      g.rotate(-plane.yaw)
      const r=length*.62
      g.beginPath()
      g.moveTo(0,-r-6);g.lineTo(6,-r+3);g.lineTo(0,-r+1);g.lineTo(-6,-r+3);g.closePath()
      g.strokeStyle=ink;g.lineWidth=2.6;g.stroke();g.fillStyle=c;g.fill()
      for(const side of [-1,1]){
        g.beginPath();const a=side===1?0:Math.PI
        g.arc(0,0,r*.91,a-.39,a+.39)
        g.lineWidth=3.6;g.strokeStyle='#021524ce';g.stroke()
        g.lineWidth=selected?2:1.5;g.strokeStyle=c;g.stroke()
      }
      g.restore()
    }
    if(!info)continue
    panel(x,y,boxW,boxH,selected?c:'#c1dfff6a')
    line(markX,y+5,markX,y+boxH-5,c,3)
    const margin=compact?7:10
    const speed=Math.round(plane.speed*3.6),height=Math.round(plane.y)
    const name=s.free?fleet[plane.jet].name:names[k]
    const base=layers.flight?y+(compact?10:12):y+boxH/2
    if(layers.name)text((k?'02  ':'01  ')+name,x+margin,base,compact?11:13,c)
    if(health){
      const life=Math.max(0,plane.life)
      text(life+'%',x+boxW-margin,base,12,life<35?'#ffbe6f':white,'right',true)
    }
    if(layers.name&&selected&&(!compact||boxW>=88)){
      const dx=compact?boxW-10:s.free?boxW-14:boxW-55
      dot(x+dx,base,3,c)
    }
    if(layers.flight)text(speed+(compact?' / ':' km/h   ')+height+' m',x+margin,
      y+(layers.name||health?compact?24:30:boxH/2),compact?10:12,white,'left',true)
  }
  const tiny=w<530
  const notice=boundaryLabel(edge)
  if(layers.alerts&&notice){
    const x=tiny?12:22,y=y0+(tiny?37:fps?58:39)
    const label=s.free?notice:(focus?'红方  ':'蓝方  ')+notice
    g.font='bold 12px "Microsoft YaHei UI", sans-serif'
    panel(x,y-12,Math.ceil(g.measureText(label).width)+20,24,edgeColor)
    text(label,x+10,y,12,edgeColor)
  }
  if(layers.match&&!tiny){
    text((replay?'回放':'观战')+'  /  '+arenas[s.p[0].map].name,22,y0-9,15)
    text('俯视  /  '+(map.wide?'广域':'自动取景'),22,y0+12,12)
    if(fps)text(fps+' FPS',22,y0+33,12,colors[0],'left',true)
  }
  if(!s.free&&(layers.match||layers.distance)){
    const d=distance(skyDist(...s.p)),box=tiny?144:206
    const left=tiny?Math.min(x0,w-148-box*.5):x0
    const both=layers.distance&&layers.match,span=both?box:box*.57
    panel(left-span*.5,y0-15,span,30)
    const phase=closingTime(s)
    if(layers.match)text(time,both?left-box*.28:left,y0+1,compact?14:17,phase?.urgent?'#ff8966':phase?'#ffcf7f':white,'center',true)
    if(layers.match&&phase)line(left-span*.5,y0+14,left-span*.5+span*phase.ticks/(30*HZ),y0+14,phase.urgent?'#ff8966':'#ffcf7f',2)
    if(both)line(left-box*.065,y0-7,left-box*.065,y0+7,'#f3fbff64',1)
    if(!tiny&&both)text('间距',left-1,y0+1,11,'#d1dcef')
    if(layers.distance)text(d,both?left+box*.5-11:left,y0+1,compact?13:15,white,both?'right':'center',true)
    if(layers.alerts&&map.crossing){
      const {alpha,delta}=map.crossing
      const label=delta>0?'蓝方高 '+delta+' m':delta<0?'红方高 '+(-delta)+' m':'两机同高'
      const c=delta===0?white:colors[delta<0?1:0]
      const half=compact?64:76,mid=compact?y0+31:y0+34
      const free=points.every(p=>Math.abs(p.x-x0)>half+length||p.y>mid+length*.62+21)
        &&labels.every(b=>b.x>x0+half||b.x+b.w<x0-half||b.y>mid+14)
      if(free){
        g.save();g.globalAlpha=alpha
        panel(x0-half,mid-12,half*2,24)
        text('交汇',x0-half+9,mid+1,compact?11:12)
        text(label,x0+half-9,mid+1,compact?11:12,c,'right')
        g.restore()
      }
    }
  }else if(layers.match&&!tiny){
    text((names[0]==='低空试飞'?'低空试飞':'自由飞行')+'   /   '+time,x0,y0,15,white,'center')
  }
  if(layers.radar&&w>=710&&h>=440){
    const x=36,y=h-46,pixels=map.ruler/map.mpp
    g.beginPath();g.moveTo(x,y-52);g.lineTo(x+6,y-34);g.lineTo(x,y-38);g.lineTo(x-6,y-34);g.closePath()
    g.fillStyle=white;g.fill()
    text('N',x,y-63,13,white,'center',true)
    line(x,y,x+pixels,y,white,2);line(x,y-5,x,y+1,white);line(x+pixels,y-5,x+pixels,y+1,white)
    text(distance(map.ruler),x,y-15,12,white,'left',true)
  }
  if(layers.status&&!s.free&&w>920&&h>=440){
    const y=h-46
    const selected=s.p[focus]
    const hDiff=selected.y-s.p[1-focus].y
    text(fleet[selected.jet].name+'  /  '+kitName(selected),w-32,y-44,12,white,'right')
    text((focus?'红方':'蓝方')+'  '+names[focus],w-32,y-22,13,colors[focus],'right')
    text('相对高度  '+(hDiff>=.5?'+':'')+Math.round(hDiff)+' m',w-32,y,13,white,'right')
  }
  g.restore()
}
